# Safe-to-spend + Strategic Audit — audit 2026-09-29

Base: origin/main df8ef8cd. Branch: `fix/safe-to-spend-audit-2026-09-29`.
Method: three read-only audits (engine math, every consumer surface, Strategic
Audit + monthly review), scenario tests under TZ=Europe/London, prod counts via
read-only SQL (284 profiles).

Prod context: 204 monthly / 52 irregular / 21 weekly / 7 bi-weekly payers;
66 users with pay_day 1 or ≥26 (DST window); 72 wallets at exactly £0;
23 dated goals; 18 working-days-only; 13 bank-linked; 163/190 stored
next_payday values are in the past (harmless — the engine rolls them forward);
258 of 266 users lose promo Pro on 1 Oct (→ they all hit the audit upgrade card).

Status column: FIX = in this branch, PARK = documented, not done now.

## A. Daily safe-to-spend — engine math

| # | Sev | Finding | Where | Status |
|---|-----|---------|-------|--------|
| A1 | P1 | DST autumn off-by-one: `Math.ceil(ms/86400000)` counts a 25-hour day as 2 days. Any cycle spanning 25 Oct 2026 shows ~1/N too little all cycle, then jumps up ~30% on 26 Oct. Already live today (pay_day 28 on 29 Sep → 30 days, true 29). | utils/payCycle.ts daysUntilPayday, utils/paydayLogic.ts daysUntil, hooks/useDashboardData.ts:~1016 | FIX |
| A2 | P1 | Goal reserve is a per-day haircut, never taken from the cycle pool: unspent reserve rolls forward, headline rises through the cycle (£20 → £61 on day 30), nothing is actually held back; funding a goal RAISES the headline; the reserve vanishes on the due date even if unfunded. | lib/safeToSpend.ts:655-696, lib/goalReserve.ts | FIX |
| A3 | P1 | working_days_only + month-end payday on a weekend: payday shifts to next month, and on the day between, the cycle resets early (future cycleStart, old-cycle spend forgotten). | utils/payCycle.ts:135-169 | FIX |
| A4 | P1 | Manual wallet at exactly £0 (no linked account) → cash treated as "unknown" → headline jumps from ~£0 to the full budget pace. | lib/safeToSpend.ts:782 | FIX |
| A5 | P2 | Monthly next_payday far in the future or disagreeing with pay_day → future cycleStart / double-counted cycle. | utils/payCycle.ts:135-169 | FIX (clamp) |
| A6 | P3 | Weekly anchor more than one step ahead → one week's budget spread over 3 weeks. | utils/payCycle.ts:108-133 | FIX |
| A7 | P2 | Refunds / split-bill settlements never net against spend. | lib/safeToSpend.ts:515 | PARK (product semantics: which positives are refunds) |
| A8 | P2 | budget 0 + income set + no cash → £0; budget ≫ income uncapped. | lib/safeToSpend.ts:537-630 | PARK (UX zero-state covers the £0 case) |
| A9 | P2 | Overdraft users see £0 all cycle. | deriveLiquidCash | PARK (showing overdraft as "safe" is wrong; needs an explicit state) |
| A10 | P3 | Stale-sub 120-iteration guard, transient sub double-count, stretch-mode decay, last-day spike. | — | PARK |
| A11 | P2 | Card-issuer DDs (Barclaycard/Amex…) counted as spend when the card is also linked. | lib/transactionFilters.ts | PARK (13 linked users) |

Correct as designed (verified): payday-today rollover, payday tomorrow, pay_day 29–31
clamping, weekly/bi-weekly stale roll-forward, bills due ON payday excluded,
charge-day smoothing, BST midnight bucketing, weekly ÷4.333 proration, float noise.

## B. Daily safe-to-spend — surfaces

