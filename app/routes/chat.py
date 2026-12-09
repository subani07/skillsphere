import json
import queue
import threading
from flask import Blueprint, Response, jsonify, request, stream_with_context
from sqlalchemy import or_
from app.models import ChatReadState, Message, Project, TeamMember, User, db
from app.routes import login_required

chat_bp = Blueprint("chat", __name__, url_prefix="/api/chat")

_sub_lock = threading.Lock()
_subscribers = {}  # user_id -> set[queue.Queue]


def _subscribe(user_id):
    q = queue.Queue(maxsize=50)
    with _sub_lock:
        _subscribers.setdefault(user_id, set()).add(q)
    return q


def _unsubscribe(user_id, q):
    with _sub_lock:
        qs = _subscribers.get(user_id)
        if qs:
            qs.discard(q)
            if not qs:
                _subscribers.pop(user_id, None)


def _publish_chat_event(recipient_ids, payload):
    data = json.dumps(payload)
    with _sub_lock:
        targets = []
        for uid in recipient_ids:
            targets.extend(_subscribers.get(uid, ()))
    for q in targets:
        try:
            q.put_nowait(data)
        except queue.Full:
            pass


def _mark_thread_read(user_id, thread_type, thread_id, last_msg_id):
    if not last_msg_id:
        return
    state = ChatReadState.query.filter_by(
        user_id=user_id, thread_type=thread_type, thread_id=thread_id
    ).first()
    if not state:
        state = ChatReadState(
            user_id=user_id,
            thread_type=thread_type,
            thread_id=thread_id,
            last_read_message_id=last_msg_id,
        )
        db.session.add(state)
    elif last_msg_id > state.last_read_message_id:
        state.last_read_message_id = last_msg_id


def _read_cursor_map(user_id):
    states = ChatReadState.query.filter_by(user_id=user_id).all()
    return {(s.thread_type, s.thread_id): s.last_read_message_id for s in states}


@chat_bp.get("/threads")
@login_required
def list_threads(user):
    cursors = _read_cursor_map(user.id)

    # Project channels where user is a member
    memberships = TeamMember.query.filter_by(user_id=user.id).all()
    project_threads = []
    total_unread = 0
    for m in memberships:
        proj = m.project
        last_msg = (
            Message.query.filter_by(project_id=proj.id)
            .order_by(Message.created_at.desc(), Message.id.desc())
            .first()
        )
        last_read = cursors.get(("project", proj.id), 0)
        unread = Message.query.filter(
            Message.project_id == proj.id,
            Message.sender_id != user.id,
            Message.id > last_read,
        ).count()
        total_unread += unread
        project_threads.append(
            {
                "type": "project",
                "id": proj.id,
                "name": proj.title,
                "category": proj.category,
                "member_count": len(proj.members),
                "last_message": last_msg.to_dict() if last_msg else None,
                "unread_count": unread,
            }
        )

    project_threads.sort(
        key=lambda t: t["last_message"]["id"] if t["last_message"] else 0,
        reverse=True,
    )

    # Direct message peers (anyone who exchanged a DM with user)
    dm_msgs = (
        Message.query.filter(
            Message.project_id.is_(None),
            or_(Message.sender_id == user.id, Message.recipient_id == user.id),
        )
        .order_by(Message.created_at.desc(), Message.id.desc())
        .all()
    )
    peers_seen = {}
    for msg in dm_msgs:
        peer_id = msg.recipient_id if msg.sender_id == user.id else msg.sender_id
        if peer_id and peer_id not in peers_seen:
            peer = db.session.get(User, peer_id)
            if peer:
                last_read = cursors.get(("dm", peer_id), 0)
                unread = Message.query.filter(
                    Message.project_id.is_(None),
                    Message.sender_id == peer_id,
                    Message.recipient_id == user.id,
                    Message.id > last_read,
                ).count()
                total_unread += unread
                peers_seen[peer_id] = {
                    "type": "dm",
                    "id": peer.id,
                    "name": peer.name,
                    "major": peer.major,
                    "avatar_color": peer.avatar_color,
                    "initials": "".join(p[0].upper() for p in peer.name.split()[:2]) or "SS",
                    "last_message": msg.to_dict(),
                    "unread_count": unread,
                }

    return jsonify(
        {
            "project_threads": project_threads,
            "dm_threads": list(peers_seen.values()),
            "total_unread": total_unread,
        }
    ), 200


