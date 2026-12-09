"""
Complementary Skill Matching Engine for SkillSphere.

Ranks teammates and projects using:
1. Complementary Gap Coverage (skills a candidate brings that the requester wants or lacks)
2. Mutual Skill Exchange Reciprocity (two-way teaching/learning synergy)
3. Cross-Domain Synergy (complementary engineering disciplines like Frontend + Backend + AI/ML)
4. Availability & Bayesian Peer Reputation
"""

from math import sqrt

# Pairs of skill categories that naturally complement each other in student project teams
COMPLEMENTARY_DOMAINS = {
    "Frontend": {"Backend", "UI/UX", "AI/ML", "DevOps", "Mobile"},
    "Backend": {"Frontend", "UI/UX", "AI/ML", "Data", "DevOps", "Security"},
    "AI/ML": {"Backend", "Frontend", "Data", "Hardware/IoT", "UI/UX"},
    "Data": {"Backend", "AI/ML", "Frontend", "UI/UX"},
    "UI/UX": {"Frontend", "Mobile", "Backend", "AI/ML"},
    "Mobile": {"Backend", "UI/UX", "AI/ML", "DevOps"},
    "DevOps": {"Backend", "Frontend", "Security", "AI/ML"},
    "Security": {"Backend", "DevOps", "Hardware/IoT"},
    "Hardware/IoT": {"AI/ML", "Backend", "Mobile", "Security"},
}


def _skill_map(user_skills):
    """Map lowercase skill name -> (display_name, category, proficiency)."""
    result = {}
    for us in user_skills:
        result[us.skill.name.lower()] = (
            us.skill.name,
            us.skill.category,
            float(us.proficiency),
        )
    return result


def _bayesian_reputation(user):
    """Smooth average peer rating with prior (4.0 across 2 pseudo-reviews)."""
    reviews = user.reviews_received or []
    prior_mean = 4.0
    prior_weight = 2.0
    total = sum(r.rating for r in reviews)
    smoothed = (total + prior_mean * prior_weight) / (len(reviews) + prior_weight)
    return min(1.0, max(0.0, smoothed / 5.0))


def _availability_fit(hours_a, hours_b):
    """Compatibility score [0, 1] for two students' weekly hour budgets."""
    if not hours_a or not hours_b:
        return 0.6
    ratio = min(hours_a, hours_b) / max(hours_a, hours_b)
    # Slightly reward higher shared bandwidth
    bandwidth = min(1.0, min(hours_a, hours_b) / 10.0)
    return 0.65 * ratio + 0.35 * bandwidth


def _domain_synergy(offered_a, offered_b):
    """Score cross-functional domain complementarity [0, 1]."""
    cats_a = {cat for (_, cat, _) in offered_a.values()}
    cats_b = {cat for (_, cat, _) in offered_b.values()}
    if not cats_a or not cats_b:
        return 0.5

    complementary_pairs = 0
    for ca in cats_a:
        targets = COMPLEMENTARY_DOMAINS.get(ca, set())
        complementary_pairs += len(cats_b & targets)

    # Reward distinct categories brought by candidate
    novel_cats = len(cats_b - cats_a)
    pair_norm = min(1.0, complementary_pairs / max(1.0, len(cats_a) * 1.5))
    novelty_norm = min(1.0, novel_cats / max(1.0, len(cats_b)))

    # Penalize excessive skill duplication when no new domains are introduced
    keys_a = set(offered_a.keys())
    keys_b = set(offered_b.keys())
    union = keys_a | keys_b
    jaccard_overlap = (len(keys_a & keys_b) / len(union)) if union else 0.0
    redundancy_penalty = max(0.0, jaccard_overlap - 0.55) * 0.6

    raw = 0.55 * pair_norm + 0.45 * novelty_norm - redundancy_penalty
    return min(1.0, max(0.0, raw))


