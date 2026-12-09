from datetime import datetime, timezone
import json
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def utcnow():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    university = db.Column(db.String(150), default="State Tech University")
    major = db.Column(db.String(120), default="Computer Science")
    year = db.Column(db.String(40), default="Junior")
    bio = db.Column(db.Text, default="")
    availability_hours = db.Column(db.Integer, default=12)  # hours per week
    phone = db.Column(db.String(40), default="")
    discord_handle = db.Column(db.String(80), default="")
    github_url = db.Column(db.String(255), default="")
    linkedin_url = db.Column(db.String(255), default="")
    portfolio_url = db.Column(db.String(255), default="")
    avatar_color = db.Column(db.String(20), default="#4f46e5")
    avatar_url = db.Column(db.String(255), default="")
    is_demo = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    skills = db.relationship(
        "UserSkill", back_populates="user", cascade="all, delete-orphan"
    )
    memberships = db.relationship(
        "TeamMember", back_populates="user", cascade="all, delete-orphan"
    )
    reviews_received = db.relationship(
        "PeerReview",
        foreign_keys="PeerReview.reviewee_id",
        back_populates="reviewee",
        cascade="all, delete-orphan",
    )
    reviews_given = db.relationship(
        "PeerReview",
        foreign_keys="PeerReview.reviewer_id",
        back_populates="reviewer",
        cascade="all, delete-orphan",
    )

    @property
    def offered_skills(self):
        return [us for us in self.skills if us.kind == "offered"]

    @property
    def wanted_skills(self):
        return [us for us in self.skills if us.kind == "wanted"]

    @property
    def average_rating(self):
        if not self.reviews_received:
            return None
        return round(
            sum(r.rating for r in self.reviews_received) / len(self.reviews_received), 2
        )

    @property
    def endorsement_counts(self):
        counts = {}
        for rev in self.reviews_received:
            if rev.endorsed_skills:
                for s in [x.strip() for x in rev.endorsed_skills.split(",") if x.strip()]:
                    counts[s] = counts.get(s, 0) + 1
        return counts

    @property
    def completed_swaps_count(self):
        return SkillSwapSession.query.filter(
            SkillSwapSession.status == "completed",
            db.or_(
                SkillSwapSession.proposer_id == self.id,
                SkillSwapSession.recipient_id == self.id,
            ),
        ).count()

    def to_dict(self, include_details=True):
        data = {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "university": self.university,
            "major": self.major,
            "year": self.year,
            "bio": self.bio,
            "availability_hours": self.availability_hours,
            "phone": self.phone or "",
            "discord_handle": self.discord_handle or "",
            "github_url": self.github_url or "",
            "linkedin_url": self.linkedin_url or "",
            "portfolio_url": self.portfolio_url or "",
            "avatar_color": self.avatar_color,
            "avatar_url": self.avatar_url or "",
            "is_demo": bool(self.is_demo),
            "initials": "".join(p[0].upper() for p in self.name.split()[:2]) or "SS",
            "average_rating": self.average_rating,
            "review_count": len(self.reviews_received),
            "project_count": len(self.memberships),
            "completed_swaps": self.completed_swaps_count,
            "offered_skills": [us.to_dict() for us in self.offered_skills],
            "wanted_skills": [us.to_dict() for us in self.wanted_skills],
            "endorsements": self.endorsement_counts,
        }
        if include_details:
            data["reviews_received"] = [
                r.to_dict() for r in sorted(
                    self.reviews_received, key=lambda x: x.created_at, reverse=True
                )
            ]
        return data


class Skill(db.Model):
    __tablename__ = "skills"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), unique=True, nullable=False, index=True)
    category = db.Column(db.String(60), nullable=False, default="Software")

    def to_dict(self):
        return {"id": self.id, "name": self.name, "category": self.category}


class UserSkill(db.Model):
    __tablename__ = "user_skills"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    skill_id = db.Column(db.Integer, db.ForeignKey("skills.id"), nullable=False)
    kind = db.Column(db.String(20), nullable=False, default="offered")  # offered | wanted
    proficiency = db.Column(db.Integer, nullable=False, default=3)  # 1-5

    user = db.relationship("User", back_populates="skills")
    skill = db.relationship("Skill")

    __table_args__ = (
        db.UniqueConstraint("user_id", "skill_id", "kind", name="uq_user_skill_kind"),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "skill_id": self.skill_id,
            "name": self.skill.name,
            "category": self.skill.category,
            "kind": self.kind,
            "proficiency": self.proficiency,
        }


