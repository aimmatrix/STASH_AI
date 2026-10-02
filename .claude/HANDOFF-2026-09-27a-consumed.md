# CONSUMED 2026-09-27 (sim QA of cd97759f picked up)
# Handoff — 2026-09-27 session (usage review → Stash Pulse dashboard → first-session popups cut)
# Previous handoff (26 Sep, pager fix; marked consumed) preserved at .claude/HANDOFF-2026-09-26-consumed.md

## 1. Done this session
- **Usage review (read-only):** real-user activity last 14d (Supabase + PostHog, internal/test excluded).
  114 identified users opened the app, 80% on one day only; 5 people logged spending (2 made 48 of 53 entries);
  AI chat is the most-used feature; 88 of 114 still on 2.2.6, only 8 on 2.3.0. 26–27 Sep dropped to 1–2 DAU:
  checked, no 5xx, just quiet (weekend).
- **Stash Pulse dashboard:** https://claude.ai/artifact/EqUF5tCDRvzPVCiyXBCRkw (live, reads Supabase via the viewer's
  Supabase connector, one read-only execute_sql). Source: session scratchpad stash-pulse.html; republish with Artifact `url`.
  Live load NOT yet confirmed by the user (needs connector consent on first open). Memory: reference_stash_pulse_dashboard.md.
- **Why nobody logged since 7 Sep:** not a bug. Week-1 logging fell from 12–14% (May/Jun) to ~5% from July; May/Jun loggers
  typed a first expense on Home within 30 min, which stopped after the 28–29 Jun commits routing new users into Atlas
  (9ddce33a, 85fc71eb). The 14 recent sign-ups never opened add-expense; 2.2.6 stacked 5 popups on first Home view.
- **First session = log today's spending:** commit `cd97759f` PUSHED to origin/main.
  Files: app/(tabs)/index.tsx, app/profile/app-security.tsx, components/dashboard/dashboardModalSequence.ts (comment),
  lib/analytics.ts + lib/analyticsFeatures.json (new `first_home_visit`), __tests__/homeFirstDaysGuards.test.ts;
  deleted components/FirstRunTutorial.tsx + components/animations/FirstHello.tsx.
  Welcome hero + dashboard coach walkthrough gone; first visit stamped silently (markTourSeen fire-and-forget, first-days
  accounts only); giveaway gated by inFirstDays; notif pre-prompt waits (first days) for a logged spend, queued once per mount.
  Memory: project_first_session_one_action_2026-09-27.md.

## 2. Decisions the user made (don't re-ask)
- Ship path: **next native release**. No OTA, no rushed 2.3.1 for 1 Oct.
- Notification ask: right after the first log (satisfied: onboarding ReminderStep follows the spend step; Home ask gated).
- Commits: one commit at the end, pushed to main (done).

## 3. Verification status (cd97759f)
- tsc 0, `npm run lint` 0 errors (1 pre-existing warning in app/goal-chat/[id].tsx), full jest 556/556 suites
  (12,022 tests) exit 0, `npm run test:release` 20/20. Opus adversarial review: 6 findings, all fixed; hardened test
  mutation-checked.
- Sim smoke check on iPhone 17 sim (D127E655…, existing signed-in prod account): Home renders, Add expense sheet opens,
  no JS errors. **NOT verified:** a true brand-new-account first session (can't create accounts on prod from here) —
  do it on a spare/erased sim or TestFlight once the next build exists. Never sign out on the demo sim (global sign-out).

## 4. Open / next
- Nothing in flight. Next native release carries cd97759f; when building it, run the /ship skill.
- Watch 1 Oct creator sign-ups (on 2.3.0) in Stash Pulse: the week-1 "logged on 2+ days" number.
- Spawned task chip "Delete dead dashboard walkthrough leftovers" (coach_* strings, DashboardTutorial.tsx, hasPaydayFraming,
  walkthroughActive in dashboardModalSequence, dead analytics helpers) — separate session.
- Not cut, by design: "Subscription Billed" modal (fires on a saved subscription's billing day; may hit a new user in days 1–3).
- Cleanup: worktree ~/Downloads/Projects/STASH_AI-first-session (branch feat/first-session-one-action, merged) can be removed
  (`git worktree remove --force`; it holds a copied node_modules). iPhone 17 sim D127E655 left booted.

## 5. Live gotchas from this session
- A fresh worktree has no `.env` (gitignored) → Metro bundle throws "Missing EXPO_PUBLIC_SUPABASE_URL". For LOCAL sim runs
  only, copy .env in and start Metro with `--clear`; never for OTA (ota:prepare disables dotenv on purpose). Removed again.
- Run Metro for a worktree on its own port (used 8091 via a temporary .claude/launch.json entry, since removed) and open
  `exp+stash-ai://expo-development-client/?url=http%3A%2F%2Flocalhost%3A<port>`; don't take over :8081 from other sessions.
- Sim taps via the simulator tool sometimes need a second tap / a beat before the screenshot (sheet animation lag).
- `__tests__/splitNotifyRow.test.tsx` failed once under full-suite load and passed alone and on re-run (timing flake, untouched).
- PostHog "active users" ≠ Supabase writes: Stash Pulse counts only people who saved data; app opens live in PostHog only.