def score_teammate_pair(target_user, candidate_user):
    """
    Compute an explainable complementary match score (0-100) between
    target_user and candidate_user.
    """
    t_offered = _skill_map(target_user.offered_skills)
    t_wanted = _skill_map(target_user.wanted_skills)
    c_offered = _skill_map(candidate_user.offered_skills)
    c_wanted = _skill_map(candidate_user.wanted_skills)

    # 1. Complementary Gap Coverage (40 pts)
    # 1a. Direct match against skills target_user wants to learn/find
    they_offer_you_want = []
    if t_wanted:
        weighted_hits = 0.0
        max_possible = 0.0
        for key, (name, cat, want_prio) in t_wanted.items():
            max_possible += want_prio
            if key in c_offered:
                _, _, cand_prof = c_offered[key]
                # Higher proficiency candidate fills the gap better
                weighted_hits += want_prio * (0.4 + 0.6 * (cand_prof / 5.0))
                they_offer_you_want.append(
                    {"name": name, "category": cat, "proficiency": int(cand_prof)}
                )
        direct_gap_score = weighted_hits / max_possible if max_possible else 0.0
    else:
        direct_gap_score = 0.0

    # 1b. Non-redundant offered skills (skills candidate has strongly that target lacks)
    complementary_skills = []
    novel_strength = 0.0
    for key, (name, cat, cand_prof) in c_offered.items():
        if key not in t_offered:
            complementary_skills.append(
                {"name": name, "category": cat, "proficiency": int(cand_prof)}
            )
            novel_strength += cand_prof / 5.0
    novel_score = min(1.0, novel_strength / 3.0)

    if t_wanted:
        gap_coverage_norm = 0.72 * direct_gap_score + 0.28 * novel_score
    else:
        gap_coverage_norm = novel_score

    # 2. Mutual Skill Exchange Reciprocity (25 pts)
    you_offer_they_want = []
    if c_wanted:
        rev_hits = 0.0
        rev_max = 0.0
        for key, (name, cat, want_prio) in c_wanted.items():
            rev_max += want_prio
            if key in t_offered:
                _, _, t_prof = t_offered[key]
                rev_hits += want_prio * (0.4 + 0.6 * (t_prof / 5.0))
                you_offer_they_want.append(
                    {"name": name, "category": cat, "proficiency": int(t_prof)}
                )
        reverse_score = rev_hits / rev_max if rev_max else 0.0
    else:
        reverse_score = 0.0

    if direct_gap_score > 0 and reverse_score > 0:
        # Harmonic mean rewards balanced two-way exchange
        reciprocity_norm = (2.0 * direct_gap_score * reverse_score) / (
            direct_gap_score + reverse_score
        )
    elif direct_gap_score > 0 or reverse_score > 0:
        reciprocity_norm = 0.35 * max(direct_gap_score, reverse_score)
    else:
        reciprocity_norm = 0.15 * novel_score

    # 3. Cross-Domain Synergy (15 pts)
    synergy_norm = _domain_synergy(t_offered, c_offered)

    # 4. Availability & Reputation Readiness (20 pts)
    avail_norm = _availability_fit(
        target_user.availability_hours, candidate_user.availability_hours
    )
    rep_norm = _bayesian_reputation(candidate_user)
    readiness_norm = 0.55 * avail_norm + 0.45 * rep_norm

    gap_pts = round(gap_coverage_norm * 40.0, 1)
    exchange_pts = round(reciprocity_norm * 25.0, 1)
    synergy_pts = round(synergy_norm * 15.0, 1)
    readiness_pts = round(readiness_norm * 20.0, 1)
    total_score = int(round(min(100.0, gap_pts + exchange_pts + synergy_pts + readiness_pts)))

    # Human-readable match explanations
    reasons = []
    if they_offer_you_want:
        names = ", ".join(s["name"] for s in they_offer_you_want[:3])
        reasons.append(f"Covers skills you want: {names}")
    if you_offer_they_want:
        names = ", ".join(s["name"] for s in you_offer_they_want[:3])
        reasons.append(f"Mutual exchange: wants to learn {names} from you")
    if not they_offer_you_want and complementary_skills:
        top_comp = sorted(complementary_skills, key=lambda x: -x["proficiency"])[:3]
        reasons.append(
            "Adds non-overlapping strengths: "
            + ", ".join(s["name"] for s in top_comp)
        )
    if synergy_norm >= 0.55:
        cats_b = sorted({cat for (_, cat, _) in c_offered.values()})
        reasons.append(f"Strong cross-domain synergy ({', '.join(cats_b[:2])})")
    if candidate_user.average_rating and candidate_user.average_rating >= 4.3:
        reasons.append(
            f"Highly rated peer ({candidate_user.average_rating}/5 across {len(candidate_user.reviews_received)} reviews)"
        )

    complementary_skills.sort(key=lambda x: -x["proficiency"])

    return {
        "user": candidate_user.to_dict(include_details=False),
        "score": total_score,
        "breakdown": {
            "gap_coverage": gap_pts,
            "mutual_exchange": exchange_pts,
            "domain_synergy": synergy_pts,
            "readiness": readiness_pts,
        },
        "skills_they_offer_you_want": they_offer_you_want,
        "skills_you_offer_they_want": you_offer_they_want,
        "complementary_skills": complementary_skills[:6],
        "reasons": reasons,
    }


