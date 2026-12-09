from app.models import (
    ActivityLog,
    JoinRequest,
    Message,
    Milestone,
    PeerReview,
    Project,
    ProjectSkill,
    Skill,
    Task,
    TeamMember,
    User,
    UserSkill,
    db,
)


def seed_database(bcrypt):
    if User.query.first():
        return

    skill_catalog = [
        ("React", "Frontend"),
        ("TypeScript", "Frontend"),
        ("CSS / Tailwind", "Frontend"),
        ("Figma", "UI/UX"),
        ("User Research", "UI/UX"),
        ("Python", "Backend"),
        ("FastAPI", "Backend"),
        ("Flask", "Backend"),
        ("Node.js", "Backend"),
        ("PostgreSQL", "Backend"),
        ("PyTorch", "AI/ML"),
        ("TensorFlow", "AI/ML"),
        ("NLP / LLMs", "AI/ML"),
        ("Computer Vision", "AI/ML"),
        ("Pandas / SQL", "Data"),
        ("Data Visualization", "Data"),
        ("Flutter", "Mobile"),
        ("Swift / iOS", "Mobile"),
        ("Docker", "DevOps"),
        ("AWS / Cloud", "DevOps"),
        ("CI/CD", "DevOps"),
        ("App Security", "Security"),
        ("Embedded C++", "Hardware/IoT"),
        ("Raspberry Pi / IoT", "Hardware/IoT"),
    ]
    skills_by_name = {}
    for sname, scat in skill_catalog:
        sk = Skill(name=sname, category=scat)
        db.session.add(sk)
        skills_by_name[sname] = sk
    db.session.flush()

    pw_hash = bcrypt.generate_password_hash("demo1234").decode("utf-8")

    students_data = [
        {
            "name": "Maya Patel",
            "email": "maya@skillsphere.edu",
            "university": "Pacific Institute of Technology",
            "major": "Human-Computer Interaction & CS",
            "year": "Junior",
            "bio": "Frontend & UI/UX builder obsessed with accessible design systems. Looking to team up with ML and backend engineers to ship AI-powered student tools.",
            "availability_hours": 14,
            "phone": "+1 (415) 555-0142",
            "discord_handle": "@mayapatel.ui",
            "github_url": "https://github.com/mayapatel-ui",
            "linkedin_url": "https://linkedin.com/in/mayapatel-ui",
            "portfolio_url": "https://mayapatel.design",
            "avatar_color": "#4f46e5",
            "offered": [("React", 5), ("TypeScript", 4), ("Figma", 5), ("CSS / Tailwind", 5)],
            "wanted": [("PyTorch", 4), ("FastAPI", 4), ("Docker", 3)],
        },
        {
            "name": "Liam Chen",
            "email": "liam@skillsphere.edu",
            "university": "Pacific Institute of Technology",
            "major": "Artificial Intelligence",
            "year": "Senior",
            "bio": "ML researcher focused on NLP & RAG pipelines. Strong in Python and PyTorch, eager to learn modern React UIs and production Docker deployments.",
            "availability_hours": 15,
            "phone": "+1 (415) 555-0188",
            "discord_handle": "@liamchen.ml",
            "github_url": "https://github.com/liamchen-ml",
            "linkedin_url": "https://linkedin.com/in/liamchen-ml",
            "portfolio_url": "",
            "avatar_color": "#0891b2",
            "offered": [("Python", 5), ("PyTorch", 5), ("NLP / LLMs", 4), ("FastAPI", 4)],
            "wanted": [("React", 5), ("Figma", 3), ("Docker", 4)],
        },
        {
            "name": "Priya Nair",
            "email": "priya@skillsphere.edu",
            "university": "Bayview University",
            "major": "Software Engineering",
            "year": "Senior",
            "bio": "Backend architect & cloud systems lead. I build scalable APIs, relational databases, and CI/CD pipelines. Want to explore Flutter & Computer Vision.",
            "availability_hours": 12,
            "phone": "+1 (510) 555-0164",
            "discord_handle": "@priyanair.dev",
            "github_url": "https://github.com/priyanair-dev",
            "linkedin_url": "https://linkedin.com/in/priyanair-dev",
            "portfolio_url": "https://priyanair.dev",
            "avatar_color": "#059669",
            "offered": [("Python", 4), ("Node.js", 5), ("PostgreSQL", 5), ("Docker", 5), ("AWS / Cloud", 4)],
            "wanted": [("Flutter", 4), ("Computer Vision", 3), ("TypeScript", 4)],
        },
        {
            "name": "Noah Rivera",
            "email": "noah@skillsphere.edu",
            "university": "Pacific Institute of Technology",
            "major": "Mobile & Distributed Systems",
            "year": "Sophomore",
            "bio": "Cross-platform mobile developer shipping clean Flutter and iOS apps. Looking for backend & ML partners for hackathon and capstone builds.",
            "availability_hours": 16,
            "phone": "+1 (408) 555-0129",
            "discord_handle": "@noahrivera",
            "github_url": "https://github.com/noahrivera",
            "linkedin_url": "https://linkedin.com/in/noahrivera",
            "portfolio_url": "",
            "avatar_color": "#d97706",
            "offered": [("Flutter", 5), ("Swift / iOS", 4), ("User Research", 4), ("Figma", 3)],
            "wanted": [("PostgreSQL", 4), ("AWS / Cloud", 4), ("Flask", 3)],
        },
        {
            "name": "Elena Brooks",
            "email": "elena@skillsphere.edu",
            "university": "Bayview University",
            "major": "Data Science & Economics",
            "year": "Junior",
            "bio": "Data storyteller turning messy campus & sustainability datasets into interactive dashboards and predictive models.",
            "availability_hours": 10,
            "phone": "+1 (510) 555-0177",
            "discord_handle": "@elenabrooks",
            "github_url": "https://github.com/elenabrooks-ds",
            "linkedin_url": "https://linkedin.com/in/elenabrooks-ds",
            "portfolio_url": "",
            "avatar_color": "#db2777",
            "offered": [("Pandas / SQL", 5), ("Data Visualization", 5), ("Python", 4), ("TensorFlow", 3)],
            "wanted": [("React", 4), ("FastAPI", 3), ("App Security", 3)],
        },
        {
            "name": "Marcus Vance",
            "email": "marcus@skillsphere.edu",
            "university": "Pacific Institute of Technology",
            "major": "Cybersecurity",
            "year": "Senior",
            "bio": "Security engineer & DevOps generalist. I harden APIs, automate GitHub Actions pipelines, and mentor teams on secure auth.",
            "availability_hours": 11,
            "phone": "+1 (650) 555-0135",
            "discord_handle": "@marcusvance.sec",
            "github_url": "https://github.com/marcusvance-sec",
            "linkedin_url": "https://linkedin.com/in/marcusvance-sec",
            "portfolio_url": "",
            "avatar_color": "#7c3aed",
            "offered": [("App Security", 5), ("Docker", 5), ("CI/CD", 5), ("Flask", 4)],
            "wanted": [("NLP / LLMs", 4), ("Data Visualization", 3), ("Embedded C++", 3)],
        },
        {
            "name": "Chloe Kim",
            "email": "chloe@skillsphere.edu",
            "university": "State Robotics College",
            "major": "Electrical & Computer Engineering",
            "year": "Junior",
            "bio": "Hardware hacker building smart-campus IoT sensor nodes with edge inference. Looking for web dashboard & cloud teammates.",
            "availability_hours": 14,
            "phone": "+1 (650) 555-0191",
            "discord_handle": "@chloekim.iot",
            "github_url": "https://github.com/chloekim-iot",
            "linkedin_url": "https://linkedin.com/in/chloekim-iot",
            "portfolio_url": "",
            "avatar_color": "#e11d48",
            "offered": [("Embedded C++", 5), ("Raspberry Pi / IoT", 5), ("Computer Vision", 4)],
            "wanted": [("React", 4), ("AWS / Cloud", 4), ("Data Visualization", 4)],
        },
    ]

    users = []
    for sd in students_data:
        u = User(
            name=sd["name"],
            email=sd["email"],
            password_hash=pw_hash,
            university=sd["university"],
            major=sd["major"],
            year=sd["year"],
            bio=sd["bio"],
            availability_hours=sd["availability_hours"],
            phone=sd.get("phone", ""),
            discord_handle=sd.get("discord_handle", ""),
            github_url=sd.get("github_url", ""),
            linkedin_url=sd.get("linkedin_url", ""),
            portfolio_url=sd.get("portfolio_url", ""),
            avatar_color=sd["avatar_color"],
            is_demo=True,
        )
        db.session.add(u)
        db.session.flush()
        for sname, prof in sd["offered"]:
            db.session.add(
                UserSkill(user_id=u.id, skill_id=skills_by_name[sname].id, kind="offered", proficiency=prof)
            )
        for sname, prof in sd["wanted"]:
            db.session.add(
                UserSkill(user_id=u.id, skill_id=skills_by_name[sname].id, kind="wanted", proficiency=prof)
            )
        users.append(u)

    maya, liam, priya, noah, elena, marcus, chloe = users

    # Projects
    p1 = Project(
        title="CampusMind AI Study Buddy",
        summary="Collaborative lecture-note summarizer & spaced-repetition planner powered by course RAG.",
        description="We are building an AI study companion that indexes student lecture slides and generates interactive flashcards, practice quizzes, and study group schedules. We already have UI prototypes and the NLP backend — looking for DevOps/Docker and Data Visualization teammates.",
        category="AI & EdTech",
        status="in_progress",
        max_team_size=4,
        weekly_commitment=12,
        deadline="2026-12-22",
        owner_id=maya.id,
    )
    p2 = Project(
        title="EcoGrid Smart Dorm Energy Monitor",
        summary="Real-time IoT power telemetry & anomaly alerts for university residence halls.",
        description="Edge sensor nodes measure dorm common-area energy draw and stream metrics to a live student sustainability leaderboard. Hardware sensors are ready; seeking Frontend (React), Cloud (AWS), and Data Visualization partners!",
        category="IoT & Sustainability",
        status="recruiting",
        max_team_size=4,
        weekly_commitment=10,
        deadline="2027-01-18",
        owner_id=chloe.id,
    )
    p3 = Project(
        title="SafeRoute Campus Night Shuttle App",
        summary="Live mobile companion for late-night campus walking groups & shuttle tracking.",
        description="A privacy-first mobile app connecting students walking home late with verified peers and live campus shuttle ETAs. Seeking backend database engineers and security reviewers.",
        category="Mobile App",
        status="recruiting",
        max_team_size=4,
        weekly_commitment=12,
        deadline="2027-01-30",
        owner_id=noah.id,
    )
    p4 = Project(
        title="OpenLab Research Dataset Explorer",
        summary="Interactive web portal for university labs to publish and visualize open datasets.",
        description="Completed capstone project enabling 14 student research labs to upload CSV/Parquet datasets, auto-generate interactive charts, and share reproducible notebooks.",
        category="Data Platform",
        status="completed",
        max_team_size=3,
        weekly_commitment=10,
        deadline="2026-11-15",
        owner_id=elena.id,
    )
    p5 = Project(
        title="ZeroTrust Student API Gateway",
        summary="Lightweight OAuth2 + rate-limiting proxy template for student hackathon teams.",
        description="A plug-and-play secure API gateway with automated vulnerability scanning and one-command Docker Compose deployment for student project teams.",
        category="Security & DevTools",
        status="recruiting",
        max_team_size=3,
        weekly_commitment=8,
        deadline="2027-01-10",
        owner_id=marcus.id,
    )
    db.session.add_all([p1, p2, p3, p4, p5])
    db.session.flush()

    project_skills_map = [
        (p1, [("React", 4), ("Figma", 4), ("PyTorch", 4), ("FastAPI", 4), ("Docker", 3)]),
        (p2, [("Raspberry Pi / IoT", 4), ("Embedded C++", 4), ("React", 4), ("AWS / Cloud", 4), ("Data Visualization", 3)]),
        (p3, [("Flutter", 4), ("PostgreSQL", 4), ("Node.js", 4), ("App Security", 4)]),
        (p4, [("Pandas / SQL", 4), ("Data Visualization", 4), ("Flask", 4), ("React", 3)]),
        (p5, [("App Security", 5), ("Docker", 4), ("CI/CD", 4), ("Python", 4)]),
    ]
    for proj, reqs in project_skills_map:
        for sname, min_p in reqs:
            db.session.add(
                ProjectSkill(project_id=proj.id, skill_id=skills_by_name[sname].id, min_proficiency=min_p)
            )

    # Team memberships
    memberships = [
        TeamMember(project_id=p1.id, user_id=maya.id, role="Frontend & UX Lead", is_lead=True),
        TeamMember(project_id=p1.id, user_id=liam.id, role="ML & NLP Engineer", is_lead=False),
        TeamMember(project_id=p2.id, user_id=chloe.id, role="IoT & Hardware Lead", is_lead=True),
        TeamMember(project_id=p3.id, user_id=noah.id, role="Mobile Lead", is_lead=True),
        TeamMember(project_id=p3.id, user_id=priya.id, role="Backend Architect", is_lead=False),
        TeamMember(project_id=p4.id, user_id=elena.id, role="Data Lead", is_lead=True),
        TeamMember(project_id=p4.id, user_id=maya.id, role="UI Designer & Frontend", is_lead=False),
        TeamMember(project_id=p4.id, user_id=marcus.id, role="Security & DevOps", is_lead=False),
        TeamMember(project_id=p5.id, user_id=marcus.id, role="Security Lead", is_lead=True),
    ]
    db.session.add_all(memberships)

    # Join request example
    db.session.add(
        JoinRequest(
            project_id=p1.id,
            user_id=marcus.id,
            kind="request",
            proposed_role="DevOps & Docker Lead",
            message="I can containerize Liam's FastAPI + PyTorch service with Docker Compose and add GitHub Actions CI!",
            status="pending",
        )
    )
    db.session.add(
        JoinRequest(
            project_id=p2.id,
            user_id=maya.id,
            kind="invite",
            proposed_role="Frontend Dashboard Lead",
            message="Hey Maya! Your React & Figma skills would complete our EcoGrid dorm dashboard.",
            status="pending",
        )
    )

    # Milestones
    db.session.add_all([
        Milestone(project_id=p1.id, title="Interactive Figma Wireframes", target_date="2026-12-01", completed=True),
        Milestone(project_id=p1.id, title="RAG Chunking & Quiz API v1", target_date="2026-12-10", completed=True),
        Milestone(project_id=p1.id, title="Beta Launch with 3 Study Groups", target_date="2026-12-20", completed=False),
        Milestone(project_id=p2.id, title="Sensor Node MQTT Telemetry", target_date="2026-12-18", completed=True),
        Milestone(project_id=p2.id, title="Live Dorm Leaderboard UI", target_date="2027-01-08", completed=False),
        Milestone(project_id=p4.id, title="Parquet Ingestion Pipeline", target_date="2026-10-25", completed=True),
        Milestone(project_id=p4.id, title="Campus Research Demo Day", target_date="2026-11-15", completed=True),
    ])

    # Tasks
    db.session.add_all([
        Task(project_id=p1.id, title="Design flashcard study workspace in Figma", description="Create responsive deck & quiz review frames.", status="done", priority="high", skill_tag="Figma", due_date="2026-12-02", assignee_id=maya.id, created_by=maya.id),
        Task(project_id=p1.id, title="Implement PDF slide chunking & embeddings", description="Use PyTorch sentence embeddings for course slides.", status="done", priority="high", skill_tag="PyTorch", due_date="2026-12-05", assignee_id=liam.id, created_by=liam.id),
        Task(project_id=p1.id, title="Build React spaced-repetition quiz player", description="Keyboard shortcuts, streak counter, and citation links.", status="in_review", priority="high", skill_tag="React", due_date="2026-12-11", assignee_id=maya.id, created_by=maya.id),
        Task(project_id=p1.id, title="Expose FastAPI streaming quiz endpoint", description="SSE streaming responses with source slide citations.", status="in_progress", priority="urgent", skill_tag="FastAPI", due_date="2026-12-12", assignee_id=liam.id, created_by=liam.id),
        Task(project_id=p1.id, title="Containerize backend + vector index with Docker", description="Create multi-stage Dockerfile for easy team onboarding.", status="todo", priority="medium", skill_tag="Docker", due_date="2026-12-16", assignee_id=None, created_by=maya.id),

        Task(project_id=p2.id, title="Calibrate current clamp sensors on dorm feed", description="Verify watt-hour accuracy against lab multimeter.", status="done", priority="high", skill_tag="Raspberry Pi / IoT", due_date="2026-12-06", assignee_id=chloe.id, created_by=chloe.id),
        Task(project_id=p2.id, title="Build React live energy gauge dashboard", description="Need frontend partner to visualize per-floor watts.", status="todo", priority="high", skill_tag="React", due_date="2026-12-20", assignee_id=None, created_by=chloe.id),

        Task(project_id=p3.id, title="Design Flutter live map & SOS button", description="Low-friction night mode UI for walking groups.", status="in_progress", priority="high", skill_tag="Flutter", due_date="2026-12-19", assignee_id=noah.id, created_by=noah.id),
        Task(project_id=p3.id, title="Set up PostgreSQL PostGIS geofence schema", description="Store verified campus shuttle stops & safe zones.", status="todo", priority="high", skill_tag="PostgreSQL", due_date="2026-12-22", assignee_id=priya.id, created_by=priya.id),

        Task(project_id=p4.id, title="Create dataset upload & schema profiler", status="done", priority="high", skill_tag="Pandas / SQL", assignee_id=elena.id, created_by=elena.id),
        Task(project_id=p4.id, title="Build interactive chart builder UI", status="done", priority="high", skill_tag="React", assignee_id=maya.id, created_by=elena.id),
        Task(project_id=p4.id, title="Add role-based lab access controls & Docker CI", status="done", priority="medium", skill_tag="App Security", assignee_id=marcus.id, created_by=marcus.id),
    ])

    # Chat messages
    db.session.add_all([
        Message(sender_id=maya.id, project_id=p1.id, content="Welcome to CampusMind! I pushed the updated quiz player components — let me know how the API payload shape looks."),
        Message(sender_id=liam.id, project_id=p1.id, content="Awesome work on the Figma flow Maya! Also happy to walk you through our PyTorch embedding script this week as part of our skill swap."),
        Message(sender_id=maya.id, project_id=p1.id, content="Yes please! And I'll show you how we structure reusable React hooks for the streaming UI."),
        Message(sender_id=liam.id, recipient_id=maya.id, content="Hey Maya, saw Marcus applied to help with Docker — his CI/CD background would solve our deployment gap cleanly."),
        Message(sender_id=maya.id, recipient_id=liam.id, content="Agreed! Let's review his request in the Team tab."),
        Message(sender_id=chloe.id, recipient_id=maya.id, content="Hi Maya! Sent you an invite to EcoGrid — would love your React + Figma eye on our sustainability dashboard."),
    ])

    # Peer Reviews (from completed project p4 and active collaborations)
    db.session.add_all([
        PeerReview(
            project_id=p4.id,
            reviewer_id=elena.id,
            reviewee_id=maya.id,
            rating=5,
            technical_score=5,
            communication_score=5,
            reliability_score=5,
            endorsed_skills="React, Figma, CSS / Tailwind",
            comment="Maya translated complex data tables into an intuitive visual explorer in record time and mentored me on React component design.",
        ),
        PeerReview(
            project_id=p4.id,
            reviewer_id=marcus.id,
            reviewee_id=maya.id,
            rating=5,
            technical_score=5,
            communication_score=5,
            reliability_score=4,
            endorsed_skills="React, TypeScript",
            comment="Super responsive collaborator, clean TypeScript PRs, and great product sense.",
        ),
        PeerReview(
            project_id=p4.id,
            reviewer_id=maya.id,
            reviewee_id=elena.id,
            rating=5,
            technical_score=5,
            communication_score=5,
            reliability_score=5,
            endorsed_skills="Pandas / SQL, Data Visualization",
            comment="Elena's data pipelines were rock solid and her chart specs made frontend integration effortless.",
        ),
        PeerReview(
            project_id=p4.id,
            reviewer_id=maya.id,
            reviewee_id=marcus.id,
            rating=5,
            technical_score=5,
            communication_score=4,
            reliability_score=5,
            endorsed_skills="App Security, Docker, CI/CD",
            comment="Marcus caught two auth edge cases before Demo Day and got our Docker deployment running smoothly.",
        ),
        PeerReview(
            project_id=p1.id,
            reviewer_id=maya.id,
            reviewee_id=liam.id,
            rating=5,
            technical_score=5,
            communication_score=5,
            reliability_score=5,
            endorsed_skills="PyTorch, NLP / LLMs, FastAPI",
            comment="Liam patiently taught me how RAG embeddings work while shipping our FastAPI quiz service ahead of schedule.",
        ),
    ])

    # Activity logs
    db.session.add_all([
        ActivityLog(project_id=p1.id, actor_id=maya.id, action="Created project 'CampusMind AI Study Buddy'"),
        ActivityLog(project_id=p1.id, actor_id=liam.id, action="Joined team as ML & NLP Engineer"),
        ActivityLog(project_id=p1.id, actor_id=liam.id, action="Moved 'Implement PDF slide chunking & embeddings' to done"),
        ActivityLog(project_id=p1.id, actor_id=marcus.id, action="Marcus Vance requested to join as DevOps & Docker Lead"),
        ActivityLog(project_id=p2.id, actor_id=chloe.id, action="Invited Maya Patel to join as Frontend Dashboard Lead"),
    ])

    db.session.commit()
