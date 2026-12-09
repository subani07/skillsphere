from collections import defaultdict, deque
import threading
import time
from flask import Blueprint, current_app, jsonify, request, session
from flask_bcrypt import Bcrypt
from app.models import User, UserSkill, db
from app.routes import current_user, generate_session_token, get_or_create_skill, login_required, verify_session_token

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
bcrypt = Bcrypt()

_rate_lock = threading.Lock()
_rate_buckets = defaultdict(deque)


def _check_rate_limit(bucket_name: str, limit: int = 20, window_seconds: int = 60):
    """Simple sliding-window IP rate limiter for auth endpoints."""
    if current_app.config.get("TESTING") and not current_app.config.get("ENABLE_RATE_LIMIT_IN_TESTS"):
        return None
    ip = request.remote_addr or "unknown"
    key = f"{bucket_name}:{ip}"
    now = time.monotonic()
    cutoff = now - window_seconds
    with _rate_lock:
        q = _rate_buckets[key]
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= limit:
            return jsonify({"error": "Too many attempts. Please wait a minute and try again."}), 429
        q.append(now)
    return None


@auth_bp.get("/me")
def get_me():
    user = current_user()
    if not user:
        return jsonify({"user": None}), 200
    return jsonify(
        {
            "user": user.to_dict(include_details=True),
            "token": generate_session_token(user.id),
        }
    ), 200


@auth_bp.post("/register")
def register():
    limited = _check_rate_limit("register", limit=15, window_seconds=60)
    if limited:
        return limited
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not name or not email or "@" not in email or len(password) < 8:
        return (
            jsonify({"error": "Name, valid email, and password (8+ chars) are required"}),
            400,
        )

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with that email already exists"}), 409

    pw_hash = bcrypt.generate_password_hash(password).decode("utf-8")
    user = User(
        name=name,
        email=email,
        password_hash=pw_hash,
        university=(data.get("university") or "State Tech University").strip(),
        major=(data.get("major") or "Computer Science").strip(),
        year=(data.get("year") or "Junior").strip(),
        bio=(data.get("bio") or "").strip(),
        availability_hours=int(data.get("availability_hours") or 12),
        phone=(data.get("phone") or "").strip()[:40],
        discord_handle=(data.get("discord_handle") or "").strip()[:80],
        github_url=(data.get("github_url") or "").strip()[:255],
        linkedin_url=(data.get("linkedin_url") or "").strip()[:255],
        portfolio_url=(data.get("portfolio_url") or "").strip()[:255],
        avatar_color=data.get("avatar_color") or "#4f46e5",
        is_demo=False,
    )
    db.session.add(user)
    db.session.flush()

    for item in data.get("offered_skills") or []:
        sname = item.get("name") if isinstance(item, dict) else str(item)
        cat = item.get("category", "Software") if isinstance(item, dict) else "Software"
        prof = int(item.get("proficiency", 3)) if isinstance(item, dict) else 3
        sk = get_or_create_skill(sname, cat)
        if sk:
            db.session.add(
                UserSkill(user_id=user.id, skill_id=sk.id, kind="offered", proficiency=prof)
            )

    for item in data.get("wanted_skills") or []:
        sname = item.get("name") if isinstance(item, dict) else str(item)
        cat = item.get("category", "Software") if isinstance(item, dict) else "Software"
        prof = int(item.get("proficiency", 4)) if isinstance(item, dict) else 4
        sk = get_or_create_skill(sname, cat)
        if sk:
            db.session.add(
                UserSkill(user_id=user.id, skill_id=sk.id, kind="wanted", proficiency=prof)
            )

    db.session.commit()
    session.permanent = True
    session["user_id"] = user.id
    return jsonify(
        {
            "user": user.to_dict(include_details=True),
            "token": generate_session_token(user.id),
        }
    ), 201


@auth_bp.post("/login")
def login():
    limited = _check_rate_limit("login", limit=20, window_seconds=60)
    if limited:
        return limited
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    user = User.query.filter_by(email=email).first()
    if not user or not bcrypt.check_password_hash(user.password_hash, password):
        return jsonify({"error": "Invalid email or password"}), 401
    session.permanent = True
    session["user_id"] = user.id
    return jsonify(
        {
            "user": user.to_dict(include_details=True),
            "token": generate_session_token(user.id),
        }
    ), 200


@auth_bp.post("/demo-login")
def demo_login():
    if current_app.config.get("DEMO_LOGIN_DISABLED"):
        return jsonify({"error": "Demo login is disabled in this environment"}), 403
    limited = _check_rate_limit("demo_login", limit=30, window_seconds=60)
    if limited:
        return limited
    data = request.get_json(silent=True) or {}
    user_id = data.get("user_id")
    email = (data.get("email") or "").strip().lower()
    user = None
    if user_id:
        user = db.session.get(User, int(user_id))
    elif email:
        user = User.query.filter_by(email=email).first()
    else:
        user = User.query.filter_by(is_demo=True).order_by(User.id.asc()).first()

    if not user:
        return jsonify({"error": "Demo student account not found"}), 404
    if not user.is_demo:
        return jsonify({"error": "Password authentication is required for this account"}), 403
    session.permanent = True
    session["user_id"] = user.id
    return jsonify(
        {
            "user": user.to_dict(include_details=True),
            "token": generate_session_token(user.id),
        }
    ), 200


@auth_bp.post("/logout")
def logout():
    token = request.headers.get("X-Session-Token")
    if token:
        token_uid = verify_session_token(token)
        if token_uid and session.get("user_id") == token_uid:
            session.pop("user_id", None)
    else:
        session.pop("user_id", None)
    return jsonify({"ok": True}), 200


@auth_bp.post("/change-password")
@login_required
def change_password(user):
    limited = _check_rate_limit("change_password", limit=10, window_seconds=60)
    if limited:
        return limited
    data = request.get_json(silent=True) or {}
    current_pw = data.get("current_password") or ""
    new_pw = data.get("new_password") or ""
    if not current_pw or not bcrypt.check_password_hash(user.password_hash, current_pw):
        return jsonify({"error": "Current password is incorrect"}), 401
    if len(new_pw) < 8:
        return jsonify({"error": "New password must be at least 8 characters"}), 400
    user.password_hash = bcrypt.generate_password_hash(new_pw).decode("utf-8")
    db.session.commit()
    return jsonify({"ok": True, "message": "Password updated successfully"}), 200