class Project(db.Model):
    __tablename__ = "projects"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(160), nullable=False)
    summary = db.Column(db.String(280), default="")
    description = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(80), nullable=False, default="Web App")
    status = db.Column(db.String(30), nullable=False, default="recruiting")
    # recruiting | in_progress | completed
    max_team_size = db.Column(db.Integer, nullable=False, default=4)
    weekly_commitment = db.Column(db.Integer, nullable=False, default=10)
    deadline = db.Column(db.String(30), default="")
    owner_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    owner = db.relationship("User")
    required_skills = db.relationship(
        "ProjectSkill", back_populates="project", cascade="all, delete-orphan"
    )
    members = db.relationship(
        "TeamMember", back_populates="project", cascade="all, delete-orphan"
    )
    join_requests = db.relationship(
        "JoinRequest", back_populates="project", cascade="all, delete-orphan"
    )
    tasks = db.relationship(
        "Task", back_populates="project", cascade="all, delete-orphan"
    )
    milestones = db.relationship(
        "Milestone", back_populates="project", cascade="all, delete-orphan"
    )
    messages = db.relationship(
        "Message", back_populates="project", cascade="all, delete-orphan"
    )
    activities = db.relationship(
        "ActivityLog", back_populates="project", cascade="all, delete-orphan"
    )

    def compute_progress(self):
        total = len(self.tasks)
        if total == 0:
            if self.status == "completed":
                return 100
            return 0
        weights = {"low": 1.0, "medium": 1.5, "high": 2.0, "urgent": 2.5}
        status_factor = {"todo": 0.0, "in_progress": 0.4, "in_review": 0.8, "done": 1.0}
        weighted_total = sum(weights.get(t.priority, 1.5) for t in self.tasks)
        weighted_done = sum(
            weights.get(t.priority, 1.5) * status_factor.get(t.status, 0.0)
            for t in self.tasks
        )
        return int(round((weighted_done / weighted_total) * 100)) if weighted_total else 0

    def skill_coverage(self):
        team_skills = {}
        for m in self.members:
            for us in m.user.offered_skills:
                name = us.skill.name
                if name not in team_skills or us.proficiency > team_skills[name]:
                    team_skills[name] = us.proficiency

        coverage = []
        covered_count = 0
        for ps in self.required_skills:
            sname = ps.skill.name
            team_level = team_skills.get(sname, 0)
            is_covered = team_level >= 1
            if is_covered:
                covered_count += 1
            coverage.append(
                {
                    "skill_id": ps.skill_id,
                    "name": sname,
                    "category": ps.skill.category,
                    "min_proficiency": ps.min_proficiency,
                    "team_proficiency": team_level,
                    "covered": is_covered,
                    "gap": max(0, ps.min_proficiency - team_level),
                }
            )
        pct = (
            int(round((covered_count / len(self.required_skills)) * 100))
            if self.required_skills
            else 100
        )
        return {"items": coverage, "coverage_pct": pct}

    def to_dict(self, include_details=False):
        task_counts = {"todo": 0, "in_progress": 0, "in_review": 0, "done": 0}
        for t in self.tasks:
            task_counts[t.status] = task_counts.get(t.status, 0) + 1
        cov = self.skill_coverage()
        data = {
            "id": self.id,
            "title": self.title,
            "summary": self.summary,
            "description": self.description,
            "category": self.category,
            "status": self.status,
            "max_team_size": self.max_team_size,
            "current_team_size": len(self.members),
            "open_slots": max(0, self.max_team_size - len(self.members)),
            "weekly_commitment": self.weekly_commitment,
            "deadline": self.deadline,
            "owner_id": self.owner_id,
            "owner_name": self.owner.name if self.owner else "",
            "progress": self.compute_progress(),
            "task_counts": task_counts,
            "total_tasks": len(self.tasks),
            "required_skills": [ps.to_dict() for ps in self.required_skills],
            "skill_coverage": cov,
            "members": [m.to_dict() for m in self.members],
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_details:
            data["tasks"] = [t.to_dict() for t in self.tasks]
            data["milestones"] = [
                m.to_dict() for m in sorted(self.milestones, key=lambda x: x.id)
            ]
            data["join_requests"] = [
                jr.to_dict()
                for jr in sorted(
                    self.join_requests, key=lambda x: x.created_at, reverse=True
                )
            ]
            data["activities"] = [
                a.to_dict()
                for a in sorted(
                    self.activities, key=lambda x: x.created_at, reverse=True
                )[:20]
            ]
        return data


class ProjectSkill(db.Model):
    __tablename__ = "project_skills"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False)
    skill_id = db.Column(db.Integer, db.ForeignKey("skills.id"), nullable=False)
    min_proficiency = db.Column(db.Integer, nullable=False, default=3)

    project = db.relationship("Project", back_populates="required_skills")
    skill = db.relationship("Skill")

    __table_args__ = (
        db.UniqueConstraint("project_id", "skill_id", name="uq_project_skill"),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "skill_id": self.skill_id,
            "name": self.skill.name,
            "category": self.skill.category,
            "min_proficiency": self.min_proficiency,
        }