@chat_bp.get("/stream")
@login_required
def stream_chat_events(user):
    once = request.args.get("once") == "1"
    user_id = user.id

    def event_gen():
        q = _subscribe(user_id)
        try:
            yield f"data: {json.dumps({'event': 'connected', 'user_id': user_id})}\n\n"
            if once:
                return
            while True:
                try:
                    msg_json = q.get(timeout=15)
                    yield f"data: {msg_json}\n\n"
                except queue.Empty:
                    yield ": keepalive\n\n"
        finally:
            _unsubscribe(user_id, q)

    return Response(
        stream_with_context(event_gen()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@chat_bp.post("/read")
@login_required
def mark_thread_read_endpoint(user):
    data = request.get_json(silent=True) or {}
    thread_type = data.get("type")
    thread_id = data.get("id")
    if thread_type not in ("project", "dm") or not thread_id:
        return jsonify({"error": "Invalid thread"}), 400
    thread_id = int(thread_id)
    last_msg_id = data.get("last_message_id")
    if not last_msg_id:
        if thread_type == "project":
            last_msg = (
                Message.query.filter_by(project_id=thread_id)
                .order_by(Message.id.desc())
                .first()
            )
        else:
            last_msg = (
                Message.query.filter(
                    Message.project_id.is_(None),
                    or_(
                        (Message.sender_id == user.id) & (Message.recipient_id == thread_id),
                        (Message.sender_id == thread_id) & (Message.recipient_id == user.id),
                    ),
                )
                .order_by(Message.id.desc())
                .first()
            )
        last_msg_id = last_msg.id if last_msg else 0
    _mark_thread_read(user.id, thread_type, thread_id, int(last_msg_id))
    db.session.commit()
    return jsonify({"ok": True}), 200


@chat_bp.get("/project/<int:project_id>")
@login_required
def get_project_messages(user, project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404
    if not any(m.user_id == user.id for m in project.members):
        return jsonify({"error": "Join the project team to view team chat"}), 403
    msgs = (
        Message.query.filter_by(project_id=project_id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )
    mark_read = request.args.get("mark_read", "1") not in ("0", "false")
    if msgs and mark_read:
        _mark_thread_read(user.id, "project", project_id, msgs[-1].id)
        db.session.commit()
    return jsonify({"messages": [m.to_dict() for m in msgs]}), 200


@chat_bp.post("/project/<int:project_id>")
@login_required
def send_project_message(user, project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"error": "Project not found"}), 404
    if not any(m.user_id == user.id for m in project.members):
        return jsonify({"error": "Join the project team to send messages"}), 403

    data = request.get_json(silent=True) or {}
    content = (data.get("content") or "").strip()
    if not content:
        return jsonify({"error": "Message cannot be empty"}), 400

    msg = Message(sender_id=user.id, project_id=project_id, content=content)
    db.session.add(msg)
    db.session.flush()
    _mark_thread_read(user.id, "project", project_id, msg.id)
    db.session.commit()
    msg_dict = msg.to_dict()
    recipient_ids = [m.user_id for m in project.members if m.user_id != user.id]
    _publish_chat_event(
        recipient_ids,
        {
            "event": "new_message",
            "thread_type": "project",
            "thread_id": project_id,
            "thread_title": project.title,
            "message": msg_dict,
        },
    )
    return jsonify({"message": msg_dict}), 201


@chat_bp.get("/dm/<int:peer_id>")
@login_required
def get_dm_messages(user, peer_id):
    if peer_id == user.id:
        return jsonify({"error": "Cannot open direct messages with yourself"}), 400
    peer = db.session.get(User, peer_id)
    if not peer:
        return jsonify({"error": "Student not found"}), 404
    msgs = (
        Message.query.filter(
            Message.project_id.is_(None),
            or_(
                (Message.sender_id == user.id) & (Message.recipient_id == peer_id),
                (Message.sender_id == peer_id) & (Message.recipient_id == user.id),
            ),
        )
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )
    mark_read = request.args.get("mark_read", "1") not in ("0", "false")
    if msgs and mark_read:
        _mark_thread_read(user.id, "dm", peer_id, msgs[-1].id)
        db.session.commit()
    return jsonify(
        {"peer": peer.to_dict(include_details=False), "messages": [m.to_dict() for m in msgs]}
    ), 200


@chat_bp.post("/dm/<int:peer_id>")
@login_required
def send_dm_message(user, peer_id):
    if peer_id == user.id:
        return jsonify({"error": "Cannot direct message yourself"}), 400
    peer = db.session.get(User, peer_id)
    if not peer:
        return jsonify({"error": "Recipient not found"}), 404

    data = request.get_json(silent=True) or {}
    content = (data.get("content") or "").strip()
    if not content:
        return jsonify({"error": "Message cannot be empty"}), 400

    msg = Message(sender_id=user.id, recipient_id=peer_id, content=content)
    db.session.add(msg)
    db.session.flush()
    _mark_thread_read(user.id, "dm", peer_id, msg.id)
    db.session.commit()
    msg_dict = msg.to_dict()
    _publish_chat_event(
        [peer_id],
        {
            "event": "new_message",
            "thread_type": "dm",
            "thread_id": user.id,
            "thread_title": user.name,
            "message": msg_dict,
        },
    )
    return jsonify({"message": msg_dict}), 201
