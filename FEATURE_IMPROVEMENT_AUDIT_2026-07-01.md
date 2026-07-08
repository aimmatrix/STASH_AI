# Feature Improvement Audit — 2026-07-01

Full-codebase review of every feature shipped in v2 and since v2 launch (2026-05-08 → 2.0.7/86 + the unshipped `feat/affordability-split-receipt` branch). 8 parallel review agents, read-only. **Nothing here has been fixed — findings only.**

Areas verified healthy are listed at the bottom so they don't get re-audited.

---

## P0 — Blockers (fix before the next EAS build / deploy)

### 1. Split-bill: deployed `splitbill-mark-paid` has forked from the repo
The **deployed v14** (live since 2026-05-13) writes creditor/payer `transactions` rows (`external_id: split:<pid>:creator|:payer`), bumps wallet balances, and excludes `is_self` rows from `owed_to_me` completion — **none of that code is in any git commit** (deployed from an uncommitted tree). The repo version instead has the `amount_paid_local` fix the deployed one lacks. The client depends on the deployed behavior (rollback logic in `app/split-bill/[id].tsx:211-244, 327-359` deletes those `split:*` transactions).
- Redeploying from this repo silently deletes the wallet/ledger bookkeeping. Not redeploying leaves `amount_paid_local` always 0.
- **Change:** reconstruct deployed v14 logic into the repo file (union of both), commit, then redeploy. Add a functions-parity check to the release process (same class as the known migration-divergence gotcha).

### 2. Free Solon call: fix is correct but uncommitted + undeployed — prod still 402s
The working-tree changes (`_shared/auth.ts` `requireSolonVoiceAccess`, `whisper-stt`, `tts-stream`, `lib/voice/*`, `lib/solonCall.ts` `voice_call:true` flag) correctly fix the market-readiness blocker; constants match `consume_solon_call` exactly. Live `whisper-stt` v8 / `tts-stream` v8 still call `requireProUser` unconditionally — every free user's advertised free call dies on the first utterance.
- **Change:** commit + deploy the two edge functions (safe ahead of the client — old clients omit the flag), then ship the EAS build.
- **Close in the same change:** the eligible-unclaimed branch (`auth.ts:270-274`) grants 7 days of unmetered STT/TTS without ever consuming the free call — call `consume_solon_call` from the first STT request (collapses exposure to the 30-min grant).

### 3. Scan→subscription reconcile: writes into an auto-billing engine that double-charges
`processSubscriptionBilling` creates transactions AND deducts the wallet on its own. Two paths feed it bad data:
- **Past `next_billing_date`:** `addSubscriptionFromScan`/`fixSubscriptionDate` (`lib/scanSubscriptionActions.ts:60-62, 88-93`) set `next_billing_date = charge date + 1 cycle`; a charge scanned >1 cycle old yields a date in the past → instant duplicate auto-bill + wallet deduction on next app open. **Change:** loop `getNextCycleDate` until strictly future.
- **Merchant-match asymmetry:** reconcile matches by normalized containment ("Netflix.com" ↔ "Netflix") but `advanceSubscriptionIfMatch` requires exact equality → classified "match", never advanced, auto-bill duplicates the scanned row on the due date. **Change:** reuse `findMatchingSubscription` in the advance step.

### 4. Goals: legacy `addSavings` corrupts wallet/goal math today
`hooks/useGoals.ts:236-304` — used by the dashboard hero top-up (`index.tsx:920`) and goals-tab quick-add chips. Three bugs: transaction insert omits `type` (balance trigger no-ops → goal inflates, wallet never debits); no `goal_contributions` row (invisible to withdraw/undo/history → "insufficient_available" on money the goal visibly holds); `.eq('user_id')` makes it silently no-op on shared goals (and the dashboard `topGoal` fallback can pick a shared goal → hero button does nothing, no error).
- **Change:** delete `addSavings`; route through `saveToGoal` / `add_shared_goal_contribution`; alert on failure.