def recommend_teammates_for_student(target_user, all_users, limit=12, skill_filter=None):
    """Return ranked complementary teammate matches for target_user."""
    matches = []
    for cand in all_users:
        if cand.id == target_user.id:
            continue
        if skill_filter:
            cand_names = {us.skill.name.lower() for us in cand.offered_skills}
            if skill_filter.lower() not in cand_names:
                continue
        matches.append(score_teammate_pair(target_user, cand))
    matches.sort(key=lambda m: (-m["score"], -m["breakdown"]["gap_coverage"]))
    return matches[:limit]


def score_project_for_student(student, project):
    """
    Score how well a student complements a project's current team & gaps,
    plus what skills the student can learn from the existing team.
    """
    s_offered = _skill_map(student.offered_skills)
    s_wanted = _skill_map(student.wanted_skills)

    # Current team skill proficiencies
    team_skills = {}
    for member in project.members:
        for us in member.user.offered_skills:
            k = us.skill.name.lower()
            if k not in team_skills or us.proficiency > team_skills[k][2]:
                team_skills[k] = (us.skill.name, us.skill.category, float(us.proficiency))

    # 1. Uncovered / under-covered gap fill (45 pts)
    gaps_filled = []
    already_covered_matches = []
    gap_weight_total = 0.0
    gap_weight_filled = 0.0
    fit_hits = 0.0
    fit_total = 0.0

    for ps in project.required_skills:
        k = ps.skill.name.lower()
        req_level = float(ps.min_proficiency)
        team_level = team_skills[k][2] if k in team_skills else 0.0
        gap = max(0.0, req_level - team_level)
        is_missing = team_level == 0.0
        fit_total += req_level

        if k in s_offered:
            s_prof = s_offered[k][2]
            fit_hits += min(req_level, s_prof)
            if is_missing or gap > 0:
                fill_amt = min(req_level, s_prof) - min(req_level, team_level)
                if fill_amt > 0:
                    gaps_filled.append(
                        {
                            "name": ps.skill.name,
                            "category": ps.skill.category,
                            "student_proficiency": int(s_prof),
                            "team_was_missing": is_missing,
                        }
                    )
                    gap_weight_filled += max(1.0, fill_amt)
            else:
                already_covered_matches.append(ps.skill.name)

        if is_missing or gap > 0:
            gap_weight_total += max(1.0, gap if gap > 0 else req_level)

    if gap_weight_total > 0:
        gap_fill_norm = min(1.0, gap_weight_filled / gap_weight_total)
    else:
        gap_fill_norm = (fit_hits / fit_total) if fit_total else 0.5

    fit_norm = (fit_hits / fit_total) if fit_total else 0.5

    # 2. Learning / skill-exchange opportunity from existing team (25 pts)
    learnable = []
    if s_wanted:
        learn_hits = 0.0
        learn_max = 0.0
        for k, (name, cat, want_prio) in s_wanted.items():
            learn_max += want_prio
            if k in team_skills:
                learn_hits += want_prio * (0.4 + 0.6 * (team_skills[k][2] / 5.0))
                learnable.append({"name": name, "proficiency": int(team_skills[k][2])})
        learn_norm = learn_hits / learn_max if learn_max else 0.0
    else:
        learn_norm = 0.3

    # 3. Availability & open slot fit (15 pts)
    open_slots = max(0, project.max_team_size - len(project.members))
    slot_norm = 1.0 if open_slots > 0 else 0.0
    hours_ratio = min(
        1.0, (student.availability_hours or 8) / max(1, project.weekly_commitment or 8)
    )
    readiness_norm = 0.5 * slot_norm + 0.5 * hours_ratio

    gap_pts = round(gap_fill_norm * 45.0, 1)
    learn_pts = round(learn_norm * 25.0, 1)
    fit_pts = round(fit_norm * 15.0, 1)
    ready_pts = round(readiness_norm * 15.0, 1)
    total_score = int(round(min(100.0, gap_pts + learn_pts + fit_pts + ready_pts)))

    reasons = []
    if gaps_filled:
        names = ", ".join(g["name"] for g in gaps_filled[:3])
        reasons.append(f"You fill critical team skill gaps: {names}")
    if learnable:
        names = ", ".join(l["name"] for l in learnable[:3])
        reasons.append(f"Learn from teammates: {names}")
    if not gaps_filled and already_covered_matches:
        reasons.append(
            f"Matches stack ({', '.join(already_covered_matches[:2])}), though team already has partial coverage"
        )
    if open_slots > 0:
        reasons.append(f"{open_slots} open team slot(s) remaining")

    return {
        "project": project.to_dict(include_details=False),
        "score": total_score,
        "breakdown": {
            "gap_fill": gap_pts,
            "learning_exchange": learn_pts,
            "stack_fit": fit_pts,
            "readiness": ready_pts,
        },
        "gaps_filled": gaps_filled,
        "learnable_skills": learnable,
        "reasons": reasons,
    }


