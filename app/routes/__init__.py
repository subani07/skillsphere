from functools import wraps
from flask import current_app, jsonify, request, session
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from app.models import Skill, User, db

SESSION_TOKEN_SALT = "skillsphere-session"
SESSION_TOKEN_MAX_AGE = 60 * 60 * 24 * 7


def _token_serializer():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt=SESSION_TOKEN_SALT)


def generate_session_token(user_id):
    return _token_serializer().dumps({"uid": int(user_id)})


def verify_session_token(token):
    if not token:
        return None
    try:
        data = _token_serializer().loads(token, max_age=SESSION_TOKEN_MAX_AGE)
        return int(data["uid"])
    except (BadSignature, SignatureExpired, KeyError, TypeError, ValueError):
        return None


def current_user():
    token = request.headers.get("X-Session-Token")
    if not token and request.path == "/api/chat/stream":
        token = request.args.get("token")
    if token:
        uid = verify_session_token(token)
        if not uid:
            return None
        return db.session.get(User, uid)

    uid = session.get("user_id")
    if not uid:
        return None
    return db.session.get(User, uid)


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = current_user()
        if not user:
            return jsonify({"error": "Authentication required"}), 401
        return fn(user, *args, **kwargs)

    return wrapper


def get_or_create_skill(name, category="Software"):
    clean_name = name.strip()
    if not clean_name:
        return None
    existing = Skill.query.filter(db.func.lower(Skill.name) == clean_name.lower()).first()
    if existing:
        return existing
    skill = Skill(name=clean_name, category=category or "Software")
    db.session.add(skill)
    db.session.flush()
    return skill
