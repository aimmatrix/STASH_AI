# Completeness critic: gap analysis and fills

Date 2026-10-11. Code read only from `the behaviour-intel worktree` (origin/main f1dcad5b, `git status` clean before and after; nothing in the repo was edited).
Inputs read in full: `core.md`, `identity.md`, `expense_capture.md`, `expense_manual.md`, `features_ai.md`, `growth_money.md`, `server_native.md`, `dashboards.md`, `live.md` (sections A-H; the appendices are query logs).
Live checks I ran myself were read-only and aggregate-only:
- Supabase: SELECT through MCP `execute_sql`.
- PostHog: HogQL through the existing read-only helper `hq.mjs` (each query is appended to `hq.log`).
No ids, emails, names, merchants or amounts were printed. `scripts/email/build-cohort.mjs:58-71` contains hard-coded account ids; I cite that range only and do not copy the ids.

Legend:
- **[V]** verified in code at the cited line.
- **[L]** verified with a live aggregate in this pass.
- **[I]** inferred.

Three kinds of absence are kept apart:
- *missing data*: the code never sends it.
- *no observed use*: the code can send it, but there are zero or few occurrences.
- *feature unavailable*: the code path cannot fire.

Helper output from this pass: `writes.py` and `writes.tsv` in this folder list every client DB write and RPC call by table (347 rows).

---

## 1. Checklist coverage

| Checklist item | Covered by | Status after critic pass |
|---|---|---|
| Events, properties, identity rules, producers, consumers, call sites | core (307-row catalog), identity, server_native, dashboards | **Mostly covered.** Producers are complete: a repo-wide search for `/capture`, `/batch` and `/i/v0/e` finds only revenuecat-webhook, atlas-checkin and mark-internal.mjs [V]. **Missing consumer added:** `scripts/email/build-cohort.mjs` picks real email recipients from PostHog. It guesses the platform from `$app_build` because there is no OS property (`:38-41`), and it hard-codes excluded account ids (`:58-71`) instead of reading `is_internal` (§3.9). |
| Which events fire on intent / local persistence / server persistence / failure / dismissal | core catalog (many rows `unknown` / name-inferred), expense_*, growth | **Partly covered.** Most money and value events in core were marked `unknown`. Filled in §4 for pots, goals, debts, settle, split, IOU, runway and dashboard-layout. New mixed-semantics finding: `settle_submitted` (§3.10). |
| Duplicate capture, missing outcomes, stale naming, unmapped routes, inconsistent definitions | all | **Covered.** Added: a dated goal fires both `goal_created` and `event_created` for one action. Added: `dashboard_layout_changed` mixes user actions, automatic actions and a failure under one name. |
| Touch autocapture: exposes data, adds noise, duplicates explicit events | core, identity, live | **Covered.** Closed an open question from expense_capture: taps inside a React Native `<Modal>` ARE captured (§3.8). |
| Route paths exposing resource ids despite stripped query params | core, identity, live (B) | **Covered.** Nothing new found. The `paywall_viewed.route` weaker normaliser and leaks from old binaries are already recorded. |
| Retries / remounts / rerenders / navigation / client+server producers duplicating outcomes | core, expense_manual, features_ai, growth, server_native | **Covered.** Confirmed live: `activated` repeats per person (§3.2). Confirmed replay safety of the Atlas goal-contribution event (§4). |
| Can offline saves, bank imports, scan batches, manual expenses, income, transfers and balance adjustments be told apart? | expense_manual, expense_capture, server_native, live | **Covered for creation.** **Gap filled:** bulk **re-writes** of existing money rows (currency conversion, retroactive rules, account delete with SET NULL) are invisible, and two of them can retroactively change metric classification (§3.1, §3.6, §3.7). Also new: Profile sign-out destroys the offline queue (§3.3). |
| Purchases measured from billing outcomes vs client screens | growth, server_native, dashboards, live | **Covered.** Correction: the live auditor's "purchase evidence" (`recurring_payments.source='stash_pro'`) also includes trials (§3.4). Added live: there were 0 in-app purchase attempts of any kind in 90 days. |
| Dev / test / staff / store-review / anonymous / genuine separation | core, live, dashboards | **Partly covered.** Added: the local `.env` carries the production PostHog token and host. There is no environment, simulator or TestFlight marker anywhere. Client purchase events carry no sandbox flag. The demo persona is not leaking into real accounts (§3.9). |
| Do permissions/preferences apply to capture, identity, queued events, forwarding, background/native paths? | identity, core | **Covered** (no opt-out exists anywhere). Added: GeoIP location is not disclosed (§3.11). Added: account deletion keeps PostHog data and drops DB rows, which creates survivorship bias (§3.5). |
| Backend / native actions bypassing the JS wrapper | server_native | **Covered.** Added: the family money RPCs have no client event either (§2). |
| Dashboards that falsely imply things | dashboards, live | **Covered.** Added: DB-side scorecard survivorship from deleted accounts (§3.5). Added live: strict-action counts are dominated by scan-import rows (§3.6). |
| **Money-record surfaces no auditor covered** | none | **New, see §2.** |

