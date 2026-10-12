# Server / native producers and DB-side analytics — evidence notes

Scope: PostHog producers outside `lib/analytics.ts`, native/background producers, server- or
automation-created `transactions` rows, and the DB analytics layer (`analytics.*`, `is_real_expense`,
`profiles.is_internal`, `profiles.acquisition_*`).

Code read ONLY from `the behaviour-intel worktree` (origin/main f1dcad5b).
All paths below are repo-relative. Nothing was edited, deployed or queried live. No secrets, emails,
names, user ids or financial values are reproduced (the internal-email regex and seeded ids that sit in
two migrations are deliberately NOT copied here).

Legend: **[V]** verified in code at the cited lines. **[I]** inferred (reasoned, not observed). **[L]** a
lead from the dated 9 Oct audit (`STASH_AI-main/docs/audits/full-system-audit-2026-10-09/`), not re-verified.
"Missing data" (a producer exists but data may not arrive), "no observed use" (data exists, nobody uses it)
and "feature unavailable" (producer gated off / not deployed) are kept separate.

---

## 1. Server-side PostHog producers (edge functions)

Exhaustive search: `grep -rnE "/capture/?|/batch/?|/i/v0/e|phc_|POSTHOG" supabase/ scripts/ marketing-site/ public/`
→ only two edge functions send events: `revenuecat-webhook` and `atlas-checkin` **[V]**. `adhoc-email`
mentions PostHog only as a cohort source in comments (`supabase/functions/adhoc-email/index.ts:6,226`) **[V]**.
There is **no shared PostHog helper** in `supabase/functions/_shared/` — `atlas-checkin` says so itself and
carries a copy (`supabase/functions/atlas-checkin/index.ts:480-490`) **[V]**. `_shared/revenueCatAnalytics.ts`
is a pure builder (event names, props, uuid, body), not a sender **[V]**.

### 1.1 revenuecat-webhook (code on main)

- Sender: `captureAnalytics()` `supabase/functions/revenuecat-webhook/index.ts:33-66`; endpoint
  `https://eu.posthog.com/capture/` (`:50`); key env `POSTHOG_PROJECT_API_KEY` (`:38`); missing key →
  one `console.warn` per isolate, then silent no-op (`:39-46`); 3 s AbortController timeout (`:23,47-48`);
  non-2xx / throw → `console.warn` only, never retried, never recorded (`:56-62`) **[V]**.
- Body builder `captureBody()` `supabase/functions/_shared/revenueCatAnalytics.ts:149-166`:
  `distinct_id` = RevenueCat `app_user_id` (= Supabase user uuid; non-uuid / `$RC…` ids are skipped at
  `revenuecat-webhook/index.ts:443-447`); `uuid` = deterministic cyrb128 hash of
  `${rc_event_id}:${event}:${distinct_id}` (`revenueCatAnalytics.ts:129-146,161-162`); `timestamp` =
  RevenueCat `event_timestamp_ms` (`:163-164`) **[V]**. No `$lib` is sent, so these events have no `$lib` **[I]**.
- Event map `subscriptionAnalyticsEvents()` `revenueCatAnalytics.ts:87-121` **[V]**:
  - INITIAL_PURCHASE / NON_RENEWING_PURCHASE → `trial_started` (only if `period_type==='TRIAL'`, `:95`) +
    `subscription_started` (ALWAYS, incl. trials and lifetime, `:96`)
  - RENEWAL → `subscription_renewed` (`:99`) + `trial_converted` if `is_trial_conversion` (`:100`)
  - CANCELLATION → `subscription_refunded` if `cancel_reason==='CUSTOMER_SUPPORT'` else `subscription_cancelled` (`:102-106`)
  - EXPIRATION → `subscription_expired` (`:109`); BILLING_ISSUE → `subscription_billing_issue` (`:112`);
    PRODUCT_CHANGE → `subscription_product_changed` (`:115`)
  - NOT mapped: UNCANCELLATION, SUBSCRIPTION_EXTENDED, TEMPORARY_ENTITLEMENT_GRANT, TRANSFER,
    SUBSCRIPTION_PAUSED, REFUND_REVERSED (`:117-118` default) **[V]**.
