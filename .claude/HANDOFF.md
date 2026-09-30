# Handoff — 2026-09-28 session: executing the retention/DAU plan
# Previous (consumed): .claude/HANDOFF-2026-09-27b-consumed.md (the plan), -27a, -26

## 1. Where the work is
- Worktree `../STASH_AI-retention`, branch `feat/retention-plan-2026-09-28` (off origin/main 68661133).
  node_modules symlinked to STASH_AI-main's; .env copied.
- Commits: f9ff328f (D1/D2 campaign cap, S2/M2 check-in counts in unapplied 100450/100500,
  D4 has_daily_reminder), 9c92156f (live assetlinks), 5487a45f (S3 reminder window),
  5136424b (D3 quiet days), f6a67a3a (M5 $screen on resume), 2cbd3825 (S4 FAB hidden
  until check-in), 466b48ff (M3/M4 PostHog insights), plus the runbook commit.
- PUSHED: origin/main 1953ec76 (the OTA candidate was built from e68214a6; the wallet check-in
  came after it).
- The user's first `ota:publish` STOPPED: it ran from STASH_AI-main, whose app.json,
  app.config.js and plugins differ, so the receipt's config hash failed. Publish from
  ../STASH_AI-retention.
- OTA: the ONLY candidate is the logging session's (from origin/main 10061eb9, a superset of
  the retention work), in ../STASH_AI-logging/dist (ota-yu2LuF at last check). Its exact publish
  line goes in docs/deploy/logging-pass-2026-09-28.md, run FROM ../STASH_AI-logging. Claude's
  ota-QyzzvN and ota-ThSmzt were deleted.
- origin/main 626c2163 (docs only after 1953ec76).
- **Status plus the exact prod commands: `docs/deploy/retention-plan-2026-09-28.md`. Read it first.**

## 2. Decisions (don't re-ask)
- User, 27 Sep: "do everything on the plan", i.e. accept every §9 recommendation. One OTA to
  2.3.0 carries cd97759f + 25bd4e68 + this branch; the user fires it after a TestFlight cold
  launch. User, 28 Sep: "do what you think is the next best option".
- User, 28 Sep: "yes, build the wallet check-in". DONE and PUSHED as 1953ec76: the Home balance
  row opens the balance check-in (source 'home_balance'), and EditWalletModal is off Home.
  Included in the re-prepared OTA ota-QyzzvN.

- DONE 27 Sep 23:24 UTC (user: "deploy winback-monthly before 1 Oct"): migration 100400
  `lifecycle_messages_email_class` APPLIED (verified), and winback-monthly v12 DEPLOYED from
  626c2163 (live source hash-matches main; cron-path dry run 200). The 1 Oct run should send
  0 (all 120 post-promo candidates are capped). Skip 100400 and winback-monthly in §3.3.

- 27 Sep 23:30–23:35 UTC (user: "Do them all"): the guard REFUSED `vercel --prod` and
  `supabase functions deploy` (lifecycle-push, lifecycle-unsubscribe, resend-webhook,
  adhoc-email); it only lets a deploy through when the user names it explicitly. Done anyway:
  tips cron (47) set inactive; lifecycle-push cron paused, then re-enabled (old v42 still
  live, status quo); creator-probe rollback run (`already_pro`, no residue). The OTA publish
  was not attempted. **The runbook's top section lists the user's three commands.** After
  the user says "functions deployed", Claude does the rest of §3.3 via MCP (dry-run check →
  100450 → 100500 → checks → preview → cron on).

- The owner script now covers the SITE + 4 FUNCTIONS only (the OTA was moved to the logging candidate):
  `bash scripts/deploy/retention-owner-2026-09-28.sh` in ../STASH_AI-retention (pushed at d50f689d;
  main is 9d33ef1f). It requires a clean tree at origin/main (run `git pull --ff-only` first). main = ce7c248b.

## 3. Exact next steps (all user-fired or need the user's permission)
1. Site deploy → lifecycle §3.3 on 29 Sep (100400 and winback-monthly already done) → stray tips cron → A1 probes → OTA publish (already prepared) +
   TestFlight cold launch → 4 Oct version mix ("App version of signed-in people, by week"
   insight). Commands are in the runbook.

## 4. Verification status
- tsc: exit 0 (full). Targeted jest suites green, plus the PGlite smoke.
- Full jest: 560 suites / 12,219 tests, exit 0. test:release 20/20. ota:prepare verified + sealed.
- NOT done: sim check of S4 (needs a plan-student account; do it in the TestFlight run).

## 5. Live gotchas
- A parallel session ("App monetization and expense logging", worktree ../STASH_AI-logging,
  branch feat/logging-pass-2026-09-28 off e68214a6) is changing the quick-expense path,
  PlanHomeSection, analytics and the tab bar. Its changes are NOT in the prepared OTA
  candidate. If it should ship in the same OTA, re-run ota:prepare after it pushes and never
  publish the old ota-ThSmzt dir. I told it which S4/D3/M5 wiring and tests to keep.
- The auto-mode classifier refused `vercel --prod`, then refused all Bash until the next user
  turn. Stage prod deploys; never attempt them mid-task.
- zsh: `git show $c:path` is a history modifier; write `"${c}:path"`.
- `rootLayoutGuards.test.ts` scans `from '…'` strings in app/_layout.tsx, so a COMMENT
  containing from 'x' breaks it ("Cannot find module 'x'").
- PostHog "Retention by first-week feature" insight times out in `setup.mjs --verify`
  (pre-existing, not from this branch).
- Another session's memory `project_launch_review_2026-09-27`: the served OTA 74f40be9 lacks
  the check-in; JSMCC reminder taps land on a scanner with no type-instead. Read it before the OTA.
- inactive_2d pushes ARE going out live (20 in Sep), despite notifications-2026-09-12.md
  saying they're off.
