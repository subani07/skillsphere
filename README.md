# SkillSphere — Student Collaboration & Project Marketplace

SkillSphere is a full-stack student collaboration and project marketplace platform where students find complementary teammates, form balanced project teams, exchange technical skills, track tasks and milestones, chat in real time, and submit structured peer reviews.

## Key Features
- **Student Profiles & Skill Exchange**: Students list both **Skills Offered** (with proficiency levels 1–5) and **Skills Wanted** (for mutual learning/teaching), availability hours/week, university/major, and verified endorsements.
- **Complementary Skill Matching Engine (`app/matching.py`)**:
  - **Gap Coverage (40%)**: Prioritizes teammates who cover skills you want to learn or skills your team lacks.
  - **Mutual Skill Exchange Reciprocity (25%)**: Uses harmonic synergy to reward two-way skill swaps (e.g., React ↔ PyTorch).
  - **Cross-Domain Synergy (15%)**: Rewards complementary engineering disciplines (`Frontend` + `Backend` + `AI/ML` + `UI/UX` + `DevOps`) and penalizes redundant clones.
  - **Availability & Peer Reputation (20%)**: Combines weekly schedule fit and Bayesian-smoothed peer ratings.
  - **Optimal Team Builder**: Ranks candidate teammates for any project by projected marginal skill coverage gain.
- **Project Marketplace & Team Formation**: Create projects with required skill proficiency targets, browse/filter open projects, send/accept join requests and invitations, and monitor team skill coverage.
- **Task Assignment & Progress Tracking**: Interactive 4-column Kanban board (`To Do`, `In Progress`, `In Review`, `Done`), priority-weighted automatic progress calculation, milestone checklist, and activity log.
- **Chat System**: Project team channels and 1-on-1 direct messages.
- **Peer Reviews**: Multi-dimension ratings (Technical, Communication, Reliability), skill endorsements, and written feedback that update student profiles and future match rankings.

## Running Locally
```bash
pip install -r requirements.txt
python run.py
```
Open `http://127.0.0.1:5050` in your browser. Seeded demo accounts (password `demo1234`, or use the 1-click persona switcher in the header) are ready immediately.

## Running Tests
```bash
python -m unittest discover -s tests -v
```

## Deploying to Render
This repository includes a production-hardened [render.yaml](render.yaml) Blueprint and [Procfile](Procfile):
1. Sign in to [Render](https://dashboard.render.com) and click **New → Blueprint** (or **New → Web Service**).
2. Connect your GitHub repository (`subani07/skillsphere`) and select branch `main`.
3. Render automatically provisions the `skillsphere` web service (`gunicorn` with `gthread` for real-time SSE & WebRTC signaling), a managed PostgreSQL database (`skillsphere-db`), and an auto-generated `SKILLSPHERE_SECRET`.
4. Optional environment variables:
   - `DISABLE_DEMO_LOGIN=1` to disable 1-click demo persona switching in production.
   - `SKILLSPHERE_DATA_DIR=/var/data` if attaching a Render Persistent Disk for uploaded avatars/chat media.