- Props `analyticsProps()` `revenueCatAnalytics.ts:46-73`: `source:'revenuecat_webhook'`, `rc_event_type`,
  `environment` (sandbox|production|unknown, `:24-29`), `rc_event_id`, `product_id`, `plan`,
  `new_product_id`, `store`, `period_type`, `price`+`currency` (local price with its currency, else USD with
  'USD' — `:37-44`), `is_trial_conversion`, `cancel_reason`, `expiration_reason` **[V]**. Price is a
  documented, deliberate exception to the client "never send price" rule (`:6-10`) **[V]**.
- Exactly-once guard: `claim_revenuecat_webhook_event` ledger (`revenuecat-webhook/index.ts:357-371,422-431`;
  table + RPC `supabase/migrations/20261010152555_billing_truth.sql:38-112`). `duplicate` → 200 no side
  effects; `retry` (prior attempt threw after >60 s) → analytics re-fire, relying on PostHog uuid dedupe;
  ledger unavailable → `untracked` = old behaviour (no guard) **[V]**. PostHog's uuid dedupe is eventual
  (ClickHouse merge), so short-lived duplicates are possible in queries **[I]**.
- Firing point: after `syncCurrentEntitlement` + creator ledgers, before student flag/emails
  (`revenuecat-webhook/index.ts:449-472`). Events fire even for internal and sandbox accounts; filtering is
  left to PostHog (`environment` prop, person `is_internal`) **[V]**. Events fire whether or not the
  entitlement write found the user Pro (`state` may be null at `:449`, analytics still at `:465`) **[V]**.

### 1.2 revenuecat-webhook — what is probably DEPLOYED (history)

- The analytics above arrived in commit fe416c68 (10 Oct 2026); its message says "Nothing here is
  deployed" **[V: git log]**; the operator memory says the webhook code on main is not deployed **[L]**.
- Previous version (`supabase/functions/revenuecat-webhook/index.ts@d490670e`, 8 Oct): events only
  `trial_started`, `subscription_started` (INITIAL_PURCHASE/NON_RENEWING), `trial_converted`,
  `subscription_expired`, `subscription_billing_issue`; props `product_id, period_type, store, price,
  currency, plan`; **no uuid, no timestamp, no source, no environment**; price could be the USD `price`
  labelled with the buyer's `currency` **[V: git show d490670e lines 43-56, 255-273]**. Server-side capture
  has existed since 5b210582 (3 Jul 2026) **[V: git]**.
- Consequence: historical server events are separable from client ones only by props (server has
  `store`/`period_type`; client has `arm`/`offering`/`trigger`; new server also `source`) **[I]**.
- [L] 9 Oct audit: `subscription_expired` / `subscription_billing_issue` present from 14 Aug (server-only
  events → server capture works), but `subscription_started` last seen 29 Jun although DB payers appeared
  9 Sep and 3 Oct; webhook answered 401 twice on 8 Oct. Possible causes (all **[I]**): purchase under an
  anonymous RevenueCat id (skipped, `:443-447`, no alias/original_app_user_id lookup), or the client purchase
  path not reaching `Analytics.subscriptionStarted`. Unverified.

### 1.3 atlas-checkin

- `captureAnalytics()` `supabase/functions/atlas-checkin/index.ts:492-519`: same endpoint/env var; missing
  key → **silent** no-op (`:497-499`, no warning at all); **no timeout**, no uuid, no timestamp (ingest
  time) **[V]**.
- One event: `checkin_pushed` (`:726-730`) after ≥1 Expo ticket accepted (`:713-715`), double-wrapped in
  try/catch so analytics can't undo a push (`:721-731`). Props `checkin_id`, `merchant` (raw
  `candidate.merchantKey` — a merchant key derived from the user's own transactions,
  `supabase/functions/_shared/atlasCheckinDetect.ts:73,255`), `cadence`. distinct_id = Supabase user id **[V]**.