| # | Sev | Finding | Where | Status |
|---|-----|---------|-------|--------|
| B1 | P0 | Every non-dashboard consumer selects `amount, category, created_at, currency_code, bank_account_id` only — drops merchant/description/exclude_from_budget. Excluded rows and card repayments count as spend, charge-day smoothing is lost. Atlas/Solon/Money Profile/export quote a lower figure than the hero. | app/assistant/[id].tsx:1197, lib/atlasContext.ts:426, lib/solon/loadSpendContext.ts:78, lib/moneyFormPulseLoader.ts, components/ExportModal.tsx:123, hooks/useChatContext.ts:387 (dead) | FIX (shared loader + guard test) |
| B2 | P0 | Solon + Money Profile pulse omit `liquidCash` → no cash cap (can be 10× the hero). goals/new reachability verdict built on it. | lib/solon/loadSpendContext.ts:96, lib/moneyFormPulseLoader.ts | FIX |
| B3 | P1 | Affordability card: pool = safeToSpend (what's LEFT today) × days; £0 left flips to a rosier wallet fallback. | lib/affordability.ts:88, app/assistant/[id].tsx:2546 | FIX |
| B4 | P1 | Home-screen widget never rolls at midnight (shows yesterday's "left today" up to 48h). | lib/widgetSnapshot.ts, targets/widget/index.swift | FIX (JS dayKey = OTA; Swift = native build) |
| B5 | P1 | Widget writes `sts.safeToSpend` while the hero uses the runway figure when a runway is active. | hooks/useDashboardData.ts:~987 | FIX |
| B6 | P1 | Zero state: no budget / spent out / no cash all show a bare £0.00 with no reason or next step. | components/BalanceHeader.tsx | FIX |
| B7 | P2 | Trend arrow compares today (cash cap + goal reserve) with yesterday (neither) → permanent red arrow for goal users. | hooks/useDashboardData.ts:1019-1035 | FIX |
| B8 | P2 | Goal / subscription writes don't invalidate the dashboard; no refresh on app foreground / day change. | goals, subscriptions, useDashboardData | FIX |
| B9 | P2 | Runway card "Left to spend" row is pre-bill-reserve; headline is post. Doesn't add up. | components/RunwayWidget.tsx:277 | FIX |
| B10 | P2 | cashflow-summary re-implements the figure (income-based, UTC, looser filters) — feeds summer bands, not the hero. | supabase/functions/cashflow-summary | PARK |
| B11 | P2 | notify-runway-daily has no hour gate/dedupe (flag is OFF). Must not be flipped as-is. | supabase/functions/notify-runway-daily | PARK (flag off) |
| B12 | P3 | Untranslated: 'Allowance unavailable', 'Pull down to retry', template-literal a11y labels, split "of £X/day" caption. | components/BalanceHeader.tsx | FIX |

## C. Strategic Audit (app/(tabs)/audit.tsx)

| # | Sev | Finding | Where | Status |
|---|-----|---------|-------|--------|
| C1 | P0 | Free users get no audit (`ai_insights` is Pro-only on the server) but the card promises "Free users get a monthly Strategic Audit"; its only button opens Atlas, not the paywall. Hits ~258 users from 1 Oct. | audit.tsx:59-67, gemini-proxy PRO_ACTIONS | OWNER DECISION |
| C2 | P0 | Model is fed pot moves, balance Adjustments, card repayments, foreign rows as "spend" (no isCountableSpend / isForeignLinkedTxn). | audit.tsx:184-204 | FIX |
| C3 | P0 | Health score is invented by the LLM (temp 0.4), un-validated, and it feeds the widget + trial push. | gemini-proxy ai_insights, lib/gemini_v2.ts | FIX (deterministic score in code; prompt change prepared, not deployed) |
| C4 | P1 | Cache key includes last tx id → new LLM call + new score on every logged expense. | audit.tsx:210 | FIX (month + currency + user) |
| C5 | P1 | Currency frozen in a stale focus-effect closure. | audit.tsx:297-303 | FIX |
| C6 | P1 | Any error shows "Thinking… Atlas is analyzing" forever; no Try again; no minimum-data guard; empty state blank. | lib/gemini_v2.ts:~590, AIAuditCarousel:169 | FIX |
| C7 | P1 | Balance fed to the model = manual wallet only (bank-linked user with £0 wallet looks broke); no income/budget/goals/subs. | audit.tsx:132 | FIX (facts) |
| C8 | P2 | Score + audit cache not user-scoped / not cleared on sign-out (shared device leak). | audit.tsx, LAST_HEALTH_SCORE_KEY | FIX |
| C9 | P2 | `summary.includes('pro')` matches "improve"; `pot\b` matches "spot"; UTC dates sent to the model. | audit.tsx:259, lib/insightActions.ts | FIX |
| C10 | P1 | inactive_21d push promises findings, lapsed free user lands on the upgrade card. | supabase/functions/_shared/lifecycleTouches.ts | FOLLOWS C1 |
| C11 | P3 | Untranslated strings (Act now, Stash Pro required, Fragile, At Risk, payday banner template literal…). | audit.tsx | FIX |
| C12 | — | MonthlyReviewCardNew is retired (widget hidden); caches errors for a month, savings = net×0.8. | components/MonthlyReviewCardNew.tsx | PARK (not shown) |

## Owner decisions (2026-09-29)
- Free users: ONE free Strategic Audit per account, ever, behind "Are you sure you want to use your free audit now?". Score is always free (computed in code); the written audit is Pro, or the one free try.
- Weekend paydays (working_days_only): the PRECEDING working day (Friday), UK payroll convention.

## Adversarial review (codex, 3 passes)
- Pass 1 (5 findings, all fixed): payday double-credit in lib/paydayTrigger.ts after the Friday-shift change; cash-side goal hold melting as cash is spent; lost free audit on a dropped response; validator accepting "£42k" vs £42; refunded fallback saved as final.
- Pass 2 (4 findings, all fixed): affordability pool losing today's overspend (client + server purchaseCheck); no UI to resume an abandoned free audit; free-audit persistence failure swallowed; audit facts ignoring an active Runway.
- Pass 3 (3 findings, fixed AFTER the final pass, not re-reviewed): wallet fallback bypassing goal holds; server overspend counting tracked bills; restored free audit showing today's date.

## Release order (nothing applied, deployed or published)
1. Apply migration `free_audit_try` (supabase/migrations/20260929120000_free_audit_try.sql) by NAME via MCP — never `supabase db push`. Run its PGlite smoke first (header).
2. Deploy gemini-proxy (ai_insights free try + facts prompt + validator; purchaseCheck overspend) and cashflow-summary (payday/DST parity).
   Verify after 1: `get_free_tries()` returns 3 columns from an authenticated session.
   Verify after 2: gemini-proxy has ~200 new Deno lines never type-checked (no deno locally) — immediately smoke one Atlas chat, one Pro audit, one free-audit flow; a module-load error would take down every AI action. cashflow-summary is only partly aligned (payday/DST ported; nominalMonthOf and the cycle goal hold are not).
3. OTA via `npm run ota:prepare` / `npm run ota:publish` per docs/deploy/ota-safety.md, from a merged main (other prepared-not-published OTA candidates exist — consolidate). app.json version = 2.3.0 = live store version (checked 2026-09-29). Everything app-side is JS except the widget.
4. The widget's midnight rollover (targets/widget/index.swift) needs a native build; the OTA'd JS adds `dayKey`, which old widget binaries ignore.
Old app builds are unaffected by 1–2 (they never send use_free_audit/facts).

## Parked (not done in this branch)
- A7 refunds netting, A8 budget≫income, A9 overdraft state, A10 stretch decay / last-day spike, A11 card-issuer DDs, B10/B11 cashflow-summary + notify-runway-daily, C12 MonthlyReviewCardNew (retired).
- inactive_21d lifecycle push still targets the audit tab for lapsed free users (lands on the free-audit offer if unused, else the upgrade card).
- hooks/useDashboardData.ts still builds engine inputs itself rather than via buildSafeToSpendInputs (guard test pins parity; merging them is the durable fix).
- Five more DST-fragile `Math.ceil(ms/86400000)` day counts outside the safe-to-spend path: app/obligations.tsx:137, components/SubscriptionCarousel.tsx:56, lib/subscriptionRows.ts:62, lib/goalEvents.ts:159, app/(tabs)/goals/[id].tsx:139.
- lib/proFeatures.ts Pro bullet text changed while paywall experiment expb3c1743cdc runs (same text in both arms).

## Stress testing (2026-09-29, after the review loop)
Five stress testers, then a fix round, then four verifiers, then a fix round, then final verifiers.
- Engine: ~30k random scenarios per timezone (London / New York / UTC) + full-cycle simulations. Core invariants hold (flat when spending the headline, goal hold survives to payday, breakdown reconciles to the minor unit, monotonic).
- Payday: independent-oracle simulation, ~1.5M app opens per run × 4 zones × fresh/stale screens × DB states. Post-migration: 0 wrong credits (origin/main: ~800 per run).
- Free audit: ~14k–21k SQL state-machine sequences in PGlite; ≤1 completed audit per user always; validator 0% invented-figure survival, 0% false-reject across 11 currencies and 10 language number formats.
- Real prod data replay (read-only, 284 users, 29 Sep → 5 Nov): users shown >3× their normal daily pace 96 → 0 (max 1.95×); users shown ≥100% of monthly budget as "today" 12 → 0; no NaN/negative; every £0 has a reason.

Owner decision (29 Sep): when nothing is logged, assume the usual pace. Implemented as: days with no user-logged spend in the lead-in, or in a quiet run of ≥3 days, count at the usual pace (lib/unloggedDays.ts); auto-billed/tracked charges never count as logging; manual-cash-only users get the same on the cash side. The breakdown sheet shows "Days you didn't log are counted at your usual pace".

## Release order (UPDATED — supersedes the list above)
1. Apply BOTH migrations by name, each in one transaction: `free_audit_try` (20260929120000) and `profiles_last_credited_payday` (20260929180000). Apply BEFORE the OTA — the app has fallbacks, but the credited-payday marker is what makes salary crediting fully safe.
2. Deploy gemini-proxy (audit free try, facts prompt, validator, purchaseCheck) and cashflow-summary (pay-cycle parity); smoke Atlas chat + one Pro audit + one free audit immediately (Deno code not type-checked locally).
3. OTA from a merged main (app.json 2.3.0 = live store). Widget midnight + Gregorian dayKey need a native build.
4. Duplicate salary credits already in prod (pre-existing bug, now fixed): see duplicate-payday-credits.md — correction is an owner decision.

## Deploy log (2026-09-30)
- APPLIED: free_audit_try (prod version 20260930000500) and profiles_last_credited_payday (20260930000517); PGlite smoke 35/35 first; post-checks match the file headers; `notify pgrst, 'reload schema'`; no postgres errors / edge 5xx afterwards. Safe for current app builds (get_free_tries read by column name; new profiles column nullable, unused by old builds).
- NOT DEPLOYED (deliberately): gemini-proxy and cashflow-summary. Live gemini-proxy is OLDER than origin/main (4a139e88): origin/main's atlasPrompt/atlasIntent/auth.ts (code-help routing, scope rules, Solon lifetime free call, app knowledge WITHOUT the Friends tab/Challenges) were never deployed. This branch's gemini-proxy builds on them, so deploying it now would also ship Atlas app-knowledge that contradicts the current app (which still shows Friends/Challenges) until the held OTA ships. Neither function has user-visible benefit before the OTA. Deploy both together with the OTA, from origin/main + this branch's 4 server files (supabase/functions/gemini-proxy/index.ts, _shared/auditFacts.ts, _shared/purchaseCheck.ts, cashflow-summary/index.ts), then smoke Atlas chat + one Pro audit + one free audit immediately.
- Remaining order: (commit/merge this branch) → deploy gemini-proxy + cashflow-summary → OTA.
- COORDINATION (30 Sep): the "Solon tone customization" session is deploying gemini-proxy tonight on top of LIVE v171 (Atlas-concise prompt + Solon "Roast me"; migration profiles_coach_intensity_roast 20260930000748). When deploying this branch's gemini-proxy: download the LIVE function at that time and layer ONLY this branch's delta onto it (last deploy wins — never deploy from origin/main or this tree as-is). In ai_insights, keep their getProfileCoachLevel() (stored 'roast' → 'direct').
