# Handoff — CONSUMED 2026-09-26 00:55 UTC (resume session); remaining items below still open
# Original: 2026-09-25/26 session (deploy after 2.3.0 live, usage review, pager fix)

## 1. Safe-to-spend pager fix — NEXT STEP LIVES HERE
- **Done:** commit `4566c90c` pushed to origin/main ("fix(dashboard): the main account gets its own safe-to-spend page").
  Files: lib/accountPagerPages.ts (`withMainAccountPage`, `MAIN_ACCOUNT_PAGE_ID`), hooks/useDashboardData.ts,
  components/BalanceHeader.tsx, lib/offlineOverlay.ts, tests in __tests__/balanceHeaderAccounts.test.tsx + offlineOverlay.test.ts.
- Root cause: pager pages built from bank_accounts only; cf47332d collapsed 1 bank page to itself, so main account (Chase £1,181.69)
  + manual Tide (£794.53, created 2026-09-25 20:20 UTC) showed only Tide. User 9dd6c1e2.
- Verified: tsc 0, lint 0 errors (5 pre-existing warnings in useDashboardData), full jest 555/555 exit 0, opus review (no high findings).
- NOT verified: simulator / device.
- **Next step:** user has NOT authorized an OTA. If they say go: read docs/deploy/ota-safety.md, then `npm run ota:prepare` /
  `npm run ota:publish` from worktree `~/Downloads/Projects/STASH_AI-fix-accounts` (branch fix/safe-to-spend-accounts, node_modules symlinked
  to STASH_AI-main). Runtime 2.3.0; app.json version 2.3.0 matches live store. Re-curl the served manifest after publish (last publish wins).
  Then remove that worktree.
- Leftover FIXED 2026-09-26: `2cd42fee` pushed (shared `disambiguateAccountLabels` in lib/accountPagerPages.ts, run after the main page
  is added + after live rename in BalanceHeader). tsc 0, lint 0 errors, jest 555/555 exit 0; test proven red without fix. OTA PUBLISHED 2026-09-26 01:10 UTC:
  group 74f40be9 (iOS 01a0db43), manifest verified; rollback = republish 59248b0e. Owed: TestFlight cold launch + pager check + Sentry event.
  Keep worktree dist/ota-UDmHr5 as release evidence.

## 2. Deploy after 2.3.0 went live (2026-09-25 18:09 UTC)
- Applied migration `spending_baseline_forecasts`. Deployed personality-engine v39, tts-stream v47, whisper-stt v44,
  analyze-bank-statement v67, enablebanking-sync v30 (live files were each identical to an older main commit, so nothing lost).
  No live probe — cron (15 3 * * *, active) had not yet fired at 00:53 UTC 26 Sep; check cron.job_run_details after 03:15 UTC.
- **Held per docs/deploy/uk-activation-2026-09.md:** §3.5 marketing site `/log-today` still 404 (user must run vercel deploy from a
  non-git copy; command given in chat). §3.3 lifecycle (100400 → deploy lifecycle-push/-unsubscribe/resend-webhook → dry_run proof →
  100450 → user reviews dry-run → re-enable cron) on 27 or 29 Sep. §3.4 email-gate fns 1 Oct after 10:30 UTC. 100500 after 100450.
  Promo-expiry t3 28 Sep / t1 30 Sep after 11:00 UTC (user fires).
- STASH_AI-main checkout is 94+ behind origin with other sessions' uncommitted WIP (AGENTS.md UX, shopping, expense sheet,
  request cancellation) — deliberately NOT committed; ask user who owns it.

## 3. Claude usage review (article: claude.dev "What a task costs on Opus 5.5")
- Done: ~/.claude/CLAUDE.md token-hygiene rules (cache rebuilds, effort ladder); ~/.claude/skills/usage-audit/cost_breakdown.py + SKILL.md
  baseline; memory project_claude_usage_audit_2026-09-25.md.
- **Blocked (classifier refused settings self-edit):** user must apply the jq command from chat: model opus + effort medium,
  CLAUDE_CODE_SUBAGENT_MODEL=sonnet, remove 8 gsd-* hooks, disable superpowers plugin. Suggested next: `/claude-api prompt-audit`.

## Decisions made
- "Deploy everything" = go for server-side deploys/migrations, but lifecycle stays on the runbook's dates/gates.
- User said "do whatever is best" for the four settings changes (all four recommended).