- Gating: env `ATLAS_CHECKIN_ENABLED` must be true (`atlas-checkin/index.ts:189-192,766-768`); weekly cron
  `0 19 * * 0` uses `current_setting('app.*')` GUCs that the migration itself says are NOT configured and need a
  manual re-point (`supabase/migrations/20260816160000_atlas_checkins.sql:144-158,161-195`) **[V]**.
  Whether it runs in prod: unknown. [L] the 9 Oct inventory shows client `checkin_opened/answered/advised`
  (7/6/6 events, one person, 17 Aug) and **no** `checkin_pushed` at all → feature unavailable or missing
  key; cannot tell which from code.
- Client legs: `checkin_opened` (also sends raw `merchant`) `app/assistant/[id].tsx:3446-3450`;
  `checkin_answered` `app/assistant/[id].tsx:3187-3191` **[V]** (JS-wrapper scope, listed for the funnel join).

### 1.4 Ops scripts that WRITE to PostHog

- `scripts/posthog/mark-internal.mjs` (dry-run default, `--apply` to send) POSTs `$set {is_internal:true}`
  events to `${POSTHOG_HOST}/batch/` (default eu.i.posthog.com) for ids from `profiles where is_internal`
  (`:77-108,110-120,134-164`); batch shape `scripts/posthog/lib.cjs:230-237` **[V]**. Manual producer.
- Read-only consumers (no writes): `scripts/posthog/client.mjs:11-50` (HogQL `/query/`),
  `scripts/posthog/digest.mjs`, `scripts/posthog/setup.mjs` (creates/updates dashboards — PostHog config
  writes, not events), `scripts/email/build-cohort.mjs:123-150` **[V]**.
- `marketing-site/` has no analytics snippet (`grep posthog|gtag|plausible|umami|fbq` → only privacy/terms
  text) **[V]**. [L] `lab_*` events in the same PostHog project come from a separate web project not in this
  repo (`grep lab_swipe` → no hits here) **[V for absence / I for origin]**.

### 1.5 Duplicate with the client (`subscription_started`)

- Client: `Analytics.subscriptionStarted` → `track('subscription_started', {product_id, arm, offering,
  trigger, trial_length, plan, paid_intro})` `lib/analytics.ts:724-733`; called on local purchase success
  incl. trials `components/ProPaywallModal.tsx:415-432`, `components/onboarding/OfferStep.tsx:158` **[V]**.
- Server: `subscription_started` for every INITIAL_PURCHASE incl. trials (`revenueCatAnalytics.ts:96`) **[V]**.
- Same distinct_id (client identifies with Supabase user id: `context/AuthContext.tsx:271`,
  `lib/analytics.ts:69`) **[V]** → one purchase = 2 events on one person **[I]**.
- Dashboards (`scripts/posthog/setup.mjs`): "Paid conversions by product (90d)" = `subscription_started`
  `math:'total'` by `product_id` (`:561-571`) → double counts, includes sandbox and trials **[V def / I effect]**;
  funnels (`:444-447`, `:552-557`, `:580-588`) are person-ordered so double events matter less, but
  "subscription_started" = "paid" is wrong for trials **[I]**. `sellFunnelSql` (`scripts/posthog/lib.cjs:249-311`)
  keys on `properties.trigger`, which server events lack → server events fall into feature '' and drop out **[V]**.
- Trial naming split: client `free_trial_started` (`lib/analytics.ts:736-737`; callers ProPaywallModal:438,
  OfferStep:169, `lib/referralOfferRedeem.ts:60`) vs server `trial_started` **[V]**.
- Client `Analytics.subscriptionCancelled` (`lib/analytics.ts:735`) has **no callers** (grep) → only the
  server emits `subscription_cancelled` **[V]**.

---

## 2. Native / background producers

- No `ios/` or `android/` directories (CNG / prebuild) **[V: ls]**. Native code = config plugins, local
  Expo modules and one widget target.