### 5. Currency stamp fix misses the GoalBottomSheet path
The uncommitted `goals/new.tsx` fix stamps `currency_code`, but `components/GoalBottomSheet.tsx:77-98` (used by the Atlas affordability save-plan prefill and `two.tsx`) still doesn't — every non-GBP user's "Save for X" goal gets mislabelled GBP. One-line addition **before committing this branch**.

### 6. Parked scan-credit leaked into the working tree
Untracked `lib/scanCredit.ts` + `supabase/migrations/20260626000000_scan_free_credit.sql`. Imported nowhere (safe today), but the migration is one `db push` / bulk `git add` away from shipping a half-built gate against a prod DB missing the column+RPC. **Change:** delete both from the working tree (preserved in `stash@{0}`).

---

## P1 — High (user-visible money/conversion bugs)

### Atlas / chat
- **Free-chat counter double-decrements** — `app/assistant/[id].tsx:1798` AND `:1712-1713` both decrement per send → free users are hard-blocked one message early (their real 5th message is unusable; the "last free message" modal is unreachable). **Fix: delete the decrement at :1713.** The single cheapest paywall-adjacent fix in the repo.
- **Failed/offline send loses the typed message** — composer clears before anything is persisted (`:1424`); user bubble only renders after DB insert succeeds; no retry. Timeout errors ARE persisted as permanent chat clutter while fallback errors aren't (inconsistent, `:1743` vs `:1525-1540`). **Change:** optimistic insert + keep text in composer on failure + local-only error bubbles.
- **Capped users told "circuits running hot" instead of a paywall** — server 429 `atlas_quota_exceeded` is mapped to generic RATE_LIMIT (`lib/gemini_v2.ts:83-88`) → "give me a moment" (a lie — resets in 24h) and no `atlas_limit` paywall trigger. **Change:** branch on the server message → paywall path.
- **Group chat persists raw errors + one member's quota upsell as messages visible to all** (`app/goal-chat/[id].tsx:472-477, 393-397`). **Change:** local ephemeral banner for the summoner only; never interpolate `err.message` into chat content.

### Budgets / dashboard
- **Weekly Budgets card drops up to 6 days of spend** early in a month — transaction fetch starts at `min(startOfMonth, cycleStart)` but the Monday week can start before both (`hooks/useDashboardData.ts:293-296` vs `:635-654`). **Fix:** include `getWeekWindow(now).start` in the min.
- **Rebalance card re-warrants itself forever** — it receives Savings-less `currentBudgets` (`index.tsx:1493` ← `useDashboardData.ts:665-679` filters Savings), so the full proposed Savings amount always counts as a "material change", including right after the user applies the proposal. Only the 30-day snooze masks it. **Fix:** pass canonical limits including Savings.
- **Safe-to-spend diverges between dashboard and Atlas for linked-account users** — dashboard shows balance÷days (`useDashboardData.ts:536-559`); Atlas/Solon quote `deriveSafeToSpend` (budget-based). E.g. £84/day vs "£12 left today". **Change:** one number on both surfaces (product decision on which).
- **Manual-card transactions: edit/delete never adjusts the card balance** — `lib/transactionEdit.ts:94,128` skips all `bank_account_id` rows ("bank is authoritative") but manual cards are app-maintained via `apply_transaction_to_account`. The wallet-drift bug, reintroduced on a Pro surface. **Change:** apply delta/reversal via RPC when `is_manual`.

### Split-bill settle-up (rest of the branch)
- **OCR-verified settles skip the ledger** — `splitbill-submit-proof` updates the participant but writes no transactions/wallet (deployed mark-paid does), hard-codes `payment_method:'cash'`, and uses a different completion rule (no `is_self` exclusion). **Change:** one shared `markParticipantPaid` helper for both functions.
- **"Awaiting confirmation" dead-ends** — creditor never sees a submitted claim (no badge, no "view proof" until status=paid, no push); debtor is stuck on a static label; `proof_status='rejected'` is never set by any code. **Change:** creditor row badge with Confirm / View screenshot / Not received + pushes both ways.
- **Self-claim: "Settle up £0.00" pre-finalize; no finalized state after** — no `finalized_at`, finalize keeps status `open`, so Edit-picks/Finalize stay visible forever and claims can drift from frozen owed amounts; finalize also overwrites `amount_owed` on already-paid rows. **Change:** add `finalized_at`; gate settle before, block claims/re-finalize after.
- **`owed_to_me` creator "You" row never gets `is_self`** — `splitbill-create/index.ts:368` only honors `isSelf` in self-claim mode. Creator sees "Mark paid in cash" on their own share; paid-count off by one; marking themself paid creates an income transaction paying the creator their own money. **Change:** honor `isSelf` in all modes.

