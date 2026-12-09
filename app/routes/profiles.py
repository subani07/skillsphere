from flask import Blueprint, jsonify, request
from app.models import Project, Skill, TeamMember, User, UserSkill, db
from app.routes import get_or_create_skill, login_required

profiles_bp = Blueprint("profiles", __name__, url_prefix="/api")


@profiles_bp.get("/skills")
def list_skills():
    skills = Skill.query.order_by(Skill.category.asc(), Skill.name.asc()).all()
    return jsonify({"skills": [s.to_dict() for s in skills]}), 200


@profiles_bp.get("/students")
def list_students():
    q = (request.args.get("q") or "").strip().lower()
    skill_filter = (request.args.get("skill") or "").strip().lower()
    category_filter = (request.args.get("category") or "").strip().lower()

    users = User.query.order_by(User.name.asc()).all()
    filtered = []
    for u in users:
        if q:
            haystack = " ".join(
                [u.name, u.major, u.university, u.bio]
                + [us.skill.name for us in u.skills]
            ).lower()
            if q not in haystack:
                continue
        if skill_filter:
            offered = {us.skill.name.lower() for us in u.offered_skills}
            if skill_filter not in offered:
                continue
        if category_filter:
            cats = {us.skill.category.lower() for us in u.offered_skills}
            if category_filter not in cats:
                continue
        filtered.append(u.to_dict(include_details=False))
    return jsonify({"students": filtered}), 200


@profiles_bp.get("/students/<int:student_id>")
def get_student(student_id):
    user = db.session.get(User, student_id)
    if not user:
        return jsonify({"error": "Student not found"}), 404
    data = user.to_dict(include_details=True)
    # Include projects the student belongs to
    memberships = TeamMember.query.filter_by(user_id=user.id).all()
    data["projects"] = [
        {
            "id": m.project.id,
            "title": m.project.title,
            "category": m.project.category,
            "status": m.project.status,
            "role": m.role,
            "is_lead": m.is_lead,
            "progress": m.project.compute_progress(),
        }
        for m in memberships
        if m.project
    ]
    return jsonify({"student": data}), 200


@profiles_bp.put("/profile")
@login_required
def update_profile(user):
    data = request.get_json(silent=True) or {}
    for field in (
        "name",
        "university",
        "major",
        "year",
        "bio",
        "phone",
        "discord_handle",
        "github_url",
        "linkedin_url",
        "portfolio_url",
    ):
        if field in data and data[field] is not None:
            setattr(user, field, str(data[field]).strip())

    if "availability_hours" in data and data["availability_hours"] is not None:
        try:
            user.availability_hours = max(1, min(60, int(data["availability_hours"])))
        except (TypeError, ValueError):
            pass

    if "avatar_color" in data and data["avatar_color"]:
        user.avatar_color = str(data["avatar_color"]).strip()[:20]

    # Replace offered/wanted skills if provided
    for kind_key, kind_val in (("offered_skills", "offered"), ("wanted_skills", "wanted")):
        if kind_key in data and isinstance(data[kind_key], list):
            UserSkill.query.filter_by(user_id=user.id, kind=kind_val).delete()
            seen_ids = set()
            for item in data[kind_key]:
                if isinstance(item, dict):
                    sname = (item.get("name") or "").strip()
                    cat = (item.get("category") or "Software").strip()
                    prof = max(1, min(5, int(item.get("proficiency") or 3)))
                else:
                    sname = str(item).strip()
                    cat = "Software"
                    prof = 3
                if not sname:
                    continue
                sk = get_or_create_skill(sname, cat)
                if sk and sk.id not in seen_ids:
                    seen_ids.add(sk.id)
                    db.session.add(
                        UserSkill(
                            user_id=user.id,
                            skill_id=sk.id,
                            kind=kind_val,
                            proficiency=prof,
                        )
                    )

    db.session.commit()
    return jsonify({"user": user.to_dict(include_details=True)}), 200