- **Siri / App Intents** `plugins/siri/StashAppIntents.swift` (installed by
  `plugins/withQuickExpenseAppIntent.js:11-30`): every intent has `openAppWhenRun = true` and hands off
  through the App Group mailbox + `stashai://siri-action?id=` deep link (`StashAppIntents.swift:6-75`);
  no network, no analytics in Swift **[V]**. JS side `lib/siriActions.ts:126-174` calls RPC
  `log_siri_expense` (external_id `siri:<uuid>`, `supabase/migrations/20260922210000_log_siri_expense_currency_code.sql:50-51`)
  then `afterVoiceExpenseLogged` → `transaction_logged` + `voice_expense_logged`
  (`lib/voiceExpenseEffects.ts:17-19`, `lib/afterExpenseLogged.ts:32-34,60`) **[V]**. Siri expenses therefore
  go through the JS wrapper. Cold-start Quick Expense deep link: `noteQuickExpenseOpen({entry:'siri_widget'})`
  `app/_layout.tsx:968-975` **[V]**.
- **Widget** `targets/widget/index.swift`: reads App Group defaults (`:189,248`), taps open
  `stashai://<path>` via `.widgetURL` (`:531-544,570`) with no source marker → widget-originated opens are
  indistinguishable in analytics **[V]**. No writes, no network **[V: grep URLSession/https]**.
- **Local modules** `modules/{story-share,privacy-cover,expense-dictation}`: no network/analytics
  (expense-dictation is speech capture) **[V: file list; I: contents not exhaustively read]**.
- **Background**: no `expo-task-manager` / background-fetch / headless JS in `package.json` or code
  (`grep TaskManager.defineTask|BackgroundFetch|registerHeadlessTask` → none) **[V]**. Notification taps are
  handled in JS (`app/_layout.tsx:931-956`) and tracked as `notification_opened` with `touch_key`
  (`app/_layout.tsx:923`, `lib/analytics.ts:964-965`) **[V]**. No notification-service extension **[V]**.
- Conclusion: no native/background path writes transactions or fires analytics outside JS **[V]**.

---

## 3. Transactions created without a deliberate act by the row's owner

`transactions` provenance columns: `source` (default `'manual'`, CHECK manual|statement_import|statement_scan —
`supabase/migrations/20260810100000_transactions_statement_import_source.sql:13-20`,
`20260912010000_transactions_source_statement_scan.sql:18-23`; client twin `lib/transactionSource.ts:13`),
`external_id` (partial unique index per user, `lib/txnIdempotency.ts:3-8`), `bank_account_id`,
`is_one_off`, `is_sample` (`20260629000001_sample_data_flag.sql:9`), `recorded_at`
(DB clock, from 18 Aug 2026 — `20260818130000_record_activity_insertion_time.sql:10-22`), `type` (default
`'expense'` — `20260224120000_fix_balance_and_safe_to_spend.sql:42`; confirmed by the comment at
`components/AddCashModal.tsx:185`; live default **[I]**).

**`source` is NOT a provenance field**: every server/automatic writer below leaves it at the default
`'manual'` **[V per writer]**. Provenance must come from `external_id` prefix + merchant/category.

