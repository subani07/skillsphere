import io
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app import create_app
from app.matching import (
    recommend_candidates_for_project,
    recommend_teammates_for_student,
    score_teammate_pair,
)
from app.models import Skill, User, UserSkill, db


class SkillSphereTestCase(unittest.TestCase):
    def setUp(self):
        self.db_fd, self.db_path = tempfile.mkstemp(suffix=".db")
        self.app = create_app(
            {
                "TESTING": True,
                "SQLALCHEMY_DATABASE_URI": f"sqlite:///{self.db_path}",
                "SKIP_SEED": False,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        os.close(self.db_fd)
        if os.path.exists(self.db_path):
            os.remove(self.db_path)

    def login_demo(self, email="maya@skillsphere.edu"):
        res = self.client.post("/api/auth/demo-login", json={"email": email})
        self.assertEqual(res.status_code, 200)
        return res.get_json()["user"]

    def test_health_and_seeded_data(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        students = self.client.get("/api/students").get_json()["students"]
        projects = self.client.get("/api/projects").get_json()["projects"]
        self.assertGreaterEqual(len(students), 7)
        self.assertGreaterEqual(len(projects), 5)

    def test_complementary_matching_beats_clone(self):
        with self.app.app_context():
            # Maya offers React/Figma and wants PyTorch/FastAPI/Docker
            maya = User.query.filter_by(email="maya@skillsphere.edu").first()
            # Liam offers Python/PyTorch/FastAPI and wants React/Figma/Docker
            liam = User.query.filter_by(email="liam@skillsphere.edu").first()

            # Create a "clone" student who has the exact same skills as Maya
            clone = User(
                name="Clone Student",
                email="clone@skillsphere.edu",
                password_hash="x",
                availability_hours=14,
            )
            db.session.add(clone)
            db.session.flush()
            for us in maya.offered_skills:
                db.session.add(
                    UserSkill(
                        user_id=clone.id,
                        skill_id=us.skill_id,
                        kind="offered",
                        proficiency=us.proficiency,
                    )
                )
            for us in maya.wanted_skills:
                db.session.add(
                    UserSkill(
                        user_id=clone.id,
                        skill_id=us.skill_id,
                        kind="wanted",
                        proficiency=us.proficiency,
                    )
                )
            db.session.commit()

            liam_match = score_teammate_pair(maya, liam)
            clone_match = score_teammate_pair(maya, clone)

            self.assertGreater(
                liam_match["score"],
                clone_match["score"] + 25,
                "Complementary two-way exchange partner must far outscore identical skill clone",
            )
            self.assertTrue(len(liam_match["skills_they_offer_you_want"]) >= 2)
            self.assertTrue(len(liam_match["skills_you_offer_they_want"]) >= 2)

            ranked = recommend_teammates_for_student(maya, User.query.all())
            ranked_emails = [m["user"]["email"] for m in ranked]
            self.assertLess(
                ranked_emails.index("liam@skillsphere.edu"),
                ranked_emails.index("clone@skillsphere.edu"),
            )

    def test_register_profile_update_and_matching_endpoints(self):
        reg = self.client.post(
            "/api/auth/register",
            json={
                "name": "Alex Morgan",
                "email": "alex@skillsphere.edu",
                "password": "password123",
                "major": "Computer Science",
                "offered_skills": [{"name": "Docker", "proficiency": 5}],
                "wanted_skills": [{"name": "React", "proficiency": 4}],
            },
        )
        self.assertEqual(reg.status_code, 201)
        user = reg.get_json()["user"]
        self.assertEqual(user["offered_skills"][0]["name"], "Docker")

        upd = self.client.put(
            "/api/profile",
            json={
                "bio": "Cloud & DevOps enthusiast",
                "availability_hours": 18,
                "offered_skills": [
                    {"name": "Docker", "proficiency": 5},
                    {"name": "AWS / Cloud", "proficiency": 4},
                ],
                "wanted_skills": [{"name": "React", "proficiency": 4}],
            },
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(len(upd.get_json()["user"]["offered_skills"]), 2)

        tm = self.client.get("/api/matching/teammates").get_json()["matches"]
        self.assertTrue(len(tm) > 0)
        pm = self.client.get("/api/matching/projects").get_json()["matches"]
        self.assertTrue(len(pm) > 0)

    def test_project_team_formation_tasks_and_progress(self):
        maya = self.login_demo("maya@skillsphere.edu")

        # Create project requiring React + Docker
        create_res = self.client.post(
            "/api/projects",
            json={
                "title": "Test SkillSphere Build",
                "description": "Testing end-to-end team formation and Kanban progress.",
                "category": "Web App",
                "max_team_size": 3,
                "required_skills": [
                    {"name": "React", "min_proficiency": 4},
                    {"name": "Docker", "min_proficiency": 4},
                ],
                "milestones": [{"title": "Alpha Release"}],
            },
        )
        self.assertEqual(create_res.status_code, 201)
        proj = create_res.get_json()["project"]
        pid = proj["id"]
        # Maya covers React, not Docker -> 50% coverage
        self.assertEqual(proj["skill_coverage"]["coverage_pct"], 50)

        # Optimal candidate recommendation should rank Docker experts (Priya/Marcus) highly
        cands = self.client.get(f"/api/matching/projects/{pid}/candidates").get_json()["candidates"]
        top_cand_skills = {s["name"] for s in cands[0]["newly_covered_skills"]}
        self.assertIn("Docker", top_cand_skills)
        self.assertEqual(cands[0]["projected_coverage_pct"], 100)

        # Marcus requests to join
        marcus = self.login_demo("marcus@skillsphere.edu")
        jr_res = self.client.post(
            f"/api/projects/{pid}/join-requests",
            json={"kind": "request", "proposed_role": "DevOps Lead", "message": "I bring Docker!"},
        )
        self.assertEqual(jr_res.status_code, 201)
        req_id = jr_res.get_json()["join_request"]["id"]

        # Maya accepts Marcus
        self.login_demo("maya@skillsphere.edu")
        acc_res = self.client.post(f"/api/join-requests/{req_id}/respond", json={"decision": "accept"})
        self.assertEqual(acc_res.status_code, 200)
        updated_proj = acc_res.get_json()["project"]
        self.assertEqual(updated_proj["current_team_size"], 2)
        self.assertEqual(updated_proj["skill_coverage"]["coverage_pct"], 100)

        # Create two tasks and complete one -> progress updates cleanly
        t1 = self.client.post(
            f"/api/projects/{pid}/tasks",
            json={"title": "Build UI", "priority": "medium", "assignee_id": maya["id"]},
        ).get_json()["task"]
        t2 = self.client.post(
            f"/api/projects/{pid}/tasks",
            json={"title": "Add Dockerfile", "priority": "medium", "assignee_id": marcus["id"]},
        ).get_json()["task"]

        patch_res = self.client.patch(f"/api/tasks/{t1['id']}", json={"status": "done"})
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.get_json()["project_progress"], 50)

        patch_res2 = self.client.patch(f"/api/tasks/{t2['id']}", json={"status": "done"})
        self.assertEqual(patch_res2.get_json()["project_progress"], 100)

    def test_chat_and_peer_reviews(self):
        maya = self.login_demo("maya@skillsphere.edu")
        # Send message in CampusMind (project 1)
        msg_res = self.client.post(
            "/api/chat/project/1", json={"content": "Sprint check-in looking great!"}
        )
        self.assertEqual(msg_res.status_code, 201)
        history = self.client.get("/api/chat/project/1").get_json()["messages"]
        self.assertTrue(any("Sprint check-in" in m["content"] for m in history))

        # Send DM to Priya (id 3)
        priya = [s for s in self.client.get("/api/students").get_json()["students"] if s["email"] == "priya@skillsphere.edu"][0]
        dm_res = self.client.post(
            f"/api/chat/dm/{priya['id']}", json={"content": "Want to swap React for Postgres tips?"}
        )
        self.assertEqual(dm_res.status_code, 201)
        dm_hist = self.client.get(f"/api/chat/dm/{priya['id']}").get_json()["messages"]
        self.assertEqual(len(dm_hist), 1)

        # Submit peer review on project 3 (Noah & Priya are members)
        self.login_demo("noah@skillsphere.edu")
        rev_res = self.client.post(
            "/api/projects/3/reviews",
            json={
                "reviewee_id": priya["id"],
                "technical_score": 5,
                "communication_score": 5,
                "reliability_score": 5,
                "endorsed_skills": ["PostgreSQL", "Node.js"],
                "comment": "Priya built our PostGIS schema cleanly and fast.",
            },
        )
        self.assertEqual(rev_res.status_code, 201)

        # Duplicate review is rejected
        dup_res = self.client.post(
            "/api/projects/3/reviews",
            json={"reviewee_id": priya["id"], "rating": 5, "comment": "Duplicate"},
        )
        self.assertEqual(dup_res.status_code, 409)

        # Verify endorsement persisted on Priya's profile
        priya_reviews = self.client.get(f"/api/students/{priya['id']}/reviews").get_json()
        self.assertEqual(priya_reviews["average_rating"], 5.0)
        self.assertEqual(priya_reviews["endorsements"]["PostgreSQL"], 1)

    def test_new_user_appears_in_demo_matches_and_dm_across_switch(self):
        # Register a brand-new student account
        reg = self.client.post(
            "/api/auth/register",
            json={
                "name": "Subani",
                "email": "subani@skillsphere.edu",
                "password": "password123",
                "offered_skills": [{"name": "Go", "proficiency": 4}],
                "wanted_skills": [{"name": "React", "proficiency": 4}],
            },
        )
        self.assertEqual(reg.status_code, 201)
        subani = reg.get_json()["user"]

        # Send a DM from Subani to Priya (demo account)
        priya = [
            s
            for s in self.client.get("/api/students").get_json()["students"]
            if s["email"] == "priya@skillsphere.edu"
        ][0]
        send_res = self.client.post(
            f"/api/chat/dm/{priya['id']}",
            json={"content": "Hi Priya, would love to collaborate!"},
        )
        self.assertEqual(send_res.status_code, 201)

        # Switch to demo account Priya and verify:
        # 1) Subani appears in Priya's teammate match list
        # 2) Priya sees Subani's DM in /api/chat/threads and /api/chat/dm/<subani_id>
        # 3) Fetching DM with self returns 400
        self.login_demo("priya@skillsphere.edu")
        matches = self.client.get("/api/matching/teammates").get_json()["matches"]
        matched_ids = [m["user"]["id"] for m in matches]
        self.assertIn(subani["id"], matched_ids)

        threads = self.client.get("/api/chat/threads").get_json()
        dm_peer_ids = [t["id"] for t in threads["dm_threads"]]
        self.assertIn(subani["id"], dm_peer_ids)

        dm_msgs = self.client.get(f"/api/chat/dm/{subani['id']}").get_json()["messages"]
        self.assertEqual(len(dm_msgs), 1)
        self.assertEqual(dm_msgs[0]["content"], "Hi Priya, would love to collaborate!")

        self_dm = self.client.get(f"/api/chat/dm/{priya['id']}")
        self.assertEqual(self_dm.status_code, 400)

    def test_my_projects_page_and_accept_invite(self):
        # /my-projects and /profile routes serve the app shell
        self.assertEqual(self.client.get("/my-projects").status_code, 200)
        self.assertEqual(self.client.get("/profile").status_code, 200)

        # Maya has a pending invite to project 2 (EcoGrid) in seed data
        self.login_demo("maya@skillsphere.edu")
        reqs = self.client.get("/api/join-requests/mine").get_json()["my_requests"]
        pending_invite = [r for r in reqs if r["kind"] == "invite" and r["status"] == "pending"][0]

        acc = self.client.post(
            f"/api/join-requests/{pending_invite['id']}/respond",
            json={"decision": "accept"},
        )
        self.assertEqual(acc.status_code, 200)
        mine_ids = [
            p["id"] for p in self.client.get("/api/projects?mine=true").get_json()["projects"]
        ]
        self.assertIn(pending_invite["project_id"], mine_ids)

    def test_per_tab_session_tokens_and_unread_counts(self):
        # Simulate two tabs in the same browser sharing cookies:
        # Tab 1 logs in as Chloe; Tab 2 logs in as Elena (overwriting the shared cookie)
        tab1_login = self.client.post(
            "/api/auth/demo-login", json={"email": "chloe@skillsphere.edu"}
        ).get_json()
        chloe = tab1_login["user"]
        tab1_token = tab1_login["token"]

        tab2_login = self.client.post(
            "/api/auth/demo-login", json={"email": "elena@skillsphere.edu"}
        ).get_json()
        elena = tab2_login["user"]
        tab2_token = tab2_login["token"]

        # Tab 1 still identifies as Chloe via X-Session-Token despite Tab 2 overwriting cookie
        me_tab1 = self.client.get(
            "/api/auth/me", headers={"X-Session-Token": tab1_token}
        ).get_json()
        self.assertEqual(me_tab1["user"]["id"], chloe["id"])

        # Tab 2 (Elena) sends a DM to Chloe
        send_res = self.client.post(
            f"/api/chat/dm/{chloe['id']}",
            json={"content": "Hey Chloe, want to team up on IoT charts?"},
            headers={"X-Session-Token": tab2_token},
        )
        self.assertEqual(send_res.status_code, 201)

        # Tab 1 (Chloe) sees Elena's DM thread with unread_count == 1
        threads = self.client.get(
            "/api/chat/threads", headers={"X-Session-Token": tab1_token}
        ).get_json()
        elena_thread = [t for t in threads["dm_threads"] if t["id"] == elena["id"]][0]
        self.assertEqual(elena_thread["unread_count"], 1)
        self.assertEqual(elena_thread["last_message"]["content"], "Hey Chloe, want to team up on IoT charts?")

        # Tab 1 (Chloe) opens DM with Elena -> sees message and clears unread_count
        dm = self.client.get(
            f"/api/chat/dm/{elena['id']}", headers={"X-Session-Token": tab1_token}
        ).get_json()
        self.assertEqual(len(dm["messages"]), 1)
        self.assertEqual(dm["messages"][0]["sender_id"], elena["id"])

        threads_after = self.client.get(
            "/api/chat/threads", headers={"X-Session-Token": tab1_token}
        ).get_json()
        elena_thread_after = [t for t in threads_after["dm_threads"] if t["id"] == elena["id"]][0]
        self.assertEqual(elena_thread_after["unread_count"], 0)

        # Tab 1 (Chloe) replies -> Tab 2 (Elena) sees reply immediately
        reply_res = self.client.post(
            f"/api/chat/dm/{elena['id']}",
            json={"content": "Yes! Let's connect our sensor stream."},
            headers={"X-Session-Token": tab1_token},
        )
        self.assertEqual(reply_res.status_code, 201)

        elena_threads = self.client.get(
            "/api/chat/threads", headers={"X-Session-Token": tab2_token}
        ).get_json()
        chloe_thread = [t for t in elena_threads["dm_threads"] if t["id"] == chloe["id"]][0]
        self.assertEqual(chloe_thread["unread_count"], 1)
        self.assertEqual(chloe_thread["last_message"]["content"], "Yes! Let's connect our sensor stream.")

    def test_contact_details_in_registration_and_profile(self):
        reg = self.client.post(
            "/api/auth/register",
            json={
                "name": "Jordan Lee",
                "email": "jordan@skillsphere.edu",
                "password": "password123",
                "phone": "+1 555-0101",
                "discord_handle": "@jordan.dev",
                "github_url": "https://github.com/jordanlee",
                "linkedin_url": "https://linkedin.com/in/jordanlee",
                "portfolio_url": "https://jordanlee.dev",
                "offered_skills": [{"name": "Python", "proficiency": 4}],
                "wanted_skills": [{"name": "React", "proficiency": 3}],
            },
        )
        self.assertEqual(reg.status_code, 201)
        user = reg.get_json()["user"]
        self.assertEqual(user["phone"], "+1 555-0101")
        self.assertEqual(user["discord_handle"], "@jordan.dev")
        self.assertEqual(user["github_url"], "https://github.com/jordanlee")
        self.assertEqual(user["linkedin_url"], "https://linkedin.com/in/jordanlee")
        self.assertEqual(user["portfolio_url"], "https://jordanlee.dev")

        # Other users/profile modal endpoint returns contact details
        stu = self.client.get(f"/api/students/{user['id']}").get_json()["student"]
        self.assertEqual(stu["email"], "jordan@skillsphere.edu")
        self.assertEqual(stu["phone"], "+1 555-0101")
        self.assertEqual(stu["linkedin_url"], "https://linkedin.com/in/jordanlee")

        # Profile update persists updated contact details
        upd = self.client.put(
            "/api/profile",
            json={"phone": "+1 555-9999", "discord_handle": "@jordan_updated"},
        )
        self.assertEqual(upd.status_code, 200)
        updated_user = upd.get_json()["user"]
        self.assertEqual(updated_user["phone"], "+1 555-9999")
        self.assertEqual(updated_user["discord_handle"], "@jordan_updated")

    def test_chat_stream_and_deferred_mark_read(self):
        chloe_login = self.client.post(
            "/api/auth/demo-login", json={"email": "chloe@skillsphere.edu"}
        ).get_json()
        chloe = chloe_login["user"]
        chloe_token = chloe_login["token"]

        elena_login = self.client.post(
            "/api/auth/demo-login", json={"email": "elena@skillsphere.edu"}
        ).get_json()
        elena = elena_login["user"]
        elena_token = elena_login["token"]

        # SSE stream authenticates via query token
        stream_res = self.client.get(f"/api/chat/stream?once=1&token={chloe_token}")
        self.assertEqual(stream_res.status_code, 200)
        self.assertIn("text/event-stream", stream_res.content_type)
        self.assertIn('"event": "connected"', stream_res.get_data(as_text=True))

        # Elena sends DM to Chloe
        self.client.post(
            f"/api/chat/dm/{chloe['id']}",
            json={"content": "Ping for notification test"},
            headers={"X-Session-Token": elena_token},
        )

        # Background poll with mark_read=0 fetches messages without clearing unread_count
        bg = self.client.get(
            f"/api/chat/dm/{elena['id']}?mark_read=0",
            headers={"X-Session-Token": chloe_token},
        ).get_json()
        self.assertEqual(len(bg["messages"]), 1)

        threads = self.client.get(
            "/api/chat/threads", headers={"X-Session-Token": chloe_token}
        ).get_json()
        elena_t = [t for t in threads["dm_threads"] if t["id"] == elena["id"]][0]
        self.assertEqual(elena_t["unread_count"], 1)

        # Explicit /api/chat/read marks it read
        read_res = self.client.post(
            "/api/chat/read",
            json={"type": "dm", "id": elena["id"]},
            headers={"X-Session-Token": chloe_token},
        )
        self.assertEqual(read_res.status_code, 200)

        threads2 = self.client.get(
            "/api/chat/threads", headers={"X-Session-Token": chloe_token}
        ).get_json()
        elena_t2 = [t for t in threads2["dm_threads"] if t["id"] == elena["id"]][0]
        self.assertEqual(elena_t2["unread_count"], 0)

    def test_join_request_includes_sender_and_lead_details(self):
        # Maya (lead of project 1) checks incoming requests; Elena requests to join project 1
        elena = self.login_demo("elena@skillsphere.edu")
        req_res = self.client.post(
            "/api/projects/1/join-requests",
            json={
                "kind": "request",
                "proposed_role": "Data Engineer",
                "message": "Happy to help with analytics!",
            },
        )
        self.assertEqual(req_res.status_code, 201)

        maya = self.login_demo("maya@skillsphere.edu")
        mine = self.client.get("/api/join-requests/mine").get_json()
        elena_req = [
            r for r in mine["incoming_requests"] if r["user_id"] == elena["id"]
        ][0]
        self.assertEqual(elena_req["user_name"], "Elena Brooks")
        self.assertEqual(elena_req["user_university"], "Bayview University")
        self.assertEqual(elena_req["user_initials"], "EB")
        self.assertTrue(len(elena_req["user_skills"]) > 0)

        # Maya's pending invite from Chloe (project 2) includes project lead info
        invite = [
            r for r in mine["my_requests"] if r["kind"] == "invite" and r["status"] == "pending"
        ][0]
        self.assertEqual(invite["project_lead_name"], "Chloe Kim")
        self.assertEqual(invite["project_lead_initials"], "CK")
        self.assertIsNotNone(invite["project_lead_id"])

    def test_demo_login_rejects_registered_non_demo_accounts(self):
        reg = self.client.post(
            "/api/auth/register",
            json={
                "name": "Real User",
                "email": "realuser@example.com",
                "password": "secret-password",
            },
        )
        self.assertEqual(reg.status_code, 201)
        real_user = reg.get_json()["user"]
        self.assertFalse(real_user["is_demo"])

        # Switch to a demo user first
        self.login_demo("maya@skillsphere.edu")

        # Attempting passwordless demo-login into the registered account must fail with 403
        by_id = self.client.post("/api/auth/demo-login", json={"user_id": real_user["id"]})
        self.assertEqual(by_id.status_code, 403)
        by_email = self.client.post("/api/auth/demo-login", json={"email": "realuser@example.com"})
        self.assertEqual(by_email.status_code, 403)

        # Wrong password login must fail with 401
        bad_pw = self.client.post(
            "/api/auth/login",
            json={"email": "realuser@example.com", "password": "wrong"},
        )
        self.assertEqual(bad_pw.status_code, 401)

        # Correct password login succeeds
        good_pw = self.client.post(
            "/api/auth/login",
            json={"email": "realuser@example.com", "password": "secret-password"},
        )
        self.assertEqual(good_pw.status_code, 200)
        self.assertEqual(good_pw.get_json()["user"]["id"], real_user["id"])

    def test_skill_swap_scheduler_and_notifications(self):
        maya = self.login_demo("maya@skillsphere.edu")
        liam = self.login_demo("liam@skillsphere.edu")

        # Maya proposes a Skill Swap with Liam
        self.login_demo("maya@skillsphere.edu")
        create_res = self.client.post(
            "/api/swaps",
            json={
                "recipient_id": liam["id"],
                "teach_skill": "React",
                "learn_skill": "PyTorch",
                "scheduled_at": "2026-12-12 15:00",
                "duration_minutes": 45,
                "meeting_link": "https://meet.google.com/abc-defg-hij",
                "notes": "Focus on hooks and tensor basics",
            },
        )
        self.assertEqual(create_res.status_code, 201)
        swap = create_res.get_json()["swap"]
        self.assertEqual(swap["status"], "proposed")

        # Liam sees incoming swap & unified notification
        self.login_demo("liam@skillsphere.edu")
        swaps_res = self.client.get("/api/swaps").get_json()
        self.assertEqual(swaps_res["counts"]["pending_incoming"], 1)

        notifs = self.client.get("/api/notifications").get_json()
        self.assertGreaterEqual(notifs["unread_count"], 1)
        self.assertTrue(any(n["kind"] == "swap" for n in notifs["notifications"]))

        # Liam accepts, then completes the swap
        acc = self.client.post(f"/api/swaps/{swap['id']}/respond", json={"decision": "accept"})
        self.assertEqual(acc.status_code, 200)
        self.assertEqual(acc.get_json()["swap"]["status"], "accepted")

        comp = self.client.post(f"/api/swaps/{swap['id']}/respond", json={"decision": "complete"})
        self.assertEqual(comp.status_code, 200)
        self.assertEqual(comp.get_json()["swap"]["status"], "completed")

        # Completed swap counter updated on both Maya and Liam profiles
        liam_profile = self.client.get(f"/api/students/{liam['id']}").get_json()["student"]
        maya_profile = self.client.get(f"/api/students/{maya['id']}").get_json()["student"]
        self.assertEqual(liam_profile["completed_swaps"], 1)
        self.assertEqual(maya_profile["completed_swaps"], 1)

        # Mark all notifications read
        read_all = self.client.post("/api/notifications/read", json={"all": True})
        self.assertEqual(read_all.status_code, 200)
        self.assertEqual(read_all.get_json()["unread_count"], 0)

    def test_password_change_avatar_upload_and_typing(self):
        reg = self.client.post(
            "/api/auth/register",
            json={
                "name": "Samir Patel",
                "email": "samir@example.com",
                "password": "oldpass123",
            },
        )
        self.assertEqual(reg.status_code, 201)
        samir_token = reg.get_json()["token"]
        headers = {"X-Session-Token": samir_token}

        # Wrong current password rejected
        bad_cp = self.client.post(
            "/api/auth/change-password",
            json={"current_password": "wrong", "new_password": "newpass123"},
            headers=headers,
        )
        self.assertEqual(bad_cp.status_code, 401)

        # Valid password change succeeds and works for login
        ok_cp = self.client.post(
            "/api/auth/change-password",
            json={"current_password": "oldpass123", "new_password": "newpass123"},
            headers=headers,
        )
        self.assertEqual(ok_cp.status_code, 200)

        relogin = self.client.post(
            "/api/auth/login",
            json={"email": "samir@example.com", "password": "newpass123"},
        )
        self.assertEqual(relogin.status_code, 200)

        # Invalid image bytes rejected
        bad_avatar = self.client.post(
            "/api/profile/avatar",
            data={"file": (io.BytesIO(b"not-a-png"), "fake.png")},
            content_type="multipart/form-data",
            headers=headers,
        )
        self.assertEqual(bad_avatar.status_code, 400)

        # Valid PNG header accepted, then deleted cleanly
        png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
        ok_avatar = self.client.post(
            "/api/profile/avatar",
            data={"file": (io.BytesIO(png_bytes), "avatar.png")},
            content_type="multipart/form-data",
            headers=headers,
        )
        self.assertEqual(ok_avatar.status_code, 200)
        avatar_url = ok_avatar.get_json()["user"]["avatar_url"]
        self.assertTrue(avatar_url.startswith("/static/uploads/avatars/"))

        del_avatar = self.client.delete("/api/profile/avatar", headers=headers)
        self.assertEqual(del_avatar.status_code, 200)
        self.assertEqual(del_avatar.get_json()["user"]["avatar_url"], "")

        # Typing indicator works for DM peer
        maya = self.client.get("/api/students").get_json()["students"][0]
        typ_res = self.client.post(
            "/api/chat/typing",
            json={"type": "dm", "id": maya["id"], "is_typing": True},
            headers=headers,
        )
        self.assertEqual(typ_res.status_code, 200)

    def test_chat_media_documents_and_audio_attachments(self):
        maya = self.login_demo("maya@skillsphere.edu")
        liam = self.login_demo("liam@skillsphere.edu")
        created_urls = []

        try:
            # 1) Image DM without text caption
            img_res = self.client.post(
                f"/api/chat/dm/{maya['id']}",
                data={"content": "", "file": (io.BytesIO(b"\x89PNG\r\n\x1a\nIHDR"), "diagram.png")},
                content_type="multipart/form-data",
            )
            self.assertEqual(img_res.status_code, 201)
            img_msg = img_res.get_json()["message"]
            self.assertEqual(img_msg["attachment_type"], "image")
            self.assertEqual(img_msg["attachment_name"], "diagram.png")
            created_urls.append(img_msg["attachment_url"])

            # 2) PDF document in project 1 channel (Liam & Maya are members)
            doc_res = self.client.post(
                "/api/chat/project/1",
                data={"content": "Architecture notes", "file": (io.BytesIO(b"%PDF-1.4 test"), "spec.pdf")},
                content_type="multipart/form-data",
            )
            self.assertEqual(doc_res.status_code, 201)
            doc_msg = doc_res.get_json()["message"]
            self.assertEqual(doc_msg["attachment_type"], "document")
            self.assertEqual(doc_msg["content"], "Architecture notes")
            created_urls.append(doc_msg["attachment_url"])

            # 3) Audio voice note (.webm with audio/webm mime) in DM
            aud_res = self.client.post(
                f"/api/chat/dm/{maya['id']}",
                data={
                    "content": "",
                    "file": (io.BytesIO(b"\x1a\x45\xdf\xa3audio"), "voice-note.webm", "audio/webm"),
                },
                content_type="multipart/form-data",
            )
            self.assertEqual(aud_res.status_code, 201)
            aud_msg = aud_res.get_json()["message"]
            self.assertEqual(aud_msg["attachment_type"], "audio")
            created_urls.append(aud_msg["attachment_url"])

            # 4) Disallowed executable extension rejected
            bad_res = self.client.post(
                f"/api/chat/dm/{maya['id']}",
                data={"content": "", "file": (io.BytesIO(b"MZ"), "payload.exe")},
                content_type="multipart/form-data",
            )
            self.assertEqual(bad_res.status_code, 400)

            # 5) Maya receives both image & audio DMs
            self.login_demo("maya@skillsphere.edu")
            dm_msgs = self.client.get(f"/api/chat/dm/{liam['id']}").get_json()["messages"]
            types = [m["attachment_type"] for m in dm_msgs if m["attachment_url"]]
            self.assertIn("image", types)
            self.assertIn("audio", types)
        finally:
            static_root = os.path.join(os.path.dirname(os.path.dirname(__file__)), "app", "static")
            for url in created_urls:
                if url.startswith("/static/"):
                    rel = url[len("/static/"):].replace("/", os.sep)
                    path = os.path.join(static_root, rel)
                    if os.path.isfile(path):
                        os.remove(path)

    def test_audio_and_video_call_signaling(self):
        maya_login = self.client.post(
            "/api/auth/demo-login", json={"email": "maya@skillsphere.edu"}
        ).get_json()
        maya = maya_login["user"]
        maya_tok = maya_login["token"]

        liam_login = self.client.post(
            "/api/auth/demo-login", json={"email": "liam@skillsphere.edu"}
        ).get_json()
        liam = liam_login["user"]
        liam_tok = liam_login["token"]

        # Maya starts a video call to Liam
        start_res = self.client.post(
            "/api/calls/start",
            json={
                "callee_id": liam["id"],
                "call_type": "video",
                "offer": {"type": "offer", "sdp": "fake-sdp-offer"},
            },
            headers={"X-Session-Token": maya_tok},
        )
        self.assertEqual(start_res.status_code, 201)
        call = start_res.get_json()["call"]
        self.assertEqual(call["status"], "ringing")
        self.assertEqual(call["call_type"], "video")

        # Liam answers
        ans_res = self.client.post(
            f"/api/calls/{call['id']}/answer",
            json={"answer": {"type": "answer", "sdp": "fake-sdp-answer"}},
            headers={"X-Session-Token": liam_tok},
        )
        self.assertEqual(ans_res.status_code, 200)
        self.assertEqual(ans_res.get_json()["call"]["status"], "active")

        # ICE candidate relay works
        ice_res = self.client.post(
            f"/api/calls/{call['id']}/candidate",
            json={"candidate": {"candidate": "candidate:1", "sdpMid": "0"}},
            headers={"X-Session-Token": maya_tok},
        )
        self.assertEqual(ice_res.status_code, 200)

        # Maya hangs up -> ended
        end_res = self.client.post(
            f"/api/calls/{call['id']}/end",
            json={"reason": "hangup"},
            headers={"X-Session-Token": maya_tok},
        )
        self.assertEqual(end_res.status_code, 200)
        self.assertEqual(end_res.get_json()["call"]["status"], "ended")

        # Missed call creates a notification for callee
        missed_start = self.client.post(
            "/api/calls/start",
            json={
                "callee_id": liam["id"],
                "call_type": "audio",
                "offer": {"type": "offer", "sdp": "fake-sdp-offer-2"},
            },
            headers={"X-Session-Token": maya_tok},
        ).get_json()["call"]
        miss_end = self.client.post(
            f"/api/calls/{missed_start['id']}/end",
            json={"reason": "hangup"},
            headers={"X-Session-Token": maya_tok},
        )
        self.assertEqual(miss_end.get_json()["call"]["status"], "missed")

        notifs = self.client.get(
            "/api/notifications", headers={"X-Session-Token": liam_tok}
        ).get_json()["notifications"]
        self.assertTrue(any(n["kind"] == "call" for n in notifs))

        hist = self.client.get(
            "/api/calls/history", headers={"X-Session-Token": liam_tok}
        ).get_json()["calls"]
        self.assertEqual(len(hist), 2)

    def test_production_security_headers_and_auth_hardening(self):
        from app import _resolve_database_uri

        # Security headers on HTML and API responses
        html_res = self.client.get("/")
        self.assertEqual(html_res.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(html_res.headers.get("X-Frame-Options"), "SAMEORIGIN")
        self.assertIn("camera=(self)", html_res.headers.get("Permissions-Policy", ""))
        self.assertIn("default-src 'self'", html_res.headers.get("Content-Security-Policy", ""))

        api_res = self.client.get("/api/health")
        self.assertEqual(api_res.status_code, 200)
        self.assertEqual(api_res.headers.get("Cache-Control"), "no-store")

        # Short password (< 8 chars) rejected on registration
        short_reg = self.client.post(
            "/api/auth/register",
            json={"name": "Short Pw", "email": "short@example.com", "password": "12345"},
        )
        self.assertEqual(short_reg.status_code, 400)

        # postgres:// URI normalized to postgresql:// for SQLAlchemy 2
        old_db_env = os.environ.get("DATABASE_URL")
        os.environ["DATABASE_URL"] = "postgres://user:pass@host:5432/skillsphere"
        try:
            self.assertEqual(
                _resolve_database_uri("/tmp/fallback.db"),
                "postgresql://user:pass@host:5432/skillsphere",
            )
        finally:
            if old_db_env is None:
                os.environ.pop("DATABASE_URL", None)
            else:
                os.environ["DATABASE_URL"] = old_db_env

        # Production env never falls back to hardcoded dev secret key
        old_env = os.environ.get("SKILLSPHERE_ENV")
        old_sec = os.environ.get("SKILLSPHERE_SECRET")
        os.environ["SKILLSPHERE_ENV"] = "production"
        os.environ.pop("SKILLSPHERE_SECRET", None)
        prod_app = None
        try:
            prod_app = create_app(
                {"SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:", "SKIP_SEED": True}
            )
            self.assertNotEqual(prod_app.config["SECRET_KEY"], "skillsphere-dev-secret-key")
            self.assertTrue(len(prod_app.config["SECRET_KEY"]) >= 32)
            self.assertTrue(prod_app.config["SESSION_COOKIE_SECURE"])
            self.assertTrue(prod_app.config["SESSION_COOKIE_HTTPONLY"])
            self.assertEqual(prod_app.config["SESSION_COOKIE_SAMESITE"], "Lax")
        finally:
            if prod_app is not None:
                with prod_app.app_context():
                    db.session.remove()
                    db.engine.dispose()
            if old_env is None:
                os.environ.pop("SKILLSPHERE_ENV", None)
            else:
                os.environ["SKILLSPHERE_ENV"] = old_env
            if old_sec is not None:
                os.environ["SKILLSPHERE_SECRET"] = old_sec

        # Optional DEMO_LOGIN_DISABLED flag blocks demo-login
        self.app.config["DEMO_LOGIN_DISABLED"] = True
        blocked = self.client.post("/api/auth/demo-login", json={"email": "maya@skillsphere.edu"})
        self.assertEqual(blocked.status_code, 403)


if __name__ == "__main__":
    unittest.main()
