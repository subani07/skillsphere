from flask import Blueprint, jsonify, request
from sqlalchemy import or_
from app.models import SkillSwapSession, User, db
from app.routes import login_required
from app.routes.notifications import push_notification

swaps_bp = Blueprint("swaps", __name__, url_prefix="/api/swaps")


@swaps_bp.get("")
@login_required
def list_swaps(user):
    sessions = (
        SkillSwapSession.query.filter(
            or_(
                SkillSwapSession.proposer_id == user.id,
                SkillSwapSession.recipient_id == user.id,
            )
        )
        .order_by(SkillSwapSession.created_at.desc(), SkillSwapSession.id.desc())
        .all()
    )
    pending_incoming = sum(
        1 for s in sessions if s.recipient_id == user.id and s.status == "proposed"
    )
    upcoming = sum(1 for s in sessions if s.status == "accepted")
    completed = sum(1 for s in sessions if s.status == "completed")
    return jsonify(
        {
            "swaps": [s.to_dict() for s in sessions],
            "counts": {
                "pending_incoming": pending_incoming,
                "upcoming": upcoming,
                "completed": completed,
            },
        }
    ), 200


@swaps_bp.post("")
@login_required
def create_swap(user):
    data = request.get_json(silent=True) or {}
    try:
        recipient_id = int(data.get("recipient_id") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid recipient_id is required"}), 400

    if recipient_id == user.id:
        return jsonify({"error": "Cannot schedule a skill swap with yourself"}), 400
    recipient = db.session.get(User, recipient_id)
    if not recipient:
        return jsonify({"error": "Student not found"}), 404

    teach_skill = (data.get("teach_skill") or "").strip()
    learn_skill = (data.get("learn_skill") or "").strip()
    scheduled_at = (data.get("scheduled_at") or "").strip()
    if not teach_skill or not learn_skill or not scheduled_at:
        return jsonify(
            {"error": "Teach skill, learn skill, and date/time are required"}
        ), 400

    try:
        duration = max(15, min(180, int(data.get("duration_minutes") or 45)))
    except (TypeError, ValueError):
        duration = 45

    swap = SkillSwapSession(
        proposer_id=user.id,
        recipient_id=recipient.id,
        teach_skill=teach_skill[:100],
        learn_skill=learn_skill[:100],
        scheduled_at=scheduled_at[:60],
        duration_minutes=duration,
        meeting_link=(data.get("meeting_link") or "").strip()[:255],
        notes=(data.get("notes") or "").strip(),
        status="proposed",
    )
    db.session.add(swap)
    db.session.flush()

    push_notification(
        recipient.id,
        "swap",
        f"{user.name} proposed a Skill Swap",
        f"You learn {teach_skill} ↔ teach {learn_skill} ({scheduled_at})",
        link_view="swaps",
        link_data={"swap_id": swap.id},
        actor_id=user.id,
    )
    db.session.commit()
    return jsonify({"swap": swap.to_dict()}), 201


@swaps_bp.post("/<int:swap_id>/respond")
@login_required
def respond_swap(user, swap_id):
    swap = db.session.get(SkillSwapSession, swap_id)
    if not swap:
        return jsonify({"error": "Skill swap session not found"}), 404
    if user.id not in (swap.proposer_id, swap.recipient_id):
        return jsonify({"error": "Only swap participants can update this session"}), 403

    data = request.get_json(silent=True) or {}
    decision = (data.get("decision") or "").strip().lower()
    if decision not in ("accept", "decline", "complete", "cancel"):
        return jsonify(
            {"error": "Decision must be 'accept', 'decline', 'complete', or 'cancel'"}
        ), 400

    if decision in ("accept", "decline"):
        if user.id != swap.recipient_id:
            return jsonify({"error": "Only the recipient can accept or decline"}), 403
        if swap.status != "proposed":
            return jsonify({"error": "Session is no longer pending"}), 400
        swap.status = "accepted" if decision == "accept" else "declined"
    elif decision == "complete":
        if swap.status != "accepted":
            return jsonify({"error": "Only accepted sessions can be marked completed"}), 400
        swap.status = "completed"
    else:
        if swap.status not in ("proposed", "accepted"):
            return jsonify({"error": "Session cannot be cancelled"}), 400
        swap.status = "cancelled"

    other_id = swap.proposer_id if user.id == swap.recipient_id else swap.recipient_id
    action_label = {
        "accepted": "accepted your Skill Swap",
        "declined": "declined your Skill Swap",
        "completed": "marked your Skill Swap completed",
        "cancelled": "cancelled the Skill Swap",
    }[swap.status]
    push_notification(
        other_id,
        "swap",
        f"{user.name} {action_label}",
        f"{swap.teach_skill} ↔ {swap.learn_skill} ({swap.scheduled_at})",
        link_view="swaps",
        link_data={"swap_id": swap.id},
        actor_id=user.id,
    )
    db.session.commit()
    return jsonify({"swap": swap.to_dict()}), 200