| Writer | Where | Who triggers | Row shape (distinguishing) | Canonical view (`analytics.money_action_candidates`) | `is_real_expense` |
|---|---|---|---|---|---|
| Enable Banking sync | `supabase/functions/enablebanking-sync/index.ts:93-140`, row `supabase/functions/_shared/ebTransactionImport.ts:228-240`, id `:93-108` | server (cron/focus) | `bank_account_id` set, `external_id eb_<acct>_…`, created_at = booking date midnight UTC, no source | excluded `bank_sync_import` (inferred) | **counts** (DBIT, any category but Manual Stash) |
| TrueLayer sync / cron | `supabase/functions/truelayer-cron-sync/index.ts:349-366` (same in truelayer-sync) | server | `external_id tl_<id>`, bank_account_id | excluded `bank_sync_import` | **counts** |
| Subscription auto-bill | RPC `bill_subscription` `supabase/migrations/20260908140000_atomic_subscription_billing.sql:44-47`; driver `lib/subscriptionBilling.ts:37-152`, called on Home load `app/(tabs)/index.tsx:2066` | client, automatic on app open | `external_id subscription:<sub>:<due>`, no `type` (→ default expense), category = subscription's own category or 'Subscriptions', description "… – auto-billed subscription" | excluded `auto_billed_subscription` (`like 'subscr%'`) | **counts** |
| Payday credit | `lib/paydayTrigger.ts:772-787` via `checkAndProcessPayday` `components/BiometricVault.tsx:129` | client, automatic on unlock | merchant 'Income', category 'Income', type income, is_one_off false, no external_id, created_at = payday (backdated) | excluded `auto_payday_income` (inferred) | n/a (income) |
| Payday auto-save sweep | `supabase/functions/payday-autosave/index.ts:330-335` → `apply_pot_stash` latest `20260811200000_allow_transfer_transaction_type.sql:153-154`; cron `20260623000001_auto_save_and_pot_lock.sql:142-158` (GUC re-point gotcha `:125-129`) | **server cron** | merchant 'Payday auto-save', category 'Manual Stash', type transfer, no external_id | **COUNTED as `pot_move`** (no rule) | no |
| Round-up sweep | `lib/afterExpenseLogged.ts:64` → `lib/roundupSweep.ts:68-80` → `lib/wallet.ts:195-208` | client, automatic after an expense | merchant 'Stashed to <pot>', 'Manual Stash', transfer, no external_id — identical to a manual pot move | **COUNTED as `pot_move`** | no |
| Split-bill ledger | `supabase/functions/_shared/splitLedger.ts:276-292`, rows `_shared/splitLedgerPure.ts:94-126`; callers splitbill-mark-paid, truelayer-pis-webhook/-status | server, on EITHER party's action; rows land in both users' ledgers | `external_id split:<participant>:{creator|payer}[:<payment>]`, category 'Split bill' | excluded `auto_split_ledger` | **payer rows count** |
| Goal payout refund | `supabase/functions/notify-goal-payout/index.ts:432-439` | server, after group payout | type income, category Goal, merchant 'Refunded from <goal>', no external_id | excluded `auto_goal_refund` | n/a |
| Removed-member refund | `remove_goal_contributor` `20260514000000_shared_goal_payouts.sql:1058-1071` | owner's action, row in removed member's ledger | category Goal, positive amount, **no `type`** (→ 'expense' [I]), no external_id | **COUNTED as member's `goal_contribution`** [I] | no (Goal) |
| Family chore / send money | `_family_move_money` `20260806150000_family_chores.sql:476-579` (parent row `:521-528`, member row `:567-574`), called by `approve_family_chore` (`:1175,1288`), `send_family_money` (`:1416,1537`) | **parent's** action; member gets an income row | member: merchant 'Chore reward: …', category 'Family', type income, no external_id | **COUNTED as member's `money_in`** | parent row counts |
| Atlas plan action (stash) | `20261008160100_atlas_plan_action_memory.sql:121-122` | user confirms in chat | 'Stashed to …', Manual Stash, transfer | counted `pot_move` (deliberate — OK) | no |
| Chat log_transaction | `log_manual_transaction` `20260823120000_log_manual_transaction_rpc.sql:24-87`; `components/chat/ActionProposalCard.tsx:141-161` | user confirms | `external_id local:<reference>` | counted (OK) | counts |
| Siri / voice | `log_siri_expense` (above) | user voice | `external_id siri:<uuid>` | counted (OK) | counts |
| Goal save / shared commitment | `20261008220034_goal_plans.sql:332-335`, `20261009233341_shared_goal_commitments.sql:415-418` | user | `external_id goalsave:<req>`, category Goal, expense | counted `goal_contribution` (OK) | no |
| Client goal withdrawal | `hooks/useGoalWithdrawals.ts:534-546,700-716` (+ :630, :802) | **user** | type income, category Goal, merchant 'Refunded from …', `external_id local:…` | **EXCLUDED as `auto_goal_refund`** (rule ignores external_id) | n/a |
| Debt payment | `lib/debtPayments.ts:78-86` | user | category 'Debt Payment', `bank_account_id` = source account, **no external_id** | **EXCLUDED as `bank_sync_import`** when paid from an account (manual accounts live in bank_accounts with `is_manual`, `20260518000001_manual_credit_cards.sql`) | counts |
| Statement import (backfill) | `components/BankImportScreen.tsx:1396-1408` | user | `source statement_import`, no external_id, created_at = statement date | counted `scan_import`, one action per row | counts |
| Screenshot scan | `lib/scanTransactions.ts:366-381,433-436` | user | `source statement_scan`, `external_id local:…` | counted `scan_import` | counts |
| Onboarding setup | `lib/plan/planPersist.ts:149-170` | user (flow) | category 'Initial Setup' (starting balance) + spend rows in the same batch | `setup_balance` / `onboarding_entry` (±10 min) | Initial Setup excluded |
| Balance set / check-in | `set_manual_wallet_balance_with_adjustment` `20260818130000…:74-…`; check-in merchant 'Balance check-in' | user | category 'Adjustment' | counted `balance_correction` | check-in counts via `is_balance_checkin` |
| Quick Expense / Add cash | `components/QuickExpenseModal.tsx:401-405,563-573`; `components/AddCashModal.tsx:192-205` | user | `external_id local:<uuid>`, optional bank_account_id | counted | counts |

