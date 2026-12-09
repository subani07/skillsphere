from flask import Blueprint, jsonify, request
from app.matching import (
    recommend_candidates_for_project,
    recommend_projects_for_student,
    recommend_teammates_for_student,
)
from app.models import Project, User, db
from app.routes import login_required

matching_bp = Blueprint("matching", __name__, url_prefix="/api/matching")


@matching_bp.get("/teammates")
@login_required
def match_teammates(user):
    skill_filter = (request.args.get("skill") or "").strip() or None
    limit = min(100, max(1, int(request.args.get("limit") or 50)))
    all_users = User.query.all()
    matches = recommend_teammates_for_student(
        user, all_users, limit=limit, skill_filter=skill_filter
    )
    return jsonify({"matches": matches}), 200


@matching_bp.get("/projects")
@login_required
def match_projects(user):
    limit = min(100, max(1, int(request.args.get("limit") or 50)))
    projects = Project.query.all()
    matches = recommend_projects_for_student(user, projects, limit=limit)
    return jsonify({"matches": matches}), 200


@matching_bp.get("/projects/<int:project_id>/candidates")
@login_required
def match_project_candidates(user, project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404
    limit = min(20, max(1, int(request.args.get("limit") or 8)))
    all_users = User.query.all()
    candidates = recommend_candidates_for_project(project, all_users, limit=limit)
    return jsonify({"candidates": candidates}), 200