### Monetization measurement (both server-side, no client build needed)
- **`trial_converted` can never fire** — RevenueCat has no `TRIAL_CONVERTED` webhook event (conversion = `RENEWAL` + `is_trial_conversion:true`) and `revenuecat-webhook` fires zero analytics. Trial→paid, churn, and the 3-vs-7-day trial answer are all uncomputable. **Change:** ~30 lines of PostHog capture in the webhook (`trial_converted`, `subscription_expired`, `billing_issue`); handle `TRANSFER` while there (currently strands entitlement on account transfer).
- **Paywall trigger attribution discarded** — `ProStatusContext.tsx:36` throws away the `featureKey` every ProGate passes it → `paywall_viewed` with `trigger: undefined` for all gate-driven views. Can't tell which feature sells Pro. **Change:** store + pass the trigger; add `pro_gate_viewed`.

### Scanner
- **Save-failure retry double-advances billing dates** — `handled` merchants list is transient (`scan-expenses.tsx:607-611`); retry after a failed commit re-advances `next_billing_date` a second cycle (skipped reminders) and can re-insert already-inserted rows. **Change:** keep `handledMerchants` in state until success; track per-row insert success.
- **Duplicate detection misses anything older than ~14 days** — fixed 14-day fetch window (`lib/scanTransactions.ts:118-125`) vs scans accepted up to 366 days old → re-scanned old transactions double-log. **Change:** derive window from `min(scanned date) - 3d`.

---

## P2 — Medium (UX friction, correctness edges, trust)

**Solon voice**
- No server-side STT/TTS metering at all (Pro included) — daily budgets live only in client AsyncStorage; scripted trial account = unbounded OpenAI spend. Add a per-user daily counter server-side.
- Free call outliving the 30-min grant ends with "Solon voice calls are a Pro feature" and skips `maybeShowSolonValuePaywall` — the *longest* free call (strongest value moment) gets the coldest exit. Branch `hangUpFatal` on `isFreeCall`.
- No AppState/interruption handling — lock/background mid-listen sends partial clips, burns the 3-strike error ladder. Add AppState listener → behave like mute.
- Infinite no-speech re-listen loop, hot mic forever (`solon-call.tsx:247-251`) — cap at ~3 cycles → "Still there?" → auto-end.
- Free-call funnel unmeasurable: `solon_call_started/ended` lack `is_free_call`; no event when the gate denies. 

**Atlas / activation**
- First Wins "money read" credited by empty conversations (➕ creates a row before any message; back-fill checks `conversations` not `chat_history`) — inflates the session-1 activation metric.
- First Wins "Talk to Solon" row routes free-users-past-day-7 straight into a paywall from a getting-started checklist — gate on `canUseSolonCall().allowed`.
- Solon text chat shows the "Meet Atlas" intro; `atlas_message_sent` carries no `persona` — Solon engagement invisible in PostHog despite the anti-impulse pivot.
- Planner intent/goal extraction is English-regex against localized replies — planner cards dead in 7 languages. Have the server return a structured `planner_intent` field.
- Uncommitted "Adjust Budget" handoff dead-ends at the dashboard top (nothing opens EditBudgetModal; dashboard reads no params). Wire a `requestBudgetModalOpen()` dashboard event **before committing**.
- 20s client timeout races the server — quota consumed, reply dropped. Raise to 30s + reconcile `atlasRemaining` after errors.

