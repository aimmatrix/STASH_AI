# Handoff — 2026-09-27 (evening) session: PostHog read → retention/DAU plan
# Previous handoffs (consumed): .claude/HANDOFF-2026-09-27a-consumed.md (first-session cut, cd97759f), .claude/HANDOFF-2026-09-26-consumed.md

## 1. Done this session (read-only; nothing committed, deployed, migrated or sent)
- Fresh PostHog (project 156279) + Supabase pass, 29 Jul–27 Sep, real users only. Method: HogQL in 10-day windows
  (person_id, day, distinct_ids, geo, $app_version) joined locally to auth.users by distinct_id prefix; internal =
  profiles.is_internal OR the known email regex; anon persons in Cupertino/LA/Shanghai = review, Harrow/Stanmore = owner.
- Plan written: `docs/audits/retention-dau-plan-2026-09-27/PLAN.md` (UNTRACKED). Sent to the user. Memory:
  `project_retention_dau_plan_2026-09-27.md` (+ pointers in MEMORY.md "Active now" and topic_metrics_strategy.md).
- Headline numbers: real DAU 3–8 (Sep avg 5.8 incl. the 3 Sep burst of 25; last 14d 4.4; Aug 1.4); 34 active in 14d
  (18 = Apr–May cohort); weekly return ≈ 1/3; 69 active in 30d, 2 with 10+ days; sign-ups/week 24→0→6→1.
  Build mix of the 21 active last week: 16 on 2.2.6, 3 on 2.3.0; all 5 OTAs since 24 Sep target runtime 2.3.0 only.
  Sep marketing email ≈ 5–6 per person (pro_ending 192 sent 27 Sep); each mass send = 5–10 opens same day, gone in 48h.
  Push tokens 55/262; notification_state null for 259. Creator redemptions 0; referral redemptions 1 ever.

## 2. Decisions the user has made (don't re-ask) — from THIS and the earlier 27 Sep session
- 27 Sep (earlier session): first-session change cd97759f ships in the **next native release; no OTA, no rushed 2.3.1**.
- 27 Sep (earlier): daily habit = balance check-in (option A); merged 25bd4e68, OTA NOT published.
- Market = UK students; creators + JSMCC from 1 Oct; Open Banking hidden; Android after the week-1 number.
- NOT yet decided (plan §9, asked, no answer yet): (1) email cap 1/person/30d, (2) hold the 1 Oct win-back to 7 Oct,
  (3) one update push on 4 Oct if 2.2.6 > 50% of actives, (4) OTA vs native for the check-in. Recommendations are in §9.

## 3. Exact next step
- Wait for the user's answers to §9. Then, if OTA is chosen: `npm run ota:prepare` / `ota:publish` from a tree at
  origin/main (user fires), TestFlight cold launch first. If native: /ship carries cd97759f + 25bd4e68 together.
- Whatever is chosen, do S2 (lifecycle migrations, runbook docs/deploy/uk-activation-2026-09.md §3) before 1 Oct and
  re-run the version mix on 4 Oct (query shape in memory posthog-project-reference).

## 4. Verification status
- Nothing to verify: no code changed. tsc/lint/jest not run this session.

## 5. Live gotchas found this session
- **This checkout's local `main` has 1 UNPUSHED commit 02ccec7b (pro_ending + finish_setup_pro adhoc campaigns) and is
  107 commits BEHIND origin/main**, with ~30 modified tracked files from another session. The pro_ending email (192) was
  sent today from that code. Don't reset/rebase this tree blindly; land 02ccec7b via a worktree off origin/main if needed.
- `lifecycle_messages` columns are (user_id, touch_key, channel, sent_at) — no created_at; `free_action_usage` has no
  created_at either. `_shared/email.ts` has a frequency cap (CAP_WINDOW_DAYS) but Sep volume shows adhoc sends aren't bound by it.
- PostHog `person_distinct_ids` returns only 100 rows via the query API; use groupUniqArray(distinct_id) per person instead.
- `$screen` under-fires (8 of 34 active people registered Home in 14 days); `onboarding_step_viewed` fires only on back-nav.
- macOS has no `timeout`; use the Bash tool's timeout param. `eas update:list --json` parse failed; plain output works.
- Stash Pulse dashboard (other session, https://claude.ai/artifact/EqUF5tCDRvzPVCiyXBCRkw) counts Supabase writes only;
  app opens live only in PostHog.