How analysis can tell them apart today **[V]**: `external_id` prefixes `eb_`, `tl_`, `subscription:`,
`split:`, `siri:`, `goalsave:`, `local:`; `source` only for statement_import/statement_scan; merchant
literals 'Income' (payday), 'Payday auto-save', 'Refunded from %', 'Chore reward: %', 'Family: %',
'Starting Balance'; category 'Initial Setup'/'Adjustment'/'Manual Stash'/'Goal'/'Split bill'/'Family'.
Not distinguishable: round-up vs manual pot move; entry surface of a `local:` row (Quick Expense vs Atlas
card vs offline queue) — surface only exists in PostHog `transaction_logged.surface`.

Other DB-side activity signals: `profiles.last_active_at` is a client-written, debounced, overwrite-only
"app opened" stamp (`lib/lastActive.ts:6-80`) **[V]**; `lifecycle_messages` (24 refs in functions) logs
server pushes/emails, joinable to client `notification_opened` only by user + `touch_key`
(`supabase/functions/lifecycle-push/index.ts:356`) **[V]**; `revenuecat_webhook_events` ledger
(`20261010152555_billing_truth.sql:38-…`) records every RevenueCat delivery incl. `app_user_id_kind`
(`_shared/revenueCatAnalytics.ts:178-198`) **[V]**; `ai_calls` (`_shared/aiTelemetry.ts:225`) **[V]**.

---

## 4. DB analytics layer

### 4.1 `profiles.is_internal` — `supabase/migrations/20260923100200_profiles_is_internal.sql`
- Column `boolean not null default false` (`:133-134`). Client roles can't set it: insert guard forces
  false, update guard keeps old (`:139-170`, `:172-~199`); no later migration redefines either guard
  (grep) **[V]**.
- `is_internal_email(text)` (≈`:210-221`) — three regexes (owner-address fragments, QA patterns, company
  domains); not client-callable **[V]**. Trigger `trg_mark_internal_account` AFTER INSERT OR UPDATE OF email
  ON auth.users sets the flag, errors swallowed (≈`:231-254`) **[V]**. One-off seed by email rule + 5 hard-coded
  ids (≈`:259-273`) **[V]**. Internal accounts with other emails/anonymous need manual flagging (`:42-44`) **[V]**.
- Header still says "STAGED … NOT APPLIED" (`:1`) but the canonical-view header counts 18 internal
  (`20261010152821_analytics_canonical_views.sql:24`) → applied **[I]**.
- PostHog side: app stamps person `is_internal` at launch (`lib/analyticsTraits.ts`), `mark-internal.mjs`
  backfills; HogQL excludes via `notInternalSql()` (`scripts/posthog/lib.cjs:175-177`) **[V]**.