class TeamMember(db.Model):
    __tablename__ = "team_members"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    role = db.Column(db.String(80), nullable=False, default="Contributor")
    is_lead = db.Column(db.Boolean, default=False)
    joined_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    project = db.relationship("Project", back_populates="members")
    user = db.relationship("User", back_populates="memberships")

    __table_args__ = (
        db.UniqueConstraint("project_id", "user_id", name="uq_project_member"),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "project_id": self.project_id,
            "user_id": self.user_id,
            "name": self.user.name,
            "major": self.user.major,
            "year": self.user.year,
            "avatar_color": self.user.avatar_color,
            "avatar_url": self.user.avatar_url or "",
            "initials": "".join(p[0].upper() for p in self.user.name.split()[:2]) or "SS",
            "role": self.role,
            "is_lead": self.is_lead,
            "average_rating": self.user.average_rating,
            "offered_skills": [us.to_dict() for us in self.user.offered_skills],
            "joined_at": self.joined_at.isoformat() if self.joined_at else None,
        }


class JoinRequest(db.Model):
    __tablename__ = "join_requests"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    kind = db.Column(db.String(20), nullable=False, default="request")  # request | invite
    proposed_role = db.Column(db.String(80), default="Contributor")
    message = db.Column(db.Text, default="")
    status = db.Column(db.String(20), nullable=False, default="pending")
    # pending | accepted | declined
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    project = db.relationship("Project", back_populates="join_requests")
    user = db.relationship("User")

    def to_dict(self):
        lead_member = None
        if self.project:
            lead_member = next((m for m in self.project.members if m.is_lead), None)
        lead_user = lead_member.user if lead_member else None
        return {
            "id": self.id,
            "project_id": self.project_id,
            "project_title": self.project.title if self.project else "",
            "project_lead_id": lead_user.id if lead_user else None,
            "project_lead_name": lead_user.name if lead_user else "",
            "project_lead_major": lead_user.major if lead_user else "",
            "project_lead_avatar_color": lead_user.avatar_color if lead_user else "#4f46e5",
            "project_lead_avatar_url": lead_user.avatar_url if lead_user else "",
            "project_lead_initials": (
                "".join(p[0].upper() for p in lead_user.name.split()[:2])
                if lead_user
                else "SS"
            ),
            "user_id": self.user_id,
            "user_name": self.user.name if self.user else "",
            "user_email": self.user.email if self.user else "",
            "user_university": self.user.university if self.user else "",
            "user_major": self.user.major if self.user else "",
            "user_avatar_color": self.user.avatar_color if self.user else "#4f46e5",
            "user_avatar_url": self.user.avatar_url if self.user else "",
            "user_initials": (
                "".join(p[0].upper() for p in self.user.name.split()[:2])
                if self.user
                else "SS"
            ),
            "user_skills": [us.to_dict() for us in self.user.offered_skills] if self.user else [],
            "kind": self.kind,
            "proposed_role": self.proposed_role,
            "message": self.message,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Task(db.Model):
    __tablename__ = "tasks"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False)
    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text, default="")
    status = db.Column(db.String(30), nullable=False, default="todo")
    # todo | in_progress | in_review | done
    priority = db.Column(db.String(20), nullable=False, default="medium")
    # low | medium | high | urgent
    skill_tag = db.Column(db.String(60), default="")
    due_date = db.Column(db.String(30), default="")
    assignee_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    project = db.relationship("Project", back_populates="tasks")
    assignee = db.relationship("User", foreign_keys=[assignee_id])
    creator = db.relationship("User", foreign_keys=[created_by])

    def to_dict(self):
        return {
            "id": self.id,
            "project_id": self.project_id,
            "title": self.title,
            "description": self.description,
            "status": self.status,
            "priority": self.priority,
            "skill_tag": self.skill_tag,
            "due_date": self.due_date,
            "assignee_id": self.assignee_id,
            "assignee_name": self.assignee.name if self.assignee else None,
            "assignee_color": self.assignee.avatar_color if self.assignee else None,
            "assignee_initials": (
                "".join(p[0].upper() for p in self.assignee.name.split()[:2])
                if self.assignee
                else None
            ),
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Milestone(db.Model):
    __tablename__ = "milestones"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False)
    title = db.Column(db.String(160), nullable=False)
    target_date = db.Column(db.String(30), default="")
    completed = db.Column(db.Boolean, default=False)

    project = db.relationship("Project", back_populates="milestones")

    def to_dict(self):
        return {
            "id": self.id,
            "project_id": self.project_id,
            "title": self.title,
            "target_date": self.target_date,
            "completed": self.completed,
        }