---

## 2. Money-record surfaces that NO auditor covered (all [V] unless marked)

Method: every client `.from(<money table>).insert/update/upsert/delete` call and every money RPC was listed (`writes.tsv`). Each file was then checked for `Analytics.` / `track(` / `markActivatedOnce` / `afterExpenseLogged` / `trackTransactionLogged`.

| Surface | Writes | Analytics | Evidence |
|---|---|---|---|
| **Currency switch with "Convert"** | Re-multiplies every money record in one go: historical `transactions.amount` + `currency_code`, goals' target and current amounts, pots `amount_locked`, `category_budgets`, `obligations`, `subscriptions`, `recurring_payments`, manual `bank_accounts` balances, active runway with its top-ups, and the profile wallet, income, hourly rate and budget. No `updated_at`, no audit row. | **none** (0 calls in the file) | `context/CurrencyContext.tsx:248` (setCurrency), `:356-366` (Convert / Keep prompt), `:463` (convertAllBalances), `:554-584` goals, `:587-600` transactions, `:605-627` accounts, `:634-668` runway, `:670-690` Promise.all |
| **Retroactive transaction rules** | `applyRuleToHistory` bulk-updates `category` / `pot_id` on all of a user's matching past rows. The comment says a rule "can move rows in or out of counted spend". A BEFORE INSERT trigger also rewrites the category of new rows. | **none** | `hooks/useTransactionRules.ts:207,249,271,291-316`; trigger `supabase/migrations/create_transaction_rules_engine.sql:164-242` (`NEW.category :=` at `:215`). [L] trigger `trg_apply_transaction_rules` is enabled; **0 real users have rules** (no observed use) |
| **Goal created from Atlas chat or the Simulator** (`GoalBottomSheet`) | `goals` insert | **none**: no `goal_created`, no `markActivatedOnce('goal_created')`, no referrer-reward claim (the main form does all three, `app/(tabs)/goals/new.tsx:391-412`) | `components/GoalBottomSheet.tsx:164`; mounted at `app/assistant/[id].tsx:5421` (opened at `:1077`, `:1097`) and `components/SimulationScreen.tsx:328` (opened at `:109`) |
| **Atlas proposals: create_goal / create_pot / update_budget / add_planned_bill** | `atlas_apply_plan_action` RPC | **none** | `components/chat/ActionProposalCard.tsx:386-406` (features_ai noted that these proposals emit nothing; see the correction in §5) |
| Goal delete; leaving a goal or removing a member | `goals` delete; `goal_contributors` delete | **none** | `app/(tabs)/goals/[id].tsx:637,669,701,1933`; `hooks/useGoals.tsx:545` |
| Sub-goals create / update / delete | RPCs | **none** | `hooks/useSubGoals.ts:123,141,155` |
| Pot rename; **pot delete** | Delete returns the pot's funds to the wallet through `withdrawFromPot` and writes a "Pot deleted" audit row | **none.** `pot_withdrawn` is NOT fired for these refunds. `pot_early_withdraw` fires at the "Withdraw anyway" confirm (intent), before the delete succeeds | `app/(tabs)/spending.tsx:366-380` (rename), `:573-611` (delete: `withdrawFromPot` `:590`, pots delete `:601`), `:630` (intent event) |
| Debt edit / delete (debts are `pots` rows with `goal_type 'debt_payoff'`) | `pots` update / delete | **none** | `components/EditDebtModal.tsx:71,102`; debt creation is `components/DebtBottomSheet.tsx:107,124` |
| Manual credit / debit card create and edit; accounts created inside the statement import; card / account / duplicate-main delete | `bank_accounts` insert / update / delete | **none** | `components/ManualCreditCardForm.tsx:207,238`; `components/ManualDebitCardForm.tsx:200,226`; `components/StatementAccountPicker.tsx:148,193`; `app/credit-card/[id].tsx:373,463`; `app/debit-card/[id].tsx:216,471`; `app/bank-account/[id].tsx:374`; `app/connected-accounts.tsx:465`; `components/MainAccountDuplicateNotice.tsx:76` (expense_manual covered only `ManualBankAccountForm` and the bank-account balance edit) |
| Bills / obligations and planned cash flows | `obligations` insert / update / delete; `planned_cashflows` upsert | **none** | `hooks/useObligations.ts:254,301,346`; `lib/plannedCashflowStore.ts:15` |
| Subscription edit / cancel; audit-card actions | `subscriptions` update | **none** for the write. `sub_audit_action_tapped` is intent only (`components/SubscriptionAuditCard.tsx:77`) | `lib/subscriptionEdit.ts:117,161`; `components/SubscriptionAuditCard.tsx:223,230` |
| Income settings (salary amount, pay cycle, payday) | `profiles` update | **none** in the screen. Only the separate `income_mode_changed` covers the mode | `app/profile/income.tsx` (0 calls) |
| Family send money / approve chore (writes income rows into a member's ledger) | RPCs | **none** (the screens are hidden from nav but reachable by deep link) | `lib/family.ts:521,546`; DB shape `supabase/migrations/20260806150000_family_chores.sql:476-579` |
| Split-bill **delete** and **mark-unpaid** | Hard-delete split ledger `transactions`, reverse the wallet, `reverse_split_payments` | **none** | `app/split-bill/[id].tsx:310-430,501-600` (RPC `:524`) |
| Stash Pro "bill" rows synced from RevenueCat | `recurring_payments` (`source 'stash_pro'`) + `subscriptions` upsert / delete | **none** (these are product state, but analysts use them as payer evidence; see §3.4) | `lib/subscription.ts:963-1093` |

Consequences:
- Whatever a container's creation event counts (goals, pots, debts, cards, bills), its net count cannot be derived from PostHog, because nothing records deletions.
  - [L] 30 days: PostHog `goal_created` = 16 events / 9 non-internal persons. The DB has 12 goals from 8 real creators.
  - The gap cannot be reconciled: possible causes are hard deletes, unflagged persons, and dated goals that also fire `event_created`.
- Atlas-created goals are missing from the goal funnel and from activation.

---

## 3. Gap fills (new findings)

### 3.1 Currency conversion silently rewrites history (semantics / reliability, high)
- [V] `CurrencyContext.setCurrency` → "Convert" → `convertAllBalances` multiplies every historical row by today's FX rate and re-tags it (§2 table).
  - There is no `updated_at`, no audit trail and no event.
  - Effects on analysis:
    - DB amount-based analyses (spend totals, `amount_band` comparisons, cohort spend) change retroactively for that user.
    - PostHog `amount_band` / `currency` on earlier events now describe a different denomination from the DB rows.
    - The switch also writes `region_code` (`:400-410`), so DB-derived market labels can move too [I].
- [L] It is impossible to count past conversions after the fact: only 1 of 206 real accounts with transactions has mixed currency codes, which is the "Keep original" path. A converted switch leaves no trace by design.

### 3.2 Sign-out: event missing (confirmed live) and the offline queue wiped (reliability, high)
- [V] The Profile "Sign out" button runs `_doSignOut`: `resetProSyncState()`, then `AsyncStorage.clear()`, then `supabase.auth.signOut()` (`app/(tabs)/profile.tsx:418-433`, clear at `:423`). It never calls `AuthContext.signOut()`, which is where `sign_out` lives (`context/AuthContext.tsx:741`).
- [L] 90 days, non-internal: `sign_out` 2 events / 2 persons vs `sign_in` 58 / 54. Internal: 3 vs 127. This confirms identity's code finding: `sign_out` is effectively missing data.
- [V] **New:** `AsyncStorage.clear()` also deletes the offline queue `@stashai_offline_queue` and its dead-letter list (`lib/offlineQueue.ts:97-107`). Nothing flushes or warns first.
  - Effect: an expense saved offline already fired `transaction_logged` and `activated` at enqueue (`components/QuickExpenseModal.tsx:437-441`). It is then destroyed on sign-out and never reaches the DB.
  - That is an event with no row, plus user data loss.
- [L] `activated` re-fires per person: in 90 days, 46 non-internal persons have 1 `activated` and 3 have 2. Internal: 32 events from 7 persons. This is consistent with the per-install flag being wiped by the same `AsyncStorage.clear()`.

### 3.3 Account deletion creates survivorship bias across systems (dashboard_misleading, high)
- [V] `delete-user` removes the auth user and the data, and writes no tombstone. A grep for `deleted_accounts`, `account_deletions`, `deleted_users` or `deletion_log` in migrations and functions finds nothing.
- [V] PostHog keeps the person and all of its events (identity §2).
- [L] 90 days:
  - Supabase `exit_surveys` has 27 `account_delete` rows (anonymous by design, 0 with a user_id).
  - PostHog `account_deletion_survey` has 24 events / 23 non-internal persons.
  - For comparison, the DB shows 52 real sign-ups in the same 90 days (live.md H).
  - The survey fires before the server call, so these are deletion attempts, not confirmed deletions.
- Effect [I]: every DB-side denominator excludes deleted accounts (`analytics.real_accounts`, scorecard funnels, `value_retention_w4`, `is_real_expense` cohorts), while PostHog still counts them.
  - DB retention and activation rates are therefore biased upward.
  - PostHog and DB populations cannot reconcile.
  - The DB has no way to count churn-by-deletion except the anonymous survey table.

### 3.4 `stash_pro` is not proof of a purchase (semantics; correction to live.md F)
- [V] The client upserts `recurring_payments {source:'stash_pro'}` plus a `subscriptions` row whenever RevenueCat shows an active entitlement with `willRenew !== false` and a non-lifetime cycle. It does **not** check `periodType`, so free **trials** produce the marker too (`lib/subscription.ts:963-1040`; `periodType` is read only at `:646-647`). Auto-billing correctly skips this row (`lib/subscriptionBilling.ts:51`).
- [L] The 90-day purchase-intent signal among non-internal persons is zero:
  - `paywall.purchase` taps: 0 (`q/f4`).
  - `onboarding_offer`: only `viewed` (3) and `not_now` (2), no start or purchase.
  - `promo_offer_redeem_tapped`, `promo_offer_returned`, `free_trial_started`, `referral_offer_trial_detected`: 0.
  - `creator_code_redeemed`: 1 (`pending`).
  - `pro_welcome_shown`: 79 events / 70 persons, all with `trigger:'backfill'` (exposure to existing Pro / promo users, last on 30 Sep).
- So the 4 users who got markers in 90 days reached a renewing entitlement through paths with no client event: store-side offer-code redemption, a purchase made outside the app, or a trial [I].
- The memory rule "only `source='stash_pro'` identifies a payer" over-counts trials. Payer truth stays RevenueCat.

### 3.5 Strict money actions are dominated by imports; misclassifications confirmed live (dashboard_misleading, medium)
- [L] 30 days, strict actions = 328.
  - `scan_import` is 247 of them (75%), from 2 accounts.
  - The rest: `money_out` 34 / 5 accounts, `balance_correction` 25 / 12, `goal_contribution` 10 / 7, `money_in` 7 / 3, `pot_move` 3 / 1, 1 spend plan, 1 goal plan.
  - Any "actions per user" figure measures import size, not behaviour. The weekly binary is unaffected.
- [L] server_native's inferred misclassifications are now observed in real rows (90 days):
  - The only `bank_sync_import` exclusion is a deliberate **Debt Payment** row (account set, no external_id).
  - The only `auto_goal_refund` exclusion is a deliberate goal withdrawal (`local:` prefix).
  - **0** "Payday auto-save" rows (the payday-autosave misclassification is real in code but has no observed use).
- **Correction to server_native:** round-up and manual pot-move audit rows DO carry a `local:` external_id (`lib/wallet.ts:83-87`, `mintTxnExternalId`). They are still indistinguishable from each other.
  - [L] 90-day `pot_move` = 5 "Stashed to…" rows (all with external_id) + 1 "Pot deleted" row. Deleting a pot is counted as a deliberate strict action.

### 3.6 Deleting an account re-labels its synced rows as deliberate actions (latent reliability risk, medium)
- [L] `transactions_bank_account_id_fkey` is ON DELETE **SET NULL** (`pg_constraint.confdeltype='n'`).
- [V] The canonical view excludes bank-sync rows only through `t.bank_account_id is not null and external_id not like 'local:%'` (`supabase/migrations/20261010152821_analytics_canonical_views.sql:236-237`). There is no `eb_` / `tl_` prefix rule.
- So disconnecting or deleting a linked or manual account (`app/connected-accounts.tsx:465`, card deletes in §2) turns its `eb_` / `tl_` rows into strict `money_out` / `money_in` at their original `recorded_at`. That retroactively inflates past weeks.
- [L] Today every `eb_` / `tl_` row (306) belongs to internal accounts, none is orphaned, and open banking is off. No observed impact yet.
- The same SET NULL also clears `subscriptions` / `recurring_payments` source accounts [L].

### 3.7 Transaction category can differ between PostHog and the DB (semantics, low)
- [V] The client sends `category` on `transaction_logged` before the BEFORE INSERT rules trigger can rewrite it (`create_transaction_rules_engine.sql:215`).
- [V] Retroactive rules later rewrite stored categories with no event (§2). `is_real_expense` and the canonical `action_kind` are category-based, so classification can change after the fact.
- [L] 0 real users have rules today (no observed use).

### 3.8 Autocapture inside React Native `<Modal>` works (ok; resolves expense_capture §13)
- [V] The paywall is an RN `<Modal>` (`components/ProPaywallModal.tsx:567`) with `ph-label`s at `:582`, `:685`, `:737`, `:806`.
- [L] 90 days, non-internal taps: `paywall.plan[-option]` 7 / 3, `paywall.close` 6 / 3, `paywall.student` 3 / 2.
- Modal content is therefore inside the provider's touch capture. The dashboard Money Scan modal is visible to autocapture too. It still sends no `$screen`.
- Only the `ErrorBoundary` fallback sits outside `PostHogProvider` (`app/_layout.tsx:1387-1390`).

### 3.9 Separating dev, test, staff and review traffic (coverage_gap, medium)
- [V] `lib/posthog.ts:8,20-23` disables the client only when the token is missing. `app.config.js:55-56` reads the token and host from `process.env`, and `eas.json` build profiles set neither.
  - [V] The local `.env` in STASH_AI-main has both `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` lines (counted only; values not read).
  - [I] Expo CLI loads `.env` for `app.config.js`, so Metro dev clients and simulators write into production project 156279.
- [V] No environment, simulator or TestFlight marker exists. Sentry, by contrast, re-labels simulator events (`lib/sentry.ts:73-98`).
- [V] Client `subscription_started` carries no sandbox flag (`components/ProPaywallModal.tsx:422-432`; no `isSandbox` anywhere in lib/components/app). TestFlight sandbox purchases are indistinguishable from real ones on the client. Only server events carry `environment`.
- [V] `trial_length` is computed with `Math.ceil` over milliseconds (`ProPaywallModal.tsx:419-420`), the known daylight-saving (DST) off-by-one pattern. Low.
- [L] Demo / marketing account: `analytics.account_labels` shows 0 uncertain registered accounts with the demo-persona reason. The only uncertain group is 5 `no_profile_row`, and internal accounts contribute 0 strict actions. So the demo persona does not leak into DB real-account metrics (it is internal or absent).
  - PostHog-side exclusion still depends on the person flag, which is set only after sign-in.
- Consumer: `scripts/email/build-cohort.mjs`:
  - It infers iOS vs Android from `$app_build` (`:38-41`) because OS is missing data.
  - It keeps a hard-coded exclusion list of account ids in repo source (`:58-71`), a privacy-hygiene issue like those server_native found in migrations.

### 3.10 Mixed-semantics event names (semantics, medium/low)
- [V] `settle_submitted` means two different things:
  - In `components/SettleUpSheet.tsx:176` it fires at **intent**, before `onPaid` runs the server call, so a failed settle still counts.
  - In the cash path `app/split-bill/[id].tsx:461` it fires after `settleParticipant` succeeds (server_success).
- [V] `dashboard_layout_changed.action` mixes:
  - user actions (`hooks/useDashboardLayout.ts:260-322`);
  - automatic defaults (`apply_mode_default`, `:391`);
  - a persistence **failure** (`remote_sync_failed`, `lib/dashboardLayout.ts:479`).
- [V] One dated goal fires both `goal_created` and `event_created` (`app/(tabs)/goals/new.tsx:391-408`), deliberately, so summing them double counts.

### 3.11 PostHog GeoIP location is undisclosed (privacy_risk, medium)
- [L] (live.md B) GeoIP adds city, postal code and latitude/longitude to every app event, and GeoIP is on by default (core §1.4).
- [V] The privacy policy's "What we collect" section lists no IP address, device or location data (`PRIVACY_POLICY.md:51-89`).
- [V] The iOS privacy manifest declares no location type (`app.json` privacy manifest, read via python).
- Legal review is owed. Disabling GeoIP or discarding the precise fields at ingestion would remove it.

### 3.12 Other small fills
- [V] In-app language (LanguageProvider) is never a property. Only the device `$locale` is sent, and `lib/analyticsTraits.ts:115-125` registers only `market_device`. Coverage gap, low.
- [V] Atlas "contribute to goal" fires `goal_savings_added {source:'custom'}` only when the server says the row is new (`hooks/useGoalWithdrawals.ts:350-352`, `!rec.duplicate`), so it is replay safe. But `source` cannot tell Atlas apart from the in-app custom amount.

---

## 4. Event timing fills (core catalog rows that were `unknown`)

| event | call site | fires_on (verified) | notes |
|---|---|---|---|
| `pot_created` | `components/PotBottomSheet.tsx:132` | server_success | After the `pots` insert (`:108`) and `moveMoneyToPot` (`:122`). The first funding does not also fire `pot_deposited`. No amount. |
| `pot_deposited` | `app/(tabs)/spending.tsx:569` | server_success | After biometric auth and the `moveMoneyToPot` RPC. Auth cancel or failure sends nothing. |
| `pot_withdrawn` | `app/(tabs)/spending.tsx:487,501` | server_success | Not fired for pot-delete refunds (`:590`). |
| `pot_early_withdraw` | `app/(tabs)/spending.tsx:488` (after a forced withdraw succeeds), `:630` (delete confirm) | server_success / intent (mixed) | `:630` fires before the delete runs. |
| `goal_created` | `app/(tabs)/goals/new.tsx:391` | server_success | Not fired by `GoalBottomSheet` (Atlas, Simulator) or by Atlas `create_goal`. |
| `event_created` | `app/(tabs)/goals/new.tsx:402` | server_success | Duplicates `goal_created` for dated goals. |
| `goal_savings_added` | `app/(tabs)/goals/[id].tsx:840`; `hooks/useGoals.tsx:521`; `hooks/useGoalWithdrawals.ts:351,462` | server_success | Shared path: after the RPC; the wallet debit failing is non-fatal (`goals/[id].tsx:806-817`). Atlas path is replay-safe (`!rec.duplicate`). |
| `debt_added` | `components/DebtBottomSheet.tsx:124` | server_success | |
| `debt_payment_logged` | `lib/debtPayments.ts:109` | server_success (of the RPC) | Fires even when the audit `transactions` insert fails (`:89-100`). The cleared debt's pot row is hard-deleted (`:98`). |
| `settle_submitted` | `components/SettleUpSheet.tsx:176`; `app/split-bill/[id].tsx:461` | intent / server_success (mixed) | §3.10 |
| `split_bill_created` | `app/split-bill/create.tsx:323` | server_success | |
| `iou_created` | `app/split-bill/iou.tsx:87` | server_success | After `await createIouBill` (`:77`). |
| `runway_created` | `app/runway.tsx:164`; `components/RunwayWidget.tsx:145` | server_success | Two surfaces, no `surface` property to tell them apart. |
| `runway_topup` | `hooks/useRunway.ts:248` | server_success | |
| `dashboard_layout_changed` | `hooks/useDashboardLayout.ts:260-391`; `lib/dashboardLayout.ts:479` | local_success / background / failure (mixed) | §3.10 |
| `sign_out` | `context/AuthContext.tsx:741` | intent | Missing for the Profile button (§3.2). [L] 2 non-internal events in 90 days. |
| `account_deletion_survey` | `lib/exitSurvey.ts:54` | intent | [L] 24 events / 23 persons in 90 days. No `account_deleted` outcome exists. |
| `pro_welcome_shown` | `components/pro/ProWelcomeHost.tsx:170` | exposure | [L] 90 days all `trigger:'backfill'`. Not a purchase signal. |
| `$autocapture` | PostHogProvider root View | intent (any touch end) | Captures inside RN `<Modal>` [L]. |

---

## 5. Corrections to other auditors' notes

1. **features_ai §3.1** says "`ActionProposalCard` has 0 analytics calls". It does fire `transaction_logged` (+ `activated`) through `afterExpenseLogged` / `trackTransactionLogged` for log proposals (`components/chat/ActionProposalCard.tsx:180,189`). Contribute-to-goal fires `goal_savings_added` through `saveToGoal` (`:419` → `hooks/useGoalWithdrawals.ts:351`). Only create_goal, create_pot, update_budget, add_planned_bill, set_category_budget and the edit/delete proposals are silent.
2. **server_native §3** says round-up audit rows have "no external_id". They carry `local:` (`lib/wallet.ts:83-87`). The conclusion (indistinguishable from manual pot moves) stands.
3. **live.md F** reads `recurring_payments.source='stash_pro'` as purchases. Trials also produce it (§3.4).
4. **expense_capture §13** left the question of autocapture inside an RN Modal open. It works (§3.8).
5. **server_native / dashboards**: the payday-autosave mis-count is real in code, but there are 0 such rows in 90 days (no observed use). The debt-payment and goal-withdrawal misclassifications are each observed once [L].

---

## 6. Findings (structured)

```json
[
 {"kind":"coverage_gap","severity":"high","title":"Bulk re-writes of money history (currency Convert, retroactive rules) have no event and no updated_at","evidence":["context/CurrencyContext.tsx:248","context/CurrencyContext.tsx:356-366","context/CurrencyContext.tsx:463","context/CurrencyContext.tsx:587-600","hooks/useTransactionRules.ts:291-316","supabase/migrations/create_transaction_rules_engine.sql:215"]},
 {"kind":"reliability_risk","severity":"high","title":"Profile sign-out AsyncStorage.clear() destroys the unsynced offline queue after transaction_logged/activated already fired; sign_out missing (live 2 vs 58 sign_in)","evidence":["app/(tabs)/profile.tsx:418-433","lib/offlineQueue.ts:97-107","components/QuickExpenseModal.tsx:437-441","context/AuthContext.tsx:741"]},
 {"kind":"dashboard_misleading","severity":"high","title":"Account deletion leaves no tombstone: DB denominators drop deleted accounts (survivorship) while PostHog keeps them; ~25 deletion attempts vs 52 sign-ups in 90d","evidence":["supabase/functions/delete-user/index.ts:178-213","lib/exitSurvey.ts:54","supabase/migrations/20261010152821_analytics_canonical_views.sql:175-180"]},
 {"kind":"coverage_gap","severity":"medium","title":"Goal created from Atlas chat/Simulator (GoalBottomSheet) and Atlas create_goal/create_pot/update_budget/add_planned_bill fire no goal_created/activated","evidence":["components/GoalBottomSheet.tsx:164","app/assistant/[id].tsx:5421","components/SimulationScreen.tsx:328","components/chat/ActionProposalCard.tsx:386-406","app/(tabs)/goals/new.tsx:391-412"]},
 {"kind":"coverage_gap","severity":"medium","title":"No delete/edit events for goals, pots, debts, cards/accounts, bills, subscriptions, split bills, income settings, family money; pot-delete refund skips pot_withdrawn","evidence":["app/(tabs)/goals/[id].tsx:669","app/(tabs)/spending.tsx:573-611","components/EditDebtModal.tsx:71","components/ManualCreditCardForm.tsx:238","app/credit-card/[id].tsx:373","hooks/useObligations.ts:254","lib/subscriptionEdit.ts:117","app/split-bill/[id].tsx:310-430","lib/family.ts:521"]},
 {"kind":"semantics","severity":"medium","title":"recurring_payments source='stash_pro' marker includes trials (no periodType check); not purchase proof; 0 in-app purchase attempts observed in 90d","evidence":["lib/subscription.ts:963-1040","lib/subscription.ts:646-647","components/ProPaywallModal.tsx:806"]},
 {"kind":"dashboard_misleading","severity":"medium","title":"Strict money actions 75% scan_import rows from 2 accounts (30d); deliberate debt payment and goal withdrawal misclassified (observed)","evidence":["supabase/migrations/20261010152821_analytics_canonical_views.sql:215-237","lib/debtPayments.ts:78-86","hooks/useGoalWithdrawals.ts:534-546"]},
 {"kind":"reliability_risk","severity":"medium","title":"transactions.bank_account_id ON DELETE SET NULL turns synced rows into strict deliberate actions after account delete (latent)","evidence":["supabase/migrations/20261010152821_analytics_canonical_views.sql:236-237","app/connected-accounts.tsx:465","app/credit-card/[id].tsx:373"]},
 {"kind":"coverage_gap","severity":"medium","title":"No environment/simulator/TestFlight/sandbox marker; local .env carries prod PostHog token so dev clients write to prod","evidence":["lib/posthog.ts:8","lib/posthog.ts:20-23","app.config.js:55-56","lib/sentry.ts:73-98","components/ProPaywallModal.tsx:422-432"]},
 {"kind":"privacy_risk","severity":"medium","title":"PostHog GeoIP (city/postal/lat-long) on every event is not disclosed in privacy policy or iOS privacy manifest","evidence":["PRIVACY_POLICY.md:51-89","lib/posthog.ts:20-33"]},
 {"kind":"semantics","severity":"medium","title":"settle_submitted = intent in SettleUpSheet but server_success in cash path","evidence":["components/SettleUpSheet.tsx:176","app/split-bill/[id].tsx:461"]},
 {"kind":"privacy_risk","severity":"low","title":"Email cohort script hard-codes account ids and infers platform from $app_build","evidence":["scripts/email/build-cohort.mjs:38-41","scripts/email/build-cohort.mjs:58-71"]},
 {"kind":"semantics","severity":"low","title":"transaction_logged.category can be rewritten by BEFORE INSERT rules trigger (0 real users with rules)","evidence":["supabase/migrations/create_transaction_rules_engine.sql:164-242","lib/analytics.ts:294-314"]},
 {"kind":"naming","severity":"low","title":"dashboard_layout_changed mixes user actions, automatic defaults and remote_sync_failed","evidence":["hooks/useDashboardLayout.ts:391","lib/dashboardLayout.ts:479"]},
 {"kind":"duplicate","severity":"low","title":"Dated goal fires goal_created + event_created for one action","evidence":["app/(tabs)/goals/new.tsx:391-408"]},
 {"kind":"coverage_gap","severity":"low","title":"In-app language not sent as a property","evidence":["lib/analyticsTraits.ts:115-125"]},
 {"kind":"ok","severity":"low","title":"Autocapture works inside RN Modal (paywall taps observed)","evidence":["components/ProPaywallModal.tsx:567","components/ProPaywallModal.tsx:582"]},
 {"kind":"ok","severity":"low","title":"Demo persona not leaking into DB real accounts; Atlas goal contribution replay-safe","evidence":["supabase/migrations/20261010152821_analytics_canonical_views.sql:82-93","hooks/useGoalWithdrawals.ts:350-352"]}
]
```

---

## 7. Still unknown (needs owner or live access I did not use)
1. How the 4 renewing RevenueCat entitlements in 90 days were acquired. There were no client purchase or redeem events, so this needs RevenueCat customer history.
2. Whether atlas-checkin is enabled and its cron re-pointed. The webhook v60 PostHog key does work: a renewal reached PostHog (live F).
3. Android push: FCM is absent from the repo. The merged-manifest `AD_ID` question is still open.
4. PostHog settings: person-on-events mode, project time zone, data retention, and whether a person-deletion process exists.
5. The App Review demo login (lives in App Store Connect) and whether it is flagged internal. Whether TestFlight testers appear in the data (no marker exists).
6. How many deletion attempts actually completed. The DB keeps no record, so only the delete-user function logs could tell.
7. Whether release-bundle minification mangles component names in `elements_chain`. Only 6.9% of autocapture events carry a `ph-label` (live B).