### 4.2 `is_real_expense` / `is_balance_checkin` — `20260923100450_lifecycle_activation_real_expense.sql`
- `is_real_expense(type, category, is_sample)` = `type='expense' AND category NOT IN ('Initial Setup',
  'Adjustment','Manual Stash','Goal') AND NOT is_sample` (`:127-136`) **[V]**. Ignores `source`,
  `external_id`, `bank_account_id`.
- `is_balance_checkin(merchant, is_sample)` = merchant 'Balance check-in' (`:142-150`) **[V]**.
- Used by: `get_lifecycle_cohort.activated/has_expense` (`:207-236`, excludes internal `:242`);
  no-expense backlog cohort (`20260923100500_no_expense_backlog_cohort.sql:48`); first-scan-free cohort
  (`20261007190000_first_scan_free_cohort.sql:46`); adhoc push cohorts (`20261008090000_adhoc_push_cohorts.sql:47`);
  **referral reward qualification** — RPC (`20261008150000_free_access_hardening.sql:176-178`), statement-level
  AFTER INSERT trigger on transactions (`:485-501`), sweep (`:521`) **[V]**.
- So bank-sync imports, statement backfills, auto-billed subscription rows (no `type` → expense), split-bill
  payer rows written by the counterparty and family/debt rows all satisfy "real expense" **[V shapes / I effect]**,
  diverging from `analytics.money_actions`.

### 4.3 Acquisition attribution — `20261010152745_profiles_acquisition_attribution.sql` (header: applied 10 Oct)
- Columns `acquisition_{source,medium,campaign,method,confidence,captured_at,recorded_at}` (`:53-61`);
  shape/enum CHECKs (`:70-87`) **[V]**.
- `acquisition_rank(method, confidence)` = confidence×10 + method rank (code/handoff 4, play referrer 3,
  appsflyer 2, deep_link 1); 'unknown' → 0 (`:92-106`) **[V]**.
- Only write path `record_acquisition()` SECURITY DEFINER, own row, anonymous refused (`:141-143`), first
  touch of equal strength wins (`:161-167`), device clock clamped to now (`:176`) **[V]**. Values are client
  asserted; the official client records code touches only after a server-confirmed redemption
  (`components/CreatorPromoCard.tsx:94-101`, `lib/referral.ts:369,385`, web handoff `app/_layout.tsx:1281`) **[V]**.
- NULL = account predates capture; 'unknown' = capture ran and saw nothing (`:24-28`) **[V]**.

### 4.4 Canonical views — `20261010152821_analytics_canonical_views.sql` (header: applied 10 Oct)
Schema `analytics`, usage revoked from public/anon/authenticated, service_role only; all views
`security_invoker` (`:35-37,332-336`) **[V]**. `analytics.safe_tz()` falls back to UTC for unknown zones (`:43-52`).