class Message(db.Model):
    __tablename__ = "messages"

    id = db.Column(db.Integer, primary_key=True)
    sender_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=True)
    recipient_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    content = db.Column(db.Text, nullable=False, default="")
    attachment_url = db.Column(db.String(255), default="")
    attachment_name = db.Column(db.String(255), default="")
    attachment_type = db.Column(db.String(30), default="")
    attachment_mime = db.Column(db.String(100), default="")
    attachment_size = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    sender = db.relationship("User", foreign_keys=[sender_id])
    recipient = db.relationship("User", foreign_keys=[recipient_id])
    project = db.relationship("Project", back_populates="messages")

    def to_dict(self):
        return {
            "id": self.id,
            "sender_id": self.sender_id,
            "sender_name": self.sender.name if self.sender else "Unknown",
            "sender_color": self.sender.avatar_color if self.sender else "#4f46e5",
            "sender_avatar_url": self.sender.avatar_url if self.sender else "",
            "sender_initials": (
                "".join(p[0].upper() for p in self.sender.name.split()[:2])
                if self.sender
                else "SS"
            ),
            "project_id": self.project_id,
            "recipient_id": self.recipient_id,
            "recipient_name": self.recipient.name if self.recipient else None,
            "content": self.content or "",
            "attachment_url": self.attachment_url or "",
            "attachment_name": self.attachment_name or "",
            "attachment_type": self.attachment_type or "",
            "attachment_mime": self.attachment_mime or "",
            "attachment_size": self.attachment_size or 0,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class PeerReview(db.Model):
    __tablename__ = "peer_reviews"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False)
    reviewer_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    reviewee_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    rating = db.Column(db.Integer, nullable=False)  # 1-5 overall
    technical_score = db.Column(db.Integer, nullable=False, default=5)
    communication_score = db.Column(db.Integer, nullable=False, default=5)
    reliability_score = db.Column(db.Integer, nullable=False, default=5)
    endorsed_skills = db.Column(db.String(255), default="")  # comma-separated skill names
    comment = db.Column(db.Text, default="")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    project = db.relationship("Project")
    reviewer = db.relationship(
        "User", foreign_keys=[reviewer_id], back_populates="reviews_given"
    )
    reviewee = db.relationship(
        "User", foreign_keys=[reviewee_id], back_populates="reviews_received"
    )

    __table_args__ = (
        db.UniqueConstraint(
            "project_id", "reviewer_id", "reviewee_id", name="uq_peer_review_once"
        ),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "project_id": self.project_id,
            "project_title": self.project.title if self.project else "",
            "reviewer_id": self.reviewer_id,
            "reviewer_name": self.reviewer.name if self.reviewer else "",
            "reviewer_color": self.reviewer.avatar_color if self.reviewer else "#4f46e5",
            "reviewee_id": self.reviewee_id,
            "reviewee_name": self.reviewee.name if self.reviewee else "",
            "rating": self.rating,
            "technical_score": self.technical_score,
            "communication_score": self.communication_score,
            "reliability_score": self.reliability_score,
            "endorsed_skills": [
                s.strip() for s in self.endorsed_skills.split(",") if s.strip()
            ]
            if self.endorsed_skills
            else [],
            "comment": self.comment,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ActivityLog(db.Model):
    __tablename__ = "activity_logs"

    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey("projects.id"), nullable=False)
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    action = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    project = db.relationship("Project", back_populates="activities")
    actor = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "project_id": self.project_id,
            "actor_id": self.actor_id,
            "actor_name": self.actor.name if self.actor else "System",
            "action": self.action,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ChatReadState(db.Model):
    __tablename__ = "chat_read_states"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    thread_type = db.Column(db.String(20), nullable=False)  # 'project' | 'dm'
    thread_id = db.Column(db.Integer, nullable=False)
    last_read_message_id = db.Column(db.Integer, default=0, nullable=False)

    __table_args__ = (
        db.UniqueConstraint("user_id", "thread_type", "thread_id", name="uq_chat_read_state"),
    )


