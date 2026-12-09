from flask import Blueprint, jsonify, request
from app.models import ActivityLog, PeerReview, Project, User, db
from app.routes import login_required
from app.routes.notifications import push_notification

reviews_bp = Blueprint("reviews", __name__, url_prefix="/api")


def _clamp_score(val, default=5):
    try:
        return max(1, min(5, int(val)))
    except (TypeError, ValueError):
        return default


@reviews_bp.post("/projects/<int:project_id>/reviews")
@login_required
def submit_peer_review(user, project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404

    member_ids = {m.user_id for m in project.members}
    if user.id not in member_ids:
        return jsonify({"error": "Only project team members can submit peer reviews"}), 403

    data = request.get_json(silent=True) or {}
    try:
        reviewee_id = int(data.get("reviewee_id") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid reviewee_id is required"}), 400

    if reviewee_id == user.id:
        return jsonify({"error": "You cannot review yourself"}), 400
    if reviewee_id not in member_ids:
        return jsonify({"error": "Teammate must belong to the same project"}), 400

    existing = PeerReview.query.filter_by(
        project_id=project.id, reviewer_id=user.id, reviewee_id=reviewee_id
    ).first()
    if existing:
        return jsonify({"error": "You already reviewed this teammate on this project"}), 409

    tech = _clamp_score(data.get("technical_score"), 5)
    comm = _clamp_score(data.get("communication_score"), 5)
    rel = _clamp_score(data.get("reliability_score"), 5)
    overall = _clamp_score(data.get("rating"), round((tech + comm + rel) / 3))

    endorsed = data.get("endorsed_skills") or []
    if isinstance(endorsed, list):
        endorsed_str = ", ".join(str(s).strip() for s in endorsed if str(s).strip())
    else:
        endorsed_str = str(endorsed).strip()

    review = PeerReview(
        project_id=project.id,
        reviewer_id=user.id,
        reviewee_id=reviewee_id,
        rating=overall,
        technical_score=tech,
        communication_score=comm,
        reliability_score=rel,
        endorsed_skills=endorsed_str,
        comment=(data.get("comment") or "").strip(),
    )
    db.session.add(review)
    reviewee = db.session.get(User, reviewee_id)
    db.session.add(
        ActivityLog(
            project_id=project.id,
            actor_id=user.id,
            action=f"Submitted peer review for {reviewee.name if reviewee else 'teammate'}",
        )
    )
    push_notification(
        reviewee_id,
        "review",
        f"{user.name} left you a {overall}★ peer review",
        f"Project: {project.title}",
        link_view="profile",
        link_data={"projectId": project.id},
        actor_id=user.id,
    )
    db.session.commit()
    return jsonify({"review": review.to_dict()}), 201


@reviews_bp.get("/students/<int:student_id>/reviews")
def get_student_reviews(student_id):
    student = db.session.get(User, student_id)
    if not student:
        return jsonify({"error": "Student not found"}), 404
    reviews = (
        PeerReview.query.filter_by(reviewee_id=student_id)
        .order_by(PeerReview.created_at.desc())
        .all()
    )
    return jsonify(
        {
            "average_rating": student.average_rating,
            "endorsements": student.endorsement_counts,
            "reviews": [r.to_dict() for r in reviews],
        }
    ), 200
