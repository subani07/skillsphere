import os
import uuid
from flask import Blueprint, current_app, jsonify, request
from app.models import Project, Skill, TeamMember, User, UserSkill, db
from app.routes import get_or_create_skill, login_required

profiles_bp = Blueprint("profiles", __name__, url_prefix="/api")

MAX_AVATAR_BYTES = 2 * 1024 * 1024
ALLOWED_AVATAR_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


def _is_valid_image_bytes(header: bytes) -> bool:
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return True
    if header.startswith(b"\xff\xd8\xff"):
        return True
    if header.startswith(b"GIF87a") or header.startswith(b"GIF89a"):
        return True
    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return True
    return False


def _remove_local_avatar_file(avatar_url: str):
    if avatar_url and avatar_url.startswith("/static/uploads/avatars/"):
        fname = os.path.basename(avatar_url)
        fpath = os.path.join(current_app.static_folder, "uploads", "avatars", fname)
        if os.path.isfile(fpath):
            try:
                os.remove(fpath)
            except OSError:
                pass


@profiles_bp.get("/skills")
def list_skills():
    skills = Skill.query.order_by(Skill.category.asc(), Skill.name.asc()).all()
    return jsonify({"skills": [s.to_dict() for s in skills]}), 200


@profiles_bp.get("/students")
def list_students():
    q = (request.args.get("q") or "").strip().lower()
    skill_filter = (request.args.get("skill") or "").strip().lower()
    category_filter = (request.args.get("category") or "").strip().lower()

    users = User.query.order_by(User.name.asc()).all()
    filtered = []
    for u in users:
        if q:
            haystack = " ".join(
                [u.name, u.major, u.university, u.bio]
                + [us.skill.name for us in u.skills]
            ).lower()
            if q not in haystack:
                continue
        if skill_filter:
            offered = {us.skill.name.lower() for us in u.offered_skills}
            if skill_filter not in offered:
                continue
        if category_filter:
            cats = {us.skill.category.lower() for us in u.offered_skills}
            if category_filter not in cats:
                continue
        filtered.append(u.to_dict(include_details=False))
    return jsonify({"students": filtered}), 200


@profiles_bp.get("/students/<int:student_id>")
def get_student(student_id):
    user = db.session.get(User, student_id)
    if not user:
        return jsonify({"error": "Student not found"}), 404
    data = user.to_dict(include_details=True)
    # Include projects the student belongs to
    memberships = TeamMember.query.filter_by(user_id=user.id).all()
    data["projects"] = [
        {
            "id": m.project.id,
            "title": m.project.title,
            "category": m.project.category,
            "status": m.project.status,
            "role": m.role,
            "is_lead": m.is_lead,
            "progress": m.project.compute_progress(),
        }
        for m in memberships
        if m.project
    ]
    return jsonify({"student": data}), 200


@profiles_bp.put("/profile")
@login_required
def update_profile(user):
    data = request.get_json(silent=True) or {}
    for field in (
        "name",
        "university",
        "major",
        "year",
        "bio",
        "phone",
        "discord_handle",
        "github_url",
        "linkedin_url",
        "portfolio_url",
    ):
        if field in data and data[field] is not None:
            setattr(user, field, str(data[field]).strip())

    if "availability_hours" in data and data["availability_hours"] is not None:
        try:
            user.availability_hours = max(1, min(60, int(data["availability_hours"])))
        except (TypeError, ValueError):
            pass

    if "avatar_color" in data and data["avatar_color"]:
        user.avatar_color = str(data["avatar_color"]).strip()[:20]

    # Replace offered/wanted skills if provided
    for kind_key, kind_val in (("offered_skills", "offered"), ("wanted_skills", "wanted")):
        if kind_key in data and isinstance(data[kind_key], list):
            UserSkill.query.filter_by(user_id=user.id, kind=kind_val).delete()
            seen_ids = set()
            for item in data[kind_key]:
                if isinstance(item, dict):
                    sname = (item.get("name") or "").strip()
                    cat = (item.get("category") or "Software").strip()
                    prof = max(1, min(5, int(item.get("proficiency") or 3)))
                else:
                    sname = str(item).strip()
                    cat = "Software"
                    prof = 3
                if not sname:
                    continue
                sk = get_or_create_skill(sname, cat)
                if sk and sk.id not in seen_ids:
                    seen_ids.add(sk.id)
                    db.session.add(
                        UserSkill(
                            user_id=user.id,
                            skill_id=sk.id,
                            kind=kind_val,
                            proficiency=prof,
                        )
                    )

    db.session.commit()
    return jsonify({"user": user.to_dict(include_details=True)}), 200


@profiles_bp.post("/profile/avatar")
@login_required
def upload_avatar(user):
    file = request.files.get("file")
    if not file or not file.filename:
        return jsonify({"error": "Please select an image file"}), 400

    _, ext = os.path.splitext(file.filename.lower())
    if ext not in ALLOWED_AVATAR_EXTS:
        return jsonify({"error": "Unsupported format. Use PNG, JPG, GIF, or WEBP"}), 400

    raw = file.read(MAX_AVATAR_BYTES + 1)
    if len(raw) > MAX_AVATAR_BYTES:
        return jsonify({"error": "Image must be 2 MB or smaller"}), 400
    if not _is_valid_image_bytes(raw[:16]):
        return jsonify({"error": "File is not a valid image"}), 400

    avatars_dir = os.path.join(current_app.static_folder, "uploads", "avatars")
    os.makedirs(avatars_dir, exist_ok=True)

    _remove_local_avatar_file(user.avatar_url)
    filename = f"user_{user.id}_{uuid.uuid4().hex[:10]}{ext}"
    with open(os.path.join(avatars_dir, filename), "wb") as out:
        out.write(raw)

    user.avatar_url = f"/static/uploads/avatars/{filename}"
    db.session.commit()
    return jsonify({"user": user.to_dict(include_details=True)}), 200


@profiles_bp.delete("/profile/avatar")
@login_required
def delete_avatar(user):
    _remove_local_avatar_file(user.avatar_url)
    user.avatar_url = ""
    db.session.commit()
    return jsonify({"user": user.to_dict(include_details=True)}), 200
