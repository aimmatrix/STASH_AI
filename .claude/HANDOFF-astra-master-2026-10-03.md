# Master prompt for Astra — STASH AI, state at 3 Oct 2026

You are picking up STASH AI work. Read this whole file first. Supabase project: `inilmwnucqhxdnznlidt` (eu-north-1). North star: £5K RevenueCat MRR by 31 Dec 2026 (1,000 users = floor). Judge every task by installs, conversion, ARPU.

## Project rules (non-negotiable)
- Before any OTA work read `docs/deploy/ota-safety.md`. Only `npm run ota:prepare` / `npm run ota:publish`; never bare `eas update`; never bypass a failed gate. Preparing a fix does NOT authorise publishing it to production.
- Before UI work read `docs/design/PRINCIPLES.md` (child-usable, one primary action, delete before add).
- NEVER run `supabase db push` (221 local migrations have no remote row). Check the live DB by migration name.
- Never auto-commit or deploy without the owner's go. Never run a send/deploy "to see what happens". Dry-run first.
- `git diff package.json` after any delegated build (subagents silently bump deps).
- Read code truth from `git show origin/main:<path>`, not the STASH_AI-main working tree (it can be far behind). Run `lsof -a -p <metro> -d cwd` before git ops in `.claude/worktrees`.
- Do not touch `revenuecat-webhook` (v56) mid creator-test. Payer/MRR truth = RevenueCat only, never DB `is_pro`.

## What is LIVE (done 3 Oct, do not redo)
- `analyze-bank-statement` v73 (CSV subscription gate: rent/TfL/groceries no longer listed as subs). Deployed from `../STASH_AI-site-live` (branch `site/web-audit-live`). Smoke passed: CSV deterministic path, 8 subs = £172.24/mo, Gemini path OK, CORS OK, `web_audit:null`.
- Email senders deployed from `../STASH_AI-email-throttle` @5ae78498: `tips-announce-email` v15, `promo-announce-email` v24, `review-ask-email` v10. Pacing: max 2 sends / 1000 ms per invocation. They also pick up the newer shared helper: `email_confirmed_at` gate, 7-day marketing cap + 30-day campaign cap, new layout, UTM tags. Dry run: 306 users / 281 with email (tips, promo); review-ask 55 recipients.
- Memory note saved: `project_deploy_bankstmt_email_throttle_2026-10-03.md`.

## Facts that bite
- Invoking cron functions: call from SQL with `net.http_post(..., headers := jsonb_build_object('Authorization', public.cron_bearer('<fn>')))`. `cron_bearer()` ALREADY returns the `Bearer ` prefix (a doubled prefix gives 401). The secret never leaves the DB. Read the result from `net._http_response`.
- Each sender has an `already_sent` broadcast guard (needs `force`). `only_user_id` previews skip it, delete only that user's own touch row, and never write the broadcast log.
- Owner test account: `matrixm.u123@gmail.com`, user id `9dd6c1e2-a756-40f2-9029-095690f49cf9`. It received marketing mail on 27 Sep, so the 7-day cap blocks previews until 14:05 UTC 4 Oct.
- The Codex `smoke.py` at `~/.codex/visualizations/2026/10/03/01a101cd-bce5-75b3-862f-586c24c2508a/bank-statement-deploy/smoke.py` has two verifier bugs: regex `tfl` matches "Netflix" (use `\btfl\b`); `closing_balance` is a dict `{amount,date}`, not a number. A fixed copy: scratchpad `smoke.py`.
- Claude's auto-mode classifier blocks some prod deploys and settings edits. Do not work around a denial; stop and ask the owner.

## TASKS (in order; stop and ask at every "OWNER GATE")

### 1. Review-ask preview (on/after 14:05 UTC 4 Oct)
Run `review-ask-email` with `{"only_user_id":"9dd6c1e2-a756-40f2-9029-095690f49cf9"}` via the SQL invoker. Expect `{"results":{"sent":1},"preview":true}`, not `capped`. Then confirm in the owner's inbox: layout, dark mode, CTA opens App Store review screen, UTM tags, provider-message id in the send log. Report back.

### 2. Tips email
Commit `022004e4` on `../STASH_AI-email-throttle` removes the expired "free Pro until 30 September" framing (subject now "Three things in Stash you might have missed"). It is NOT pushed or deployed (live is v15 with old copy).
- Verify each of the 3 tips is usable by free users and exists in the build most users run (2.2.6 vs 2.3.0).
- Run `npm run test` from a full checkout (the worktree has no node_modules; tests so far untested for this change).
- OWNER GATE: whether to redeploy and re-send at all. The tips email already went out 9 Sep; `lifecycle_messages` dedupes, so only newer signups would get it.

### 3. Promo email — RETIRED
Do nothing. `promo-announce-email` copy is stale ("free through 30 September" + giveaway teaser). Its dedupe log blocks a re-send. Never invoke it.

### 4. Push the site branch
`site/web-audit-live` has two local unpushed commits (`4b31208a`, `8fd67e7a`). It is a superset of `release/2.3.1-all`, so merge it together with the 2.3.1 release. OWNER GATE: push/merge.

### 5. 2.3.1 release (build 143 from `release/2.3.1-all`)
- ASC release is manual (needs the owner's Apple ID + 2FA).
- `cashflow-summary` must be deployed AT release (not before).
- OWNER GATE: submit/release.

### 6. `web_audits` migration — HELD
Apply only after 2.3.1 is live AND the race fix is in. Check by migration NAME, never `db push`. OWNER GATE.

### 7. STS day-plans / plan card (`../STASH_AI-sts-plans`, branch `feat/sts-day-plans`)
6 local commits, unpushed. Order is owner-run: migration -> gemini-proxy -> OTA (runtime 2.3.1 only, after release). Open issues before shipping: the "Before rent and bills" support line is no longer rendered (high); misleading shortfall copy; no simulator proof since the fixes. Fix those, get simulator proof, then ask. OWNER GATE for commit/push/OTA.

### 8. Housekeeping
- Email open/click tracking: check `resend-webhook` (v23) is the current build and Resend event toggles are on. Report only.
- Clean the anonymous test sessions created by smoke runs (due by 31 Oct): list them first, show the owner, delete only after a go.
- Permission rules (git add/commit/status/diff/log, smoke.py path) were NOT added to `.claude/settings.local.json` (classifier blocked it). Leave unless the owner adds them.

## Reporting
For each task: what you ran, what you saw (paste the response/status), what is still open. If a gate fails, say so with the output. Do not claim a deploy, send or fix you did not verify.
