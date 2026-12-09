from flask import Blueprint, jsonify, request
from app.models import ActivityLog, Project, Task, db
from app.routes import login_required
from app.routes.notifications import push_notification

tasks_bp = Blueprint("tasks", __name__, url_prefix="/api")

VALID_STATUSES = {"todo", "in_progress", "in_review", "done"}
VALID_PRIORITIES = {"low", "medium", "high", "urgent"}


def _is_member(project, user_id):
    return any(m.user_id == user_id for m in project.members)


@tasks_bp.post("/projects/<int:project_id>/tasks")
@login_required
def create_task(user, project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404
    if not _is_member(project, user.id):
        return jsonify({"error": "Only team members can create tasks"}), 403

    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify({"error": "Task title is required"}), 400

    status = (data.get("status") or "todo").lower()
    if status not in VALID_STATUSES:
        status = "todo"
    priority = (data.get("priority") or "medium").lower()
    if priority not in VALID_PRIORITIES:
        priority = "medium"

    assignee_id = data.get("assignee_id")
    if assignee_id is not None and assignee_id != "":
        assignee_id = int(assignee_id)
        if not _is_member(project, assignee_id):
            return jsonify({"error": "Assignee must be a project team member"}), 400
    else:
        assignee_id = None

    task = Task(
        project_id=project.id,
        title=title,
        description=(data.get("description") or "").strip(),
        status=status,
        priority=priority,
        skill_tag=(data.get("skill_tag") or "").strip(),
        due_date=(data.get("due_date") or "").strip(),
        assignee_id=assignee_id,
        created_by=user.id,
    )
    db.session.add(task)
    db.session.add(
        ActivityLog(
            project_id=project.id,
            actor_id=user.id,
            action=f"Added task '{title}'",
        )
    )
    if assignee_id and assignee_id != user.id:
        push_notification(
            assignee_id,
            "task",
            f"{user.name} assigned you a task in {project.title}",
            title,
            link_view="workspace",
            link_data={"projectId": project.id, "projectTab": "tasks"},
            actor_id=user.id,
        )
    db.session.commit()
    return jsonify(
        {"task": task.to_dict(), "project_progress": project.compute_progress()}
    ), 201


@tasks_bp.route("/tasks/<int:task_id>", methods=["PUT", "PATCH"])
@login_required
def update_task(user, task_id):
    task = db.session.get(Task, task_id)
    if not task:
        return jsonify({"error": "Task not found"}), 404
    project = task.project
    if not _is_member(project, user.id):
        return jsonify({"error": "Only team members can update tasks"}), 403

    data = request.get_json(silent=True) or {}
    old_status = task.status
    old_assignee = task.assignee_id

    if "title" in data and data["title"] is not None:
        t = str(data["title"]).strip()
        if t:
            task.title = t
    if "description" in data and data["description"] is not None:
        task.description = str(data["description"]).strip()
    if "skill_tag" in data and data["skill_tag"] is not None:
        task.skill_tag = str(data["skill_tag"]).strip()
    if "due_date" in data and data["due_date"] is not None:
        task.due_date = str(data["due_date"]).strip()
    if "status" in data and str(data["status"]).lower() in VALID_STATUSES:
        task.status = str(data["status"]).lower()
    if "priority" in data and str(data["priority"]).lower() in VALID_PRIORITIES:
        task.priority = str(data["priority"]).lower()
    if "assignee_id" in data:
        aid = data["assignee_id"]
        if aid is None or aid == "":
            task.assignee_id = None
        else:
            aid = int(aid)
            if not _is_member(project, aid):
                return jsonify({"error": "Assignee must be a project team member"}), 400
            task.assignee_id = aid

    if old_status != task.status:
        db.session.add(
            ActivityLog(
                project_id=project.id,
                actor_id=user.id,
                action=f"Moved '{task.title}' to {task.status.replace('_', ' ')}",
            )
        )

    if task.assignee_id and task.assignee_id != old_assignee and task.assignee_id != user.id:
        push_notification(
            task.assignee_id,
            "task",
            f"{user.name} assigned you a task in {project.title}",
            task.title,
            link_view="workspace",
            link_data={"projectId": project.id, "projectTab": "tasks"},
            actor_id=user.id,
        )

    db.session.commit()
    return jsonify(
        {"task": task.to_dict(), "project_progress": project.compute_progress()}
    ), 200


@tasks_bp.delete("/tasks/<int:task_id>")
@login_required
def delete_task(user, task_id):
    task = db.session.get(Task, task_id)
    if not task:
        return jsonify({"error": "Task not found"}), 404
    project = task.project
    if not _is_member(project, user.id):
        return jsonify({"error": "Only team members can delete tasks"}), 403
    title = task.title
    db.session.delete(task)
    db.session.add(
        ActivityLog(
            project_id=project.id,
            actor_id=user.id,
            action=f"Removed task '{title}'",
        )
    )
    db.session.commit()
    return jsonify({"ok": True, "project_progress": project.compute_progress()}), 200
