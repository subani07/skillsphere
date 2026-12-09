from flask import Blueprint, jsonify, request
from app.models import (
    ActivityLog,
    JoinRequest,
    Milestone,
    Project,
    ProjectSkill,
    TeamMember,
    User,
    db,
)
from app.routes import current_user, get_or_create_skill, login_required
from app.routes.chat import _publish_chat_event
from app.routes.notifications import push_notification

projects_bp = Blueprint("projects", __name__, url_prefix="/api")


def _is_member(project, user_id):
    return any(m.user_id == user_id for m in project.members)


def _is_lead(project, user_id):
    return project.owner_id == user_id or any(
        m.user_id == user_id and m.is_lead for m in project.members
    )


def _log(project_id, actor_id, action):
    db.session.add(ActivityLog(project_id=project_id, actor_id=actor_id, action=action))


@projects_bp.get("/projects")
def list_projects():
    q = (request.args.get("q") or "").strip().lower()
    status = (request.args.get("status") or "").strip().lower()
    category = (request.args.get("category") or "").strip().lower()
    skill = (request.args.get("skill") or "").strip().lower()
    mine = (request.args.get("mine") or "").lower() == "true"

    me = current_user()
    projects = Project.query.order_by(Project.created_at.desc()).all()
    results = []
    for p in projects:
        if mine:
            if not me or not _is_member(p, me.id):
                continue
        if status and p.status.lower() != status:
            continue
        if category and p.category.lower() != category:
            continue
        if skill:
            req_names = {ps.skill.name.lower() for ps in p.required_skills}
            if skill not in req_names:
                continue
        if q:
            haystack = " ".join(
                [p.title, p.summary or "", p.description, p.category]
                + [ps.skill.name for ps in p.required_skills]
            ).lower()
            if q not in haystack:
                continue
        results.append(p.to_dict(include_details=False))
    return jsonify({"projects": results}), 200


@projects_bp.post("/projects")
@login_required
def create_project(user):
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    description = (data.get("description") or "").strip()
    if not title or not description:
        return jsonify({"error": "Project title and description are required"}), 400

    project = Project(
        title=title,
        summary=(data.get("summary") or description[:160]).strip(),
        description=description,
        category=(data.get("category") or "Web App").strip(),
        status=(data.get("status") or "recruiting").strip(),
        max_team_size=max(2, min(12, int(data.get("max_team_size") or 4))),
        weekly_commitment=max(2, min(40, int(data.get("weekly_commitment") or 10))),
        deadline=(data.get("deadline") or "").strip(),
        owner_id=user.id,
    )
    db.session.add(project)
    db.session.flush()

    seen_skills = set()
    for item in data.get("required_skills") or []:
        if isinstance(item, dict):
            sname = (item.get("name") or "").strip()
            cat = (item.get("category") or "Software").strip()
            min_p = max(1, min(5, int(item.get("min_proficiency") or 3)))
        else:
            sname = str(item).strip()
            cat = "Software"
            min_p = 3
        if not sname:
            continue
        sk = get_or_create_skill(sname, cat)
        if sk and sk.id not in seen_skills:
            seen_skills.add(sk.id)
            db.session.add(
                ProjectSkill(project_id=project.id, skill_id=sk.id, min_proficiency=min_p)
            )

    # Add creator as Lead
    db.session.add(
        TeamMember(
            project_id=project.id,
            user_id=user.id,
            role=(data.get("owner_role") or "Project Lead").strip(),
            is_lead=True,
        )
    )

    for m_item in data.get("milestones") or []:
        m_title = m_item.get("title") if isinstance(m_item, dict) else str(m_item)
        if m_title and m_title.strip():
            db.session.add(
                Milestone(
                    project_id=project.id,
                    title=m_title.strip(),
                    target_date=m_item.get("target_date", "")
                    if isinstance(m_item, dict)
                    else "",
                )
            )

    _log(project.id, user.id, f"Created project '{project.title}'")
    db.session.commit()
    return jsonify({"project": project.to_dict(include_details=True)}), 201


