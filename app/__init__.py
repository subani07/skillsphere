from datetime import timedelta
import os
import secrets
from flask import Flask, jsonify, render_template, request
from sqlalchemy import text
from werkzeug.middleware.proxy_fix import ProxyFix
from app.models import db
from app.routes.auth import auth_bp, bcrypt
from app.routes.calls import calls_bp
from app.routes.chat import chat_bp
from app.routes.matching import matching_bp
from app.routes.notifications import notifications_bp
from app.routes.profiles import profiles_bp
from app.routes.projects import projects_bp
from app.routes.reviews import reviews_bp
from app.routes.swaps import swaps_bp
from app.routes.tasks import tasks_bp
from app.seed import seed_database


def _resolve_database_uri(default_sqlite_path: str) -> str:
    uri = (os.environ.get("DATABASE_URL") or "").strip()
    if uri:
        if uri.startswith("postgres://"):
            uri = "postgresql://" + uri[len("postgres://") :]
        return uri
    return f"sqlite:///{default_sqlite_path}"


def create_app(test_config=None):
    app = Flask(
        __name__,
        template_folder="templates",
        static_folder="static",
    )

    is_prod = bool(
        os.environ.get("RENDER")
        or os.environ.get("SKILLSPHERE_ENV", "").lower() == "production"
    )
    is_testing = bool(test_config and test_config.get("TESTING"))

    data_dir = (os.environ.get("SKILLSPHERE_DATA_DIR") or "").strip()
    if data_dir:
        instance_dir = data_dir
    else:
        instance_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "instance")
    os.makedirs(instance_dir, exist_ok=True)
    default_db_path = os.path.join(instance_dir, "skillsphere.db")

    db_uri = _resolve_database_uri(default_db_path)
    if test_config and test_config.get("SQLALCHEMY_DATABASE_URI"):
        db_uri = test_config["SQLALCHEMY_DATABASE_URI"]

    env_secret = os.environ.get("SKILLSPHERE_SECRET") or os.environ.get("SECRET_KEY")
    if is_prod and not is_testing:
        secret_key = env_secret if env_secret and len(env_secret) >= 16 else secrets.token_hex(32)
    else:
        secret_key = env_secret or "skillsphere-dev-secret-key"

    engine_options = {}
    if db_uri.startswith("sqlite"):
        engine_options = {"connect_args": {"timeout": 15}}
    else:
        engine_options = {"pool_pre_ping": True}

    app.config.from_mapping(
        SECRET_KEY=secret_key,
        SQLALCHEMY_DATABASE_URI=db_uri,
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        SQLALCHEMY_ENGINE_OPTIONS=engine_options,
        MAX_CONTENT_LENGTH=16 * 1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=(is_prod and not is_testing),
        PERMANENT_SESSION_LIFETIME=timedelta(days=7),
        DEMO_LOGIN_DISABLED=os.environ.get("DISABLE_DEMO_LOGIN", "").lower() in ("1", "true", "yes"),
    )

    if test_config:
        app.config.update(test_config)

    if is_prod and not app.config.get("TESTING"):
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    db.init_app(app)
    bcrypt.init_app(app)

    app.register_blueprint(auth_bp)
    app.register_blueprint(profiles_bp)
    app.register_blueprint(matching_bp)
    app.register_blueprint(projects_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(chat_bp)
    app.register_blueprint(reviews_bp)
    app.register_blueprint(swaps_bp)
    app.register_blueprint(notifications_bp)
    app.register_blueprint(calls_bp)

    @app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(self), microphone=(self), geolocation=()",
        )
        if request.path.startswith("/static/uploads/"):
            response.headers["Content-Security-Policy"] = (
                "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'none'; script-src 'none';"
            )
        else:
            response.headers.setdefault(
                "Content-Security-Policy",
                "default-src 'self'; "
                "script-src 'self' 'unsafe-inline'; "
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                "font-src 'self' https://fonts.gstatic.com; "
                "img-src 'self' data: blob:; "
                "media-src 'self' blob:; "
                "connect-src 'self'; "
                "frame-ancestors 'self'; "
                "base-uri 'self'; "
                "form-action 'self';",
            )
        if request.is_secure or (is_prod and not app.config.get("TESTING")):
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        if request.path.startswith("/api/") and request.path != "/api/chat/stream":
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    @app.errorhandler(413)
    def handle_payload_too_large(_err):
        return jsonify({"error": "Uploaded file exceeds the 16 MB request limit"}), 413

    @app.errorhandler(500)
    def handle_internal_error(_err):
        db.session.rollback()
        return jsonify({"error": "Internal server error"}), 500

    @app.get("/")
    @app.get("/my-projects")
    @app.get("/profile")
    def index():
        return render_template("index.html")

    @app.get("/api/health")
    def health():
        db.session.execute(text("SELECT 1"))
        return {"status": "ok", "app": "SkillSphere"}, 200

    with app.app_context():
        db.create_all()
        if db.engine.dialect.name == "sqlite":
            _ensure_user_contact_columns()
            _ensure_message_attachment_columns()
        if not app.config.get("SKIP_SEED"):
            seed_database(bcrypt)

    return app


def _ensure_message_attachment_columns():
    """Add attachment columns to existing SQLite messages table if missing."""
    cols = {
        row[1]
        for row in db.session.execute(text("PRAGMA table_info(messages)")).fetchall()
    }
    migrations = [
        ("attachment_url", "VARCHAR(255) DEFAULT ''"),
        ("attachment_name", "VARCHAR(255) DEFAULT ''"),
        ("attachment_type", "VARCHAR(30) DEFAULT ''"),
        ("attachment_mime", "VARCHAR(100) DEFAULT ''"),
        ("attachment_size", "INTEGER DEFAULT 0"),
    ]
    added = False
    for col_name, col_def in migrations:
        if col_name not in cols:
            db.session.execute(text(f"ALTER TABLE messages ADD COLUMN {col_name} {col_def}"))
            added = True
    if added:
        db.session.commit()


def _ensure_user_contact_columns():
    """Add new columns to existing SQLite users table if missing."""
    cols = {
        row[1]
        for row in db.session.execute(text("PRAGMA table_info(users)")).fetchall()
    }
    migrations = [
        ("phone", "VARCHAR(40) DEFAULT ''"),
        ("discord_handle", "VARCHAR(80) DEFAULT ''"),
        ("linkedin_url", "VARCHAR(255) DEFAULT ''"),
        ("avatar_url", "VARCHAR(255) DEFAULT ''"),
        ("is_demo", "BOOLEAN NOT NULL DEFAULT 0"),
    ]
    added = False
    added_is_demo = False
    for col_name, col_def in migrations:
        if col_name not in cols:
            db.session.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_def}"))
            added = True
            if col_name == "is_demo":
                added_is_demo = True
    if added_is_demo:
        db.session.execute(
            text(
                "UPDATE users SET is_demo = 1 WHERE email IN ("
                "'maya@skillsphere.edu','liam@skillsphere.edu','priya@skillsphere.edu',"
                "'noah@skillsphere.edu','elena@skillsphere.edu','marcus@skillsphere.edu',"
                "'chloe@skillsphere.edu')"
            )
        )
    if added:
        db.session.commit()