class SkillSwapSession(db.Model):
    __tablename__ = "skill_swap_sessions"

    id = db.Column(db.Integer, primary_key=True)
    proposer_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    recipient_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    teach_skill = db.Column(db.String(100), nullable=False)
    learn_skill = db.Column(db.String(100), nullable=False)
    scheduled_at = db.Column(db.String(60), nullable=False)
    duration_minutes = db.Column(db.Integer, default=45, nullable=False)
    meeting_link = db.Column(db.String(255), default="")
    notes = db.Column(db.Text, default="")
    status = db.Column(db.String(20), default="proposed", nullable=False)
    # proposed | accepted | declined | completed | cancelled
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    proposer = db.relationship("User", foreign_keys=[proposer_id])
    recipient = db.relationship("User", foreign_keys=[recipient_id])

    def _user_summary(self, u):
        if not u:
            return {"id": None, "name": "Student", "initials": "SS", "avatar_color": "#4f46e5", "avatar_url": "", "major": ""}
        return {
            "id": u.id,
            "name": u.name,
            "initials": "".join(p[0].upper() for p in u.name.split()[:2]) or "SS",
            "avatar_color": u.avatar_color,
            "avatar_url": u.avatar_url or "",
            "major": u.major,
        }

    def to_dict(self):
        return {
            "id": self.id,
            "proposer_id": self.proposer_id,
            "recipient_id": self.recipient_id,
            "proposer": self._user_summary(self.proposer),
            "recipient": self._user_summary(self.recipient),
            "teach_skill": self.teach_skill,
            "learn_skill": self.learn_skill,
            "scheduled_at": self.scheduled_at,
            "duration_minutes": self.duration_minutes,
            "meeting_link": self.meeting_link or "",
            "notes": self.notes or "",
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    kind = db.Column(db.String(40), nullable=False)
    title = db.Column(db.String(180), nullable=False)
    body = db.Column(db.String(300), default="")
    link_view = db.Column(db.String(40), default="matchmaker")
    link_data = db.Column(db.Text, default="{}")
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    is_read = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    actor = db.relationship("User", foreign_keys=[actor_id])

    def to_dict(self):
        try:
            parsed_data = json.loads(self.link_data or "{}")
        except (TypeError, ValueError):
            parsed_data = {}
        return {
            "id": self.id,
            "user_id": self.user_id,
            "kind": self.kind,
            "title": self.title,
            "body": self.body or "",
            "link_view": self.link_view,
            "link_data": parsed_data,
            "actor_id": self.actor_id,
            "actor_name": self.actor.name if self.actor else "",
            "actor_avatar_color": self.actor.avatar_color if self.actor else "#4f46e5",
            "actor_avatar_url": self.actor.avatar_url if self.actor else "",
            "actor_initials": (
                "".join(p[0].upper() for p in self.actor.name.split()[:2])
                if self.actor
                else "SS"
            ),
            "is_read": bool(self.is_read),
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class CallSession(db.Model):
    __tablename__ = "call_sessions"

    id = db.Column(db.Integer, primary_key=True)
    caller_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    callee_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    call_type = db.Column(db.String(20), default="audio", nullable=False)  # audio | video
    status = db.Column(db.String(20), default="ringing", nullable=False)
    # ringing | active | ended | declined | missed
    started_at = db.Column(db.DateTime(timezone=True), nullable=True)
    ended_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    caller = db.relationship("User", foreign_keys=[caller_id])
    callee = db.relationship("User", foreign_keys=[callee_id])

    def _user_summary(self, u):
        if not u:
            return {"id": None, "name": "Student", "initials": "SS", "avatar_color": "#4f46e5", "avatar_url": ""}
        return {
            "id": u.id,
            "name": u.name,
            "initials": "".join(p[0].upper() for p in u.name.split()[:2]) or "SS",
            "avatar_color": u.avatar_color,
            "avatar_url": u.avatar_url or "",
        }

    def to_dict(self):
        duration_sec = None
        if self.started_at and self.ended_at:
            duration_sec = max(0, int((self.ended_at - self.started_at).total_seconds()))
        return {
            "id": self.id,
            "caller_id": self.caller_id,
            "callee_id": self.callee_id,
            "caller": self._user_summary(self.caller),
            "callee": self._user_summary(self.callee),
            "call_type": self.call_type,
            "status": self.status,
            "duration_seconds": duration_sec,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
