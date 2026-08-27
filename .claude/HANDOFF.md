# HANDOFF — 16-item feedback program (written 2026-08-27)

Full detail: auto-memory `project_feedback16_redesigns_2026-08-27.md`.
Design canvas (approved, lead STS direction chosen): https://claude.ai/code/artifact/6ee7ec3e-c6d7-496e-86f5-79d93ab6a19d

## Task state — ALL 5 BATCHES BUILT + PUSHED. Nothing in progress.

Pushed `aab57ccc..e5783bd4` on main (11 commits). Gate green after every batch:
tsc 0 · lint 0 errors · jest 241 suites / 3614 tests.

- **B1 surgical fixes** @2d1377bc — confirm-email deep link (new `app/(auth)/confirm-email.tsx`
  + `emailRedirectTo` + persisted awaiting-confirm card), £0-budget fix
  (`lib/onboardingImportBudget.ts`), Atlas auto-prompt now opt-in only, connect-bank
  behind `isBankLinkingEnabled()`, goal-card centering, Solon call/text chooser
  (`components/SolonMethodSheet.tsx` + `lib/solonContactPreference.ts`), wallet bank-naming
  (`components/BankNameSheet.tsx` + `lib/walletName.ts`), TrueLayer probe admin-gated.
- **B4 dashboard** @6d883ef8 — one-number STS hero (ring deleted, `components/BalanceHeader.tsx`
  rewritten), 2 P0 STS math fixes (`lib/safeToSpend.ts`), new AddCashReveal motion,
  dashboard-layout save retry/dirty/clobber-guard (`lib/dashboardLayout.ts`).
- **B2 onboarding** @429f623e — nickname step pre-auth, score-tease step
  (`OnboardingScoreTeaseStep.tsx`), reveal restyle, calmer wall, progress floored 20%,
  step counter removed, synthetic-event error fixed (OnboardingFlow ~658).
- **B3 import** @b774f0c2 — canvas restyle (home/staged-analysing/results reorder),
  `process-csv` deleted from repo+config, `_shared/geminiModel.ts` extracted.
- **B5 banking** @e5783bd4 — Monzo pots fold into parent account page (`useDashboardData.ts`
  + BalanceHeader `potsNote`), cron-sync minor-unit fix, bank_connections client-read-only.

## Session 3 (2026-08-27 late afternoon) — everything actionable is DONE except the build

Done this session: both redirect URLs live · `log_manual_transaction` RPC applied +
grants verified · `analyze-bank-statement` redeployed (v47) · edge-fn drift audit.

**THE ONE THING LEFT — run the iOS build (Claude's classifier blocks `eas build`):**
A clean, verified build source is already prepared at
`/Users/ammad/Downloads/Projects/STASH_AI-easbuild` — a detached worktree at 1851296d
with `.env` copied and `node_modules` symlinked, so it contains ALL the batch work and
NONE of the voice/chat session's uncommitted files. `npm run check:env production`
passes there. Run:

```
cd /Users/ammad/Downloads/Projects/STASH_AI-easbuild && eas build --platform ios --profile production
```

Last iOS prod build was 8/24 (build 111, commit ddd01de6) — everything since is unbuilt.
AFTER it finishes: `autoIncrement` writes buildNumber 112 into the WORKTREE's app.json,
which is detached and disposable — copy that bump into main's app.json and commit, or the
next build reuses 111. Then `git worktree remove ../STASH_AI-easbuild`.

**Edge-fn drift found + partly fixed** (audit: `functions list` deploy date vs
`git log -1` per fn dir — details in auto-memory `env_edge_fn_deploy_drift_audit`):
- **FIXED**: the 7 CORS-tightened fns (summer-day/leaderboard/review/squad/submit,
  notify-friend-request/accepted) had the legacy origin `https://stash.astraai.co.uk`
  removed in @1248c9a4 (8/21) but were never redeployed. **Deployed 8/27 from the clean
  worktree** (so no uncommitted `_shared` could ride along) and verified behaviourally:
  legacy origin REJECTED on all 7, `stashai.co.uk` + `www.` still allowed, unauth POST
  still 401. All 7 are `verify_jwt = true` in config.toml, so the declaration gotcha
  didn't apply. `44d3f7dd` (the domain cutover) was already live — it predates the deploy
  by 12 min, which is why only the 8/21 commit was outstanding.
- **ALSO DEPLOYED 8/27**: invite-preview, promo-announce, whisper-stt, tts-stream,
  notify-family-limits — each dependency-checked first (voice RPC arg lists matched live;
  family migration already applied; all boot, no 5xx). Two live-behaviour notes:
  `notify-family-limits` is cron-active `20 * * * *` so its new 80% member nudge started
  firing that hour, and **`promo-announce` is now ARMED** — it has no cron so nothing fired,
  but its fresh `ANNOUNCE_ID` (`all_pro_extended_sep2026`) means the next manual invoke
  broadcasts "unlocked until 30 September" to all users. Live copy had been stale (31 Aug).
- **`resend-webhook` was a FALSE POSITIVE — nothing to deploy.** Its Svix `decodeSecret`
  fix (@4c11de8f) is byte-identical live; the v7 deploy landed 81s BEFORE the commit. Its
  `email_suppressions` table is live with a PK and real suppression rows, so the
  migrations-first worry was already satisfied. Do not "fix" it.
- **NOTHING IS STALE NOW.** Every repo-backed function was confirmed in sync by
  download+diff; all 12 deployed today verified byte-identical afterwards. The only file
  that legitimately differs from live is `gemini-proxy` (the other session's uncommitted
  work) — must NOT be deployed.
- **Audit method**: timestamps give false positives 3 ways — `functions list` is UTC vs
  `%cI` is +01:00; the normal flow is deploy-then-commit; and some commits *port live
  sources back into the repo* (`d683add2`, `fe7536aa`). The definitive check is
  `supabase functions download <slug>` into a scratch dir, then `diff`. That also guards
  the real hazard of a blind redeploy: if the repo copy were BEHIND live, deploying would
  silently wipe a production hotfix.

## Next step (updated 2026-08-27 afternoon — follow-up session)

1. ~~Delete live `process-csv` edge fn~~ **DONE** (`supabase functions delete`, verified gone).
2. ~~/i18n-sweep~~ **DONE** — `constants/i18n/feedbackStrings.ts` (112 keys × 7 langs = 784
   entries, merged as step 13 in autoStrings.ts). Also overrode the pre-existing WRONG
   "Stretch / day" translations (they read "stretch goal"; stretch mode = make money last).
   Human-review flagged: age/Terms consent copy, Pro-subscription error, overdraft +
   accommodation + line-down reveal copy (money guidance), all 7 langs.
3. ~~stashai://confirm-email redirect URL~~ **DONE** (via Chrome + dashboard, verified in the
   allow-list). DISCOVERY: `stashai://reset-password` was NEVER on the list (only
   auth-callback was) — yet forgot-password.tsx sends `redirectTo: 'stashai://reset-password'`,
   so the magic-link reset path fell back to the Site URL. **Also FIXED in session 3** —
   both URLs are now on the allow-list (3 total with auth-callback), verified on the page.