@projects_bp.get("/projects/<int:project_id>")
def get_project(project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404
    return jsonify({"project": project.to_dict(include_details=True)}), 200


@projects_bp.put("/projects/<int:project_id>")
@login_required
def update_project(user, project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404
    if not _is_lead(project, user.id):
        return jsonify({"error": "Only project leads can update project settings"}), 403

    data = request.get_json(silent=True) or {}
    for field in ("title", "summary", "description", "category", "deadline"):
        if field in data and data[field] is not None:
            setattr(project, field, str(data[field]).strip())

    if "status" in data and data["status"] in ("recruiting", "in_progress", "completed"):
        old_status = project.status
        project.status = data["status"]
        if old_status != project.status:
            _log(project.id, user.id, f"Updated project status to {project.status}")

    if "max_team_size" in data and data["max_team_size"] is not None:
        project.max_team_size = max(
            len(project.members), min(12, int(data["max_team_size"]))
        )
    if "weekly_commitment" in data and data["weekly_commitment"] is not None:
        project.weekly_commitment = max(2, min(40, int(data["weekly_commitment"])))

    if "required_skills" in data and isinstance(data["required_skills"], list):
        ProjectSkill.query.filter_by(project_id=project.id).delete()
        seen = set()
        for item in data["required_skills"]:
            sname = item.get("name") if isinstance(item, dict) else str(item)
            cat = item.get("category", "Software") if isinstance(item, dict) else "Software"
            min_p = int(item.get("min_proficiency", 3)) if isinstance(item, dict) else 3
            sk = get_or_create_skill(sname, cat)
            if sk and sk.id not in seen:
                seen.add(sk.id)
                db.session.add(
                    ProjectSkill(
                        project_id=project.id,
                        skill_id=sk.id,
                        min_proficiency=max(1, min(5, min_p)),
                    )
                )

    db.session.commit()
    return jsonify({"project": project.to_dict(include_details=True)}), 200


@projects_bp.post("/projects/<int:project_id>/join-requests")
@login_required
def create_join_request(user, project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404

    data = request.get_json(silent=True) or {}
    kind = data.get("kind") or "request"  # 'request' (student applies) or 'invite' (lead invites)

    if kind == "invite":
        if not _is_lead(project, user.id):
            return jsonify({"error": "Only project leads can invite students"}), 403
        target_id = int(data.get("user_id") or 0)
        target = db.session.get(User, target_id)
        if not target:
            return jsonify({"error": "Invited student not found"}), 404
    else:
        kind = "request"
        target_id = user.id
        target = user

    if _is_member(project, target_id):
        return jsonify({"error": "Student is already a team member"}), 409

    if len(project.members) >= project.max_team_size:
        return jsonify({"error": "Project team is already at full capacity"}), 400

    existing = JoinRequest.query.filter_by(
        project_id=project.id, user_id=target_id, status="pending"
    ).first()
    if existing:
        return jsonify({"error": "A pending request/invitation already exists"}), 409

    jr = JoinRequest(
        project_id=project.id,
        user_id=target_id,
        kind=kind,
        proposed_role=(data.get("proposed_role") or "Contributor").strip(),
        message=(data.get("message") or "").strip(),
        status="pending",
    )
    db.session.add(jr)
    if kind == "invite":
        _log(project.id, user.id, f"Invited {target.name} to join as {jr.proposed_role}")
        push_notification(
            target.id,
            "invite",
            f"{user.name} invited you to {project.title}",
            f"Proposed role: {jr.proposed_role}",
            link_view="profile",
            link_data={"project_id": project.id},
            actor_id=user.id,
        )
    else:
        _log(project.id, user.id, f"{user.name} requested to join as {jr.proposed_role}")
        for m in project.members:
            if m.is_lead and m.user_id != user.id:
                push_notification(
                    m.user_id,
                    "join_request",
                    f"{user.name} requested to join {project.title}",
                    f"Proposed role: {jr.proposed_role}",
                    link_view="profile",
                    link_data={"project_id": project.id, "requester_id": user.id},
                    actor_id=user.id,
                )
    db.session.commit()
    jr_dict = jr.to_dict()
    if kind == "invite":
        _publish_chat_event(
            [target.id],
            {
                "event": "join_request",
                "kind": "invite",
                "sender_id": user.id,
                "sender_name": user.name,
                "join_request": jr_dict,
            },
        )
    else:
        lead_ids = [m.user_id for m in project.members if m.is_lead and m.user_id != user.id]
        if lead_ids:
            _publish_chat_event(
                lead_ids,
                {
                    "event": "join_request",
                    "kind": "request",
                    "sender_id": user.id,
                    "sender_name": user.name,
                    "join_request": jr_dict,
                },
            )
    return jsonify({"join_request": jr_dict}), 201


@projects_bp.get("/join-requests/mine")
@login_required
def my_join_requests(user):
    # Invitations sent to me + requests I submitted + pending requests on projects I lead
    my_reqs = JoinRequest.query.filter_by(user_id=user.id).order_by(
        JoinRequest.created_at.desc()
    ).all()
    led_project_ids = [
        m.project_id for m in user.memberships if m.is_lead
    ]
    incoming_for_leads = []
    if led_project_ids:
        incoming_for_leads = (
            JoinRequest.query.filter(
                JoinRequest.project_id.in_(led_project_ids),
                JoinRequest.kind == "request",
                JoinRequest.status == "pending",
            )
            .order_by(JoinRequest.created_at.desc())
            .all()
        )
    return jsonify(
        {
            "my_requests": [r.to_dict() for r in my_reqs],
            "incoming_requests": [r.to_dict() for r in incoming_for_leads],
        }
    ), 200


@projects_bp.post("/join-requests/<int:req_id>/respond")
@login_required
def respond_join_request(user, req_id):
    jr = db.session.get(JoinRequest, req_id)
    if not jr:
        return jsonify({"error": "Join request not found"}), 404
    if jr.status != "pending":
        return jsonify({"error": "Join request was already handled"}), 400

    project = jr.project
    if jr.kind == "request" and not _is_lead(project, user.id):
        return jsonify({"error": "Only project leads can review join requests"}), 403
    if jr.kind == "invite" and jr.user_id != user.id:
        return jsonify({"error": "Only the invited student can respond"}), 403

    data = request.get_json(silent=True) or {}
    decision = (data.get("decision") or "").lower()
    if decision not in ("accept", "accepted", "decline", "declined"):
        return jsonify({"error": "Decision must be 'accept' or 'decline'"}), 400

    if decision in ("accept", "accepted"):
        if len(project.members) >= project.max_team_size:
            return jsonify({"error": "Project team is already full"}), 400
        jr.status = "accepted"
        if not _is_member(project, jr.user_id):
            db.session.add(
                TeamMember(
                    project_id=project.id,
                    user_id=jr.user_id,
                    role=jr.proposed_role or "Contributor",
                    is_lead=False,
                )
            )
            if project.status == "recruiting" and len(project.members) + 1 >= project.max_team_size:
                project.status = "in_progress"
        _log(project.id, user.id, f"{jr.user.name} joined the team as {jr.proposed_role}")
    else:
        jr.status = "declined"
        _log(project.id, user.id, f"Declined {jr.kind} for {jr.user.name}")

    if jr.kind == "request" and jr.user_id != user.id:
        push_notification(
            jr.user_id,
            "join_request",
            f"{user.name} {jr.status} your request for {project.title}",
            f"Role: {jr.proposed_role}",
            link_view="workspace" if jr.status == "accepted" else "profile",
            link_data={"projectId": project.id},
            actor_id=user.id,
        )
    elif jr.kind == "invite" and project.owner_id != user.id:
        push_notification(
            project.owner_id,
            "invite",
            f"{user.name} {jr.status} your invite to {project.title}",
            f"Role: {jr.proposed_role}",
            link_view="workspace",
            link_data={"projectId": project.id},
            actor_id=user.id,
        )

    db.session.commit()
    return jsonify(
        {"join_request": jr.to_dict(), "project": project.to_dict(include_details=True)}
    ), 200


@projects_bp.delete("/projects/<int:project_id>/members/<int:member_user_id>")
@login_required
def remove_member(user, project_id, member_user_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404
    if member_user_id == project.owner_id:
        return jsonify({"error": "Project owner cannot be removed"}), 400
    if user.id != member_user_id and not _is_lead(project, user.id):
        return jsonify({"error": "Not authorized to remove this member"}), 403

    tm = TeamMember.query.filter_by(project_id=project.id, user_id=member_user_id).first()
    if not tm:
        return jsonify({"error": "Member not found"}), 404
    name = tm.user.name
    db.session.delete(tm)
    _log(project.id, user.id, f"{name} left the team")
    db.session.commit()
    return jsonify({"project": project.to_dict(include_details=True)}), 200


@projects_bp.post("/projects/<int:project_id>/milestones")
@login_required
def add_milestone(user, project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404
    if not _is_member(project, user.id):
        return jsonify({"error": "Team membership required"}), 403

    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify({"error": "Milestone title required"}), 400

    ms = Milestone(
        project_id=project.id,
        title=title,
        target_date=(data.get("target_date") or "").strip(),
    )
    db.session.add(ms)
    _log(project.id, user.id, f"Added milestone '{title}'")
    db.session.commit()
    return jsonify({"milestone": ms.to_dict()}), 201


@projects_bp.patch("/milestones/<int:milestone_id>")
@login_required
def toggle_milestone(user, milestone_id):
    ms = db.session.get(Milestone, milestone_id)
    if not ms:
        return jsonify({"error": "Milestone not found"}), 404
    if not _is_member(ms.project, user.id):
        return jsonify({"error": "Team membership required"}), 403
    data = request.get_json(silent=True) or {}
    if "completed" in data:
        ms.completed = bool(data["completed"])
    else:
        ms.completed = not ms.completed
    _log(
        ms.project_id,
        user.id,
        f"{'Completed' if ms.completed else 'Reopened'} milestone '{ms.title}'",
    )
    db.session.commit()
    return jsonify({"milestone": ms.to_dict()}), 200