def recommend_projects_for_student(student, projects, limit=12):
    """Rank recruiting/active projects where student is not yet a member."""
    member_project_ids = {m.project_id for m in student.memberships}
    results = []
    for proj in projects:
        if proj.id in member_project_ids:
            continue
        if proj.status == "completed":
            continue
        results.append(score_project_for_student(student, proj))
    results.sort(key=lambda r: (-r["score"], -r["breakdown"]["gap_fill"]))
    return results[:limit]


def recommend_candidates_for_project(project, all_users, limit=10):
    """
    Optimal Team Builder: Given a project's required skills and its current
    members, find non-member students who maximize marginal skill coverage gain.
    """
    current_member_ids = {m.user_id for m in project.members}
    team_skills = {}
    for m in project.members:
        for us in m.user.offered_skills:
            k = us.skill.name.lower()
            if k not in team_skills or us.proficiency > team_skills[k]:
                team_skills[k] = float(us.proficiency)

    req_list = project.required_skills
    current_covered = sum(1 for ps in req_list if ps.skill.name.lower() in team_skills)
    total_req = len(req_list) or 1

    # Also gather what current team wants to learn for bonus exchange
    team_wanted = set()
    for m in project.members:
        for us in m.user.wanted_skills:
            team_wanted.add(us.skill.name.lower())

    candidates = []
    for user in all_users:
        if user.id in current_member_ids:
            continue
        u_offered = _skill_map(user.offered_skills)

        # Marginal coverage gain
        newly_covered = []
        upgraded = []
        gain_points = 0.0
        max_gap_points = 0.0

        for ps in req_list:
            k = ps.skill.name.lower()
            curr_lvl = team_skills.get(k, 0.0)
            req_lvl = float(ps.min_proficiency)
            if curr_lvl < req_lvl:
                max_gap_points += req_lvl - curr_lvl
            if k in u_offered:
                u_lvl = u_offered[k][2]
                if curr_lvl == 0.0:
                    newly_covered.append({"name": ps.skill.name, "proficiency": int(u_lvl)})
                    gain_points += min(req_lvl, u_lvl)
                elif u_lvl > curr_lvl:
                    upgraded.append({"name": ps.skill.name, "proficiency": int(u_lvl)})
                    gain_points += min(req_lvl, u_lvl) - curr_lvl

        new_covered_count = current_covered + len(newly_covered)
        projected_coverage_pct = int(round((new_covered_count / total_req) * 100))
        current_coverage_pct = int(round((current_covered / total_req) * 100))

        gap_norm = (gain_points / max_gap_points) if max_gap_points > 0 else 0.3
        # Bonus if candidate offers something the team members want to learn
        mentor_matches = [
            u_offered[k][0] for k in u_offered.keys() if k in team_wanted
        ]
        mentor_norm = min(1.0, len(mentor_matches) / 2.0)
        rep_norm = _bayesian_reputation(user)
        avail_norm = min(
            1.0, (user.availability_hours or 8) / max(1, project.weekly_commitment or 8)
        )

        score = int(
            round(
                min(
                    100.0,
                    gap_norm * 55.0 + mentor_norm * 15.0 + rep_norm * 15.0 + avail_norm * 15.0,
                )
            )
        )

        reasons = []
        if newly_covered:
            reasons.append(
                f"Boosts team coverage from {current_coverage_pct}% to {projected_coverage_pct}% (+{', '.join(s['name'] for s in newly_covered[:3])})"
            )
        elif upgraded:
            reasons.append(
                f"Strengthens existing skill(s): {', '.join(s['name'] for s in upgraded[:2])}"
            )
        if mentor_matches:
            reasons.append(f"Can mentor team in: {', '.join(mentor_matches[:2])}")
        if user.average_rating:
            reasons.append(f"Peer rating: {user.average_rating}/5")

        candidates.append(
            {
                "user": user.to_dict(include_details=False),
                "score": score,
                "newly_covered_skills": newly_covered,
                "upgraded_skills": upgraded,
                "current_coverage_pct": current_coverage_pct,
                "projected_coverage_pct": projected_coverage_pct,
                "reasons": reasons,
            }
        )

    candidates.sort(key=lambda c: (-c["score"], -len(c["newly_covered_skills"])))
    return candidates[:limit]