**Budgets / audit tab**
- Weekly totals count pot locks/goal contributions/adjustments as spend (raw `amount<0` instead of `isCountableSpend`, 3 sites in `useDashboardData.ts`) — corrupts pace bar + yesterday trend.
- Audit tab: free users get a doomed Gemini call + forced RC sync behind a full-screen loader on every focus (PRO_REQUIRED result never cached); Pro cache key churns on every new transaction (paid regeneration) and old keys never pruned.
- `atlasContext.ts:372-375` has the explicit-0 wallet fallback bug `lib/wallet.ts` was built to kill; audit tab (`audit.tsx:81`) drops the legacy `wallet_balance` fallback entirely — both skew Solon/audit numbers. Use `manualWalletFromProfile`.
- Weekly push uses a Sunday week; the budget card uses Monday — numbers never match; reads as a math bug. Unify on `getWeekWindow`.
- "Build from spending" divides by distinct-month count over a 90-day window → limits ~25% too tight. Divide by window length.
- Merchant-nudge opt-out never reaches the server push ("Don't show these again" → still pushed weekly); nudge state keys aren't per-user.

**Goals / pots**
- Shared-goal wallet debit falls back to the raw foreign amount on FX failure (`goals/[id].tsx:599-601`) — 10,000 JPY can debit £10,000. Fail the whole flow.
- Pot lock bypassed by deleting the pot — no lock check, no friction, no analytics on delete (`spending.tsx:431-476`).
- `returnPotFundsToWallet` is non-atomic (client-side read-then-write races the round-up sweep); pot audit rows omit `type` (should be explicit `'transfer'`).
- Round-ups never reversed on expense delete/edit; offline queue can double-insert if dequeue throws after insert.
- Personal goal screen ignores `goal.currency_code` (relabels amounts in viewer currency, no conversion) — undermines the stamp fix.
- Shared goals invisible to Atlas/Solon context and calendar (`.eq('user_id')` in `atlasContext.ts:182`, `useChatContext.ts:224`, `calendar.tsx:63`); `useAchievements.ts:48` has the inverse bug (counts other members' totals).
- No analytics on the core save-to-goal action (pots have events; goals don't). Add `goal_savings_added` / `goal_withdrawn`.

**Scanner / reconcile / BNPL / affordability**
- Keyword fallback overrides the model's explicit `isSubscription:false` and is too broad ("Sky Garden", "Virgin Atlantic" → subscription nag). Only apply when model is `undefined`; trim tokens; recompute from edited merchant.
- Reconcile sheet: no cycle picker (annual charge → monthly auto-bill), no way back to review, same-merchant duplicate in one batch loops forever on UNIQUE violation, no "skip all", `onRequestClose` is a no-op.
- Affordability: committed-bills sum ignores payday cutoff in the common path (`assistant/[id].tsx:1579-1609`) → false REDs; "wait until payday" can advise waits that still can't afford the item and promises monthly income to weekly payers.
- BNPL: penny drift on non-divisible totals; interest-override plans can show `isComplete` with `remainingAmount > 0` simultaneously.
- Scan review rows: date is plain text, not editable — a misread date can only be excluded, yet it drives duplicate matching AND the reconcile billing day.

**Growth / lifecycle**
- D7 email promises "a Pro month"; the referral grant is 14 days — in all 8 languages. Pick one source of truth.
- Lifecycle `solon` push tap bypasses the call gate (`_layout.tsx:176-184`) → 402 mid-call instead of paywall; `audit`/`atlas` targets dump to the dashboard.
- Email CTAs all point at the bare homepage, no UTM, no deep link — email clicks invisible, trial CTA max-friction.
- Win-back kill-switch footgun: enabling now would push "don't give up" to daily-active users on builds ≤85 (`days_inactive` falls back to `created_at`). Require `last_active_at IS NOT NULL` in the cohort, then flip.
- Referral attribution dies at the install boundary; share copy leads with the link, not the code. Cheap: put the code in the share message + make the onboarding field prominent.
- Rating push tap can silently no-op (iOS review-sheet quota; fallback unreachable). For the explicit push trigger, open the write-review URL directly.
- Net-worth fetchers surface raw error text instead of classifying 402 (`useNetWorth.ts:165-170`); `lib/edgeFunctions.ts:112` console.errors expected 402s.

**Split-bill (rest)**
- OCR ignores currency ($42.50 verifies a £42.50 debt), tolerates £1 underpayment, trusts client-supplied base64+path (path never validated against `<billId>/<participantId>/`).
- Cross-currency deep links send bare local numbers (PayPal reads them in the recipient's currency). Use `paypal.me/h/42.50GBP`; warn on Monzo/CashApp mismatch.
- `splitbill-respond`: a paid participant can decline → slot released with stale paid/FX state, ledger never reversed.
- Duplicate participant names silently merge itemized claims (name-keyed claim map). Reject dupes or key by ref.
- No settle analytics (creation is instrumented; the new settle funnel isn't); no debtor reminders; no-methods dead end disables "I've paid" even for in-person payment; "Mark paid in cash" lets debtors unilaterally settle, undermining the proof loop.

**Platform / i18n / misc**
- Arabic selectable but never RTL-mirrored — offered on onboarding step 1. Cheapest: filter RTL languages from pickers until an RTL pass.
- Translation dictionary already stale: edit-transaction sheet + entire scan-reconcile sheet are English in 7 languages, **heading into this EAS build**. Re-run bulk extraction pre-release; add to checklist.
- accessibilityLabels ~92% English-only (575 sites, 47 translated). One patch in the shared `Pressable.tsx` covers most.
- Zero analytics on PDF export, dashboard customization, Money Personality — three Pro surfaces unmeasurable.
- Dashboard default shows 10 of 14 widgets to day-0 users — heavy first load vs the activation constraint. Default-hide low-signal widgets for new users via layout version key.
- What's New deck is static and re-shows on any version bump — key slides per version or return `[]` for unknown versions.
- `current_account_balance` trigger has no UPDATE/DELETE handling — column drifts on every rollback/edit; zero consumers today, loaded landmine. Deprecate or fix.
- Manual-bank back fix (uncommitted): add the `canGoBack` fallback pattern before committing.
- Notification-driven weekly recap can stack on the What's New modal (one gap in the deferral system).
- Dead code: `pendingTourModeRef` + contradictory comment; Solon barge-in machinery + greeting path unused but documented as live.

---

## Verified healthy (don't re-audit)
- Budget canonicalizer: all 3 `category_budgets` writers compliant; getWeekWindow/pace math; snooze logic; insight-action routing (no dead ends, all 8 targets exist).
- Entitlement sync defense-in-depth (RC → sync + server grants + period-end guards); upgrade screen has no dead ends; lifecycle push infra (claim-before-send, HMAC unsubscribe); exit surveys.
- `computeSplit` penny math; split RLS layering; self-claim server-side amount computation; non-user invite bridge (1618b20).
- `useGoalWithdrawals` (RPC, FIFO, frozen FX); roundupSweep internals; journal attachments; both uncommitted goals/WealthGrowthChart diffs.
- Onboarding persistence + analytics; feature-tour seen-state (DB-backed, fails closed); PDF HTML-escaping; tax region data (re-verify annually); back-button sweep clean on all other pushed screens.
- Server-side Atlas cap enforcement; `canUseAtlas` self-healing; `?ask=` deep link gating; scan test suites green (32/32).

## Suggested sequencing
1. **Before committing this branch:** GoalBottomSheet currency stamp, Adjust-Budget handoff wiring, manual-bank canGoBack, delete scan-credit files, reconcile-sheet future-clamp + merchant-match parity, bulk i18n extraction.
2. **Server-side now (no build):** reconstruct+redeploy `splitbill-mark-paid`, deploy free-call gate (with consume-on-STT), revenuecat-webhook analytics, referral email copy, lifecycle routing.
3. **Next build:** Atlas counter one-liner, addSavings kill, weekly-window fix, rebalance Savings fix, paywall trigger attribution, settle-up creditor loop.
4. **Then:** the P2 pile, roughly in the order listed.