4. ~~EAS build blocked on the voice/chat session~~ **WORKED AROUND in session 3** — building
   from a clean detached worktree sidesteps the dirty tree entirely; see the session-3
   section above for the prepared path and the one command. (check:env production is GREEN —
   the PostHog/affiliate vars got fixed; next build = first with working analytics.)
5. Fresh-install E2E still pending: signup step's new layout, confirm-email link round-trip
   (needs step 3 first), AddCashReveal animation. Metro :8081 currently serves the
   STASH_AI-v2 worktree (feat/whats-new-carousel) — sim verification from -main needs that
   session to finish or a separate Metro.

## Decisions made (don't re-ask)

- STS hero: **lead "one number" direction** chosen (Options B/C on the canvas rejected).
- Identity: **name only** moves pre-auth; username stays post-auth (set_username 7-day cooldown).
- Statement import: stays **post-auth** (authed edge fn); no anonymous scan path.
- Score tease shows **no digits** — real score comes from the statement scan.
- User said "go ahead"/"keep going" ⇒ standing approval for the batch sequence + prod steps
  I could do myself (migrations applied, edge fns deployed). Push-to-main is expected per
  `feedback_autopush_main_after_fixes`.

## Live gotchas found this session

- **Fabric `adjustsFontSizeToFit` collapses text to a speck inside a paged ScrollView** even
  with the fixed-height-wrapper + keyed-Text workaround. Account pages in BalanceHeader use a
  fixed 34px instead. Bit twice — do not "restore" auto-fit there.
- Pre-auth onboarding is walkable on a **signed-in** sim via
  `xcrun simctl openurl booted stashai://onboarding` — the completed-user guard exits cleanly
  at the wall and writes nothing. Cheapest way to verify flow changes.
- The dev-client sim needs a panel grant Claude can't click; a fresh clone sim is a dead end
  for verification. Use the already-attached sim + deep links instead.
- `truelayer_tokens` (legacy plaintext table) does **not exist** on live — no drop needed.
- Working tree still holds **another session's** uncommitted voice/chat batch
  (`app/assistant/[id].tsx`, `gemini-proxy/index.ts`, `lib/gemini_v2.ts`, AIWhisper, tax chats,
  `voiceUxHelpers.test.ts`, `geminiProxyResponseStyle.test.ts`). **Do not commit or deploy
  gemini-proxy** until that session lands — deploying ships their half-done work.

## Verification status

- Gate: tsc / lint / jest green (3614 tests) at every batch boundary.
- Sim-verified: bank-name sheet E2E + label swap + relaunch persistence; goal card centering;
  new STS hero (total + account pages, swipe, zero-state); pots folding (pager 5→2 pages);
  onboarding pre-auth walk incl. score tease; import home restyle.
- Prod-verified: TrueLayer probe returns 401 anonymously; `has_table_privilege` confirms
  bank_connections writes revoked; `wallet_display_name` column live.
- NOT verified: signup step visuals, confirm-email link round-trip, AddCashReveal animation,
  Solon chooser sheet (test account had no flags), import analysing/results states (need a real scan).

Note: `.claude/HANDOFF.md` is **not** gitignored. Previous Summer Challenge handoff archived to
`.claude/HANDOFF-summer-challenge-2026-08-15.md` (memory still references it).
