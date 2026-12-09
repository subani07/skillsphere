from flask import Blueprint, jsonify, request, session
from flask_bcrypt import Bcrypt
from app.models import User, UserSkill, db
from app.routes import current_user, generate_session_token, get_or_create_skill, login_required, verify_session_token

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
bcrypt = Bcrypt()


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
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    if not name or not email or len(password) < 4:
        return (
            jsonify({"error": "Name, valid email, and password (4+ chars) are required"}),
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
    session["user_id"] = user.id
    return jsonify(
        {
            "user": user.to_dict(include_details=True),
            "token": generate_session_token(user.id),
        }
    ), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    user = User.query.filter_by(email=email).first()
    if not user or not bcrypt.check_password_hash(user.password_hash, password):
        return jsonify({"error": "Invalid email or password"}), 401
    session["user_id"] = user.id
    return jsonify(
        {
            "user": user.to_dict(include_details=True),
            "token": generate_session_token(user.id),
        }
    ), 200


@auth_bp.post("/demo-login")
def demo_login():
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
    data = request.get_json(silent=True) or {}
    current_pw = data.get("current_password") or ""
    new_pw = data.get("new_password") or ""
    if not current_pw or not bcrypt.check_password_hash(user.password_hash, current_pw):
        return jsonify({"error": "Current password is incorrect"}), 401
    if len(new_pw) < 4:
        return jsonify({"error": "New password must be at least 4 characters"}), 400
    user.password_hash = bcrypt.generate_password_hash(new_pw).decode("utf-8")
    db.session.commit()
    return jsonify({"ok": True, "message": "Password updated successfully"}), 200
