import os
from flask import Flask, render_template
from sqlalchemy import text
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


def create_app(test_config=None):
    app = Flask(
        __name__,
        template_folder="templates",
        static_folder="static",
    )

    instance_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "instance")
    os.makedirs(instance_dir, exist_ok=True)
    default_db_path = os.path.join(instance_dir, "skillsphere.db")

    app.config.from_mapping(
        SECRET_KEY=os.environ.get("SKILLSPHERE_SECRET", "skillsphere-dev-secret-key"),
        SQLALCHEMY_DATABASE_URI=f"sqlite:///{default_db_path}",
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        SQLALCHEMY_ENGINE_OPTIONS={"connect_args": {"timeout": 15}},
    )

    if test_config:
        app.config.update(test_config)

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

    @app.get("/")
    @app.get("/my-projects")
    @app.get("/profile")
    def index():
        return render_template("index.html")

    @app.get("/api/health")
    def health():
        return {"status": "ok", "app": "SkillSphere"}, 200

    with app.app_context():
        db.create_all()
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
