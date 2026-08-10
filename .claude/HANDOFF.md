# Handoff — 2026-08-08

## Task state: DONE, pushed
7-item feature/bug batch from `/idea` → `/build` fully shipped to `origin/main` at `82cb14d1` (6 commits, rebased cleanly onto a concurrent PR #48 merge). Full detail in memory: `project_batch7_2026-08-08.md` (indexed in MEMORY.md under "Active now").

Commits: `6fba8e10` i18n → `c68a3202` splitbill partial payments/IOU → `1e1e2bee` debt payoff plan → `be59d73c` personal-details → `1fddec2f` reset-password HTTPS fallback → `82cb14d1` Atlas (grounded recs + Roast Me + coach-mark).

Gate: tsc clean, lint clean, jest 172/2619 green, sim-verified (roast flow, coach-mark, personal-details, profile email, payoff plan live against prod), one opus adversarial review round (2 blockers + 8 should-fixes, all fixed and re-verified).

## ✅ Resolved — background task task_24af1ee1
Confirmed: this was the remote session behind **PR #48** (`claude/happy-bartik-0363e2`, merged `9d035ca5` at 15:40:58), which fixed `DebtPlanner.tsx` reading nonexistent API fields (the same mock-data bug U1 flagged). Its own PR body noted the component "is not currently mounted by any screen." This batch's rebase (commit `1e1e2bee`) deleted `DebtPlanner.tsx` entirely and replaced it with `DebtPayoffPlan.tsx` wired into `DebtsAllModal`. No conflict, nothing to close — PR #48 merged clean and the file it touched no longer exists by design.

## Pending user actions (ordered, none auto-fired per DB safety)
1. Apply migration `20260808120000_split_partial_payments.sql`
2. Redeploy (after #1): splitbill-mark-paid, splitbill-submit-proof, splitbill-respond, truelayer-pis-status, truelayer-pis-webhook
3. Redeploy (anytime): gemini-proxy, calculate-debt-payoff
4. Supabase email template: add link line back for reset-password (code staged in this session's chat history) — **live users' reset is a dead end until this or EAS ships**
5. Vercel deploy marketing-site (reset-password.html + AASA)
6. After #5: allow-list `https://stash.astraai.co.uk/reset-password` in Supabase Auth, flip `redirectTo` in `app/(auth)/forgot-password.tsx` (2 call sites), update `__tests__/forgotPasswordOtp.test.tsx:72,242`
7. EAS build (ships every client half; Android needs it for the new intentFilter)

## Verification not yet run
- No physical-device test of the universal link (`xcrun simctl openurl` against the deployed https URL) — needs step 5 done first.
- Migration not applied anywhere, including staging.

## Not committed
`.claude/launch.json`, `.claude/settings.local.json` (local config, pre-existing modified state, unrelated to this batch) — left as-is, not this session's concern.
