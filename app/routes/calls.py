from flask import Blueprint, jsonify, request
from sqlalchemy import or_
from app.models import CallSession, User, db, utcnow
from app.routes import login_required
from app.routes.chat import _publish_chat_event
from app.routes.notifications import push_notification

calls_bp = Blueprint("calls", __name__, url_prefix="/api/calls")


@calls_bp.get("/history")
@login_required
def list_call_history(user):
    calls = (
        CallSession.query.filter(
            or_(CallSession.caller_id == user.id, CallSession.callee_id == user.id)
        )
        .order_by(CallSession.created_at.desc(), CallSession.id.desc())
        .limit(20)
        .all()
    )
    return jsonify({"calls": [c.to_dict() for c in calls]}), 200


@calls_bp.post("/start")
@login_required
def start_call(user):
    data = request.get_json(silent=True) or {}
    try:
        callee_id = int(data.get("callee_id") or 0)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid callee_id is required"}), 400

    if callee_id == user.id:
        return jsonify({"error": "Cannot call yourself"}), 400
    callee = db.session.get(User, callee_id)
    if not callee:
        return jsonify({"error": "Recipient not found"}), 404

    call_type = (data.get("call_type") or "audio").lower()
    if call_type not in ("audio", "video"):
        call_type = "audio"
    offer = data.get("offer")
    if not offer:
        return jsonify({"error": "WebRTC SDP offer is required"}), 400

    call = CallSession(
        caller_id=user.id,
        callee_id=callee.id,
        call_type=call_type,
        status="ringing",
    )
    db.session.add(call)
    db.session.commit()

    call_dict = call.to_dict()
    _publish_chat_event(
        [callee.id],
        {
            "event": "call_offer",
            "call": call_dict,
            "offer": offer,
        },
    )
    return jsonify({"call": call_dict}), 201


@calls_bp.post("/<int:call_id>/answer")
@login_required
def answer_call(user, call_id):
    call = db.session.get(CallSession, call_id)
    if not call:
        return jsonify({"error": "Call not found"}), 404
    if user.id != call.callee_id:
        return jsonify({"error": "Only the callee can answer this call"}), 403
    if call.status != "ringing":
        return jsonify({"error": f"Call is already {call.status}"}), 400

    data = request.get_json(silent=True) or {}
    answer = data.get("answer")
    if not answer:
        return jsonify({"error": "WebRTC SDP answer is required"}), 400

    call.status = "active"
    call.started_at = utcnow()
    db.session.commit()

    call_dict = call.to_dict()
    _publish_chat_event(
        [call.caller_id],
        {
            "event": "call_answer",
            "call": call_dict,
            "answer": answer,
        },
    )
    return jsonify({"call": call_dict}), 200


@calls_bp.post("/<int:call_id>/candidate")
@login_required
def send_ice_candidate(user, call_id):
    call = db.session.get(CallSession, call_id)
    if not call:
        return jsonify({"error": "Call not found"}), 404
    if user.id not in (call.caller_id, call.callee_id):
        return jsonify({"error": "Not a participant in this call"}), 403

    data = request.get_json(silent=True) or {}
    candidate = data.get("candidate")
    if not candidate:
        return jsonify({"ok": True}), 200

    peer_id = call.callee_id if user.id == call.caller_id else call.caller_id
    _publish_chat_event(
        [peer_id],
        {
            "event": "call_candidate",
            "call_id": call.id,
            "candidate": candidate,
        },
    )
    return jsonify({"ok": True}), 200


@calls_bp.post("/<int:call_id>/end")
@login_required
def end_call(user, call_id):
    call = db.session.get(CallSession, call_id)
    if not call:
        return jsonify({"error": "Call not found"}), 404
    if user.id not in (call.caller_id, call.callee_id):
        return jsonify({"error": "Not a participant in this call"}), 403

    data = request.get_json(silent=True) or {}
    reason = (data.get("reason") or "hangup").lower()

    if call.status in ("ringing", "active"):
        if call.status == "ringing":
            if user.id == call.callee_id and reason == "decline":
                call.status = "declined"
            else:
                call.status = "missed"
        else:
            call.status = "ended"
            call.ended_at = utcnow()

        if call.status == "missed":
            push_notification(
                call.callee_id,
                "call",
                f"Missed {call.call_type} call from {call.caller.name if call.caller else 'Student'}",
                "Open Chat to message or call back",
                link_view="messages",
                link_data={"type": "dm", "id": call.caller_id, "title": call.caller.name if call.caller else "Student"},
                actor_id=call.caller_id,
            )
        db.session.commit()

    peer_id = call.callee_id if user.id == call.caller_id else call.caller_id
    call_dict = call.to_dict()
    _publish_chat_event(
        [peer_id],
        {
            "event": "call_ended",
            "call": call_dict,
            "reason": reason,
        },
    )
    return jsonify({"call": call_dict}), 200
