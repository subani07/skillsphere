import json
from flask import Blueprint, jsonify, request
from sqlalchemy import event
from app.models import Notification, db
from app.routes import login_required
from app.routes.chat import _publish_chat_event

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


def _register_after_commit_hook():
    @event.listens_for(db.session, "after_commit")
    def _flush_pending_sse_events(session):
        pending = session.info.pop("pending_sse_events", [])
        for recipient_ids, payload in pending:
            _publish_chat_event(recipient_ids, payload)

    @event.listens_for(db.session, "after_rollback")
    def _clear_pending_sse_events(session):
        session.info.pop("pending_sse_events", None)


_register_after_commit_hook()


def push_notification(
    user_id,
    kind,
    title,
    body="",
    link_view="matchmaker",
    link_data=None,
    actor_id=None,
):
    """Create a persistent notification and emit an SSE event after commit."""
    if not user_id:
        return None
    notif = Notification(
        user_id=user_id,
        kind=kind,
        title=title[:180],
        body=(body or "")[:300],
        link_view=link_view,
        link_data=json.dumps(link_data or {}),
        actor_id=actor_id,
    )
    db.session.add(notif)
    db.session.flush()
    db.session.info.setdefault("pending_sse_events", []).append(
        ([user_id], {"event": "notification", "notification": notif.to_dict()})
    )
    return notif


@notifications_bp.get("")
@login_required
def list_notifications(user):
    items = (
        Notification.query.filter_by(user_id=user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(30)
        .all()
    )
    unread_count = Notification.query.filter_by(user_id=user.id, is_read=False).count()
    return jsonify(
        {
            "notifications": [n.to_dict() for n in items],
            "unread_count": unread_count,
        }
    ), 200


@notifications_bp.post("/read")
@login_required
def mark_notifications_read(user):
    data = request.get_json(silent=True) or {}
    if data.get("all"):
        Notification.query.filter_by(user_id=user.id, is_read=False).update(
            {"is_read": True}
        )
        db.session.commit()
        return jsonify({"ok": True, "unread_count": 0}), 200

    notif_id = data.get("notification_id")
    if notif_id:
        notif = Notification.query.filter_by(
            id=int(notif_id), user_id=user.id
        ).first()
        if not notif:
            return jsonify({"error": "Notification not found"}), 404
        notif.is_read = True
        db.session.commit()

    unread_count = Notification.query.filter_by(user_id=user.id, is_read=False).count()
    return jsonify({"ok": True, "unread_count": unread_count}), 200