| View | Grain / definition | Exclusions | Time column |
|---|---|---|---|
| `account_labels` (`:58-170`) | one row per `auth.users` | none (labels only): `population` anonymous / registered_no_profile / internal / registered (`:74-79`); `account_confidence` uncertain if no profile, internal-email pattern not flagged, or demo-persona name (`:82-93`); `market`/`market_detail` from tz → region → currency (`:100-114`); `source_effective` = derived DB evidence (creator redemption > referral > web audit claim, `:158-170`) when strictly stronger than recorded (`:121-141`) | `auth_created_at` = auth.users.created_at; `profile_created_at` |
| `real_accounts` (`:177-179`) | population ∈ registered, registered_no_profile (268 on 10 Oct per `:18-28`) | anonymous, internal; uncertain KEPT | — |
| `anonymous_sessions` (`:185-188`) | population anonymous + `has_web_audit` | — | — |
| `money_action_candidates` (`:201-283`) | one row per transaction / weekly plan save / spend plan / goal plan of a real account; `action_kind` (`:215-224`), `excluded_reason` (`:225-242`), `is_inferred` (`:278-279`), `counts_strict` = no reason (`:280`), `counts_lenient` adds onboarding_entry + setup_plan_save (`:281`) | sample_row, setup_balance, `subscr%`, `split:%`, payday shape, `Refunded from%` income Goal, bank_account_id w/o `local:` id, ±10 min of setup | transactions: `recorded_at` (`:212`); weekly_plans: `saved_at` (client-supplied, `lib/plan/planRecovery.ts:8-11`); spend_plans: `created_at`; goal_plans: `accepted_at`. Local date + ISO Monday week in profile tz (`:272-273`) |
| `money_actions` (`:289-290`) | candidates where `counts_strict` | | |
| `weekly_value_activity` (`:293-299`) | per user × local week: `actions`, `active_days`, `kinds` | | `week_start` |
| `returning_weekly_value_users` (`:304-308`) | + `first_value_week`, `is_returning` = week > first value week | in-progress week flagged by scorecard (`scripts/ops/scorecard/returning_weekly_value.sql:31-34`) | |
| `account_first_value` (`:311-330`) | first strict / lenient action at or after `auth_created_at` | | `first_value_at` |

Numerators/denominators: the views give numerators; denominators are `real_accounts` (registered,
non-internal, incl. uncertain) — scorecards decide (`scripts/ops/scorecard/*.sql`) **[V]**.
`value_retention_w4.sql:24-25` uses `counts_lenient` **[V]**.

Caveats **[V/I as marked]**:
- `recorded_at` exists only from 18 Aug 2026; earlier rows were back-filled with `created_at`
  (`20260818130000…:16-18`) → pre-18-Aug weeks are on the financial/backdated date, not the action date **[V]**.
- `weekly_plans` keeps one row per user (latest save, upsert on user_id, `:247` comment;
  `lib/plan/planRecovery.ts:8-11`) and `goal_plans` the latest acceptance (`:262`) → historical plan saves
  are invisible → under-count for plan-only users **[V def / I effect]**.
- Misclassifications from §3: payday auto-save + round-ups counted as `pot_move`; client goal withdrawals
  excluded; debt payments from accounts excluded; removed-member refund and family member income counted
  for a user who did nothing **[V shapes / I effect]**.
- Statement backfill counts one action per row (inflates `actions`, not the weekly binary) **[I]**.
- The internal-email regex is inlined twice in the view (`:66-72`, `:144-152`) in addition to
  `is_internal_email()` and `scripts/posthog/lib.cjs` → drift risk; the view and that migration embed owner
  address fragments and seeded ids in repo text **[V]**.

---

## 5. Prior-audit leads re-checked

- "Typed purchase requires `source='manual'` and excludes category Subscriptions" (REPORT.md:1238): wrong as
  a provenance rule — bank-sync, Siri, chat, family, split, auto-billed rows all carry `source='manual'`, and
  auto-billed rows carry the subscription's own category (`20260908140000…:45`) **[V]**.
- "Send RevenueCat events to PostHog server-side" (F2, REPORT.md:1109): it already existed since July
  (5b210582) for 5 event types; the richer version is on main but (per commit/memory) not deployed **[V git / L]**.
- "PostHog subscription_started stops 29 Jun" (REPORT.md:177,653): not re-verified; see §1.2 hypotheses.

## 6. Open questions (need live, read-only checks)
1. Which revenuecat-webhook revision is deployed; is `POSTHOG_PROJECT_API_KEY` set for edge functions?
2. Is `ATLAS_CHECKIN_ENABLED` true and the atlas-checkin cron re-pointed? Same for payday-autosave.
3. Count enabled `auto_save_rules` (payday_sweep/roundup) and rows with merchant 'Payday auto-save'.
4. Live default of `transactions.type`.
5. Any real users with `eb_`/`tl_` rows (bank linking live)?
6. PostHog: split `subscription_started` by presence of `store`/`source` and by `environment`; count
   RevenueCat ledger rows with `app_user_id_kind <> 'uuid'`.
7. Origin of `lab_*` events and whether dashboards filter them out.
