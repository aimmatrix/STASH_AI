# Live data reliability evidence — PostHog 156279 + Supabase inilmwnucqhxdnznlidt

Pulled 2026-10-11 (~17:00 UTC). READ-ONLY: PostHog via `runHogQL` only (helper `hq.mjs` in this folder, imports
`scripts/posthog/client.mjs`, reads only the `POSTHOG_PERSONAL_API_KEY=` line of STASH_AI-main/.env, never prints it);
Supabase via MCP `execute_sql` SELECT-only (+ read-only `list_edge_functions`). Code read only from
`the behaviour-intel worktree` (origin/main f1dcad5b). Aggregates only; no ids, emails,
merchants or amounts were printed.

Every HogQL query text is saved verbatim in `q/*.sql` and in `hq.log` (appended on every successful run, incl. inline
`-e` queries). Supabase SQL is in `sb_queries.sql`. Raw result rows for the inventories are in `out/`.

Internal filter (PostHog): `person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')`.
"Non-internal" below = that filter only. It does NOT remove App Review / Play pre-launch devices, simulators or
never-signed-in owner devices (see H and C).
Account classes (Supabase): internal = `profiles.is_internal`; anonymous = `auth.users.is_anonymous` (reported
separately, never silently dropped); real = the rest. Totals today: real 268, internal 18, anonymous 26 (25 created in
last 30d).

Legend: **[V]** verified (live number or code line), **[I]** inferred. "missing data" = the event/property was never
sent; "no observed use" = instrumented and shipped but zero occurrences; "feature unavailable" = the platform/build
cannot produce it.

---

## A. Event inventory (q/a1, a2, a3, a4, a5, a6)

### 30 days [V]
| bucket | non-internal events | % | internal events | % |
|---|---|---|---|---|
| `$autocapture` | 11,981 | 51.0 | 9,147 | 41.8 |
| `$screen` | 2,360 | 10.0 | 3,308 | 15.1 |
| lifecycle (`Application Opened/Became Active/Backgrounded/Installed/Updated`) | 2,392 | 10.2 | 2,668 | 12.2 |
| custom (app + web Lab) | 6,151 | 26.2 | 5,493 | 25.1 |
| other `$` (`$set`, `$identify`) | 608 | 2.6 | 1,278 | 5.8 |
| **total** | **23,492** | | **21,894** | |

- 222 distinct event names in 30d; 186 custom names fired for ≥1 non-internal person, 27 only for internal persons.
- **Internal share [V]:** 8 internal persons emit 21,878 app events vs 21,713 from 203 non-internal app persons
  (q/a2): internal = ~50% of RN events in 30d and ~47% in 90d (45,127 vs 50,704; q/a4). Any chart without the
  internal filter is half owner/QA traffic.
- **No `$app_*` events exist [V]**: posthog-react-native 4.41.1 names lifecycle events `Application …`; queries keyed on
  `$app_opened` etc. will return zero.
- **Libraries [V]** (q/a2): `posthog-react-native` 21,713 ev / 203 p (non-int); `web` 1,774 ev / 72 p (24 names, all
  `lab_*`, the marketing-site Lab); no-`$lib` server events 5 ev / 2 p non-int (+18 `$set` on 2026-09-27, 18 persons,
  = internal backfill [I]).
- 90d (q/a4/a5): non-internal 50,704 events; 289 event names; 66 names seen in 90d but not in 30d.
- **Dashboard denominator inflation [V]:** `scripts/posthog/lib.cjs:133-135` base filter
  `(not startsWith(event,'$') or event='$screen')` has no `$lib` filter, so the "active users" denominator used by
  `setup.mjs` areaReach/featureReach counts **275** non-internal persons in 30d, of whom **72 are web-only Lab
  visitors** and only 203 are app persons (q/a6). Percent-of-active-users tiles are understated by ~26%.
- High-volume low-signal events [V]: `review_prompt_skipped` 30d 98 ev/20 p non-int + 368 ev from 4 internal persons;
  `copy_mode_active` 211/60 non-int + 420/8 int; `dashboard_layout_mode_applied` 37/17 non-int + 354/3 int;
  `habit_change_shown` 18/1 + 409/1; `budget_rebalance_shown` 9/2 + 206/3; `character_voice_played` 6/2 + 130/3.

## B. `$screen` names carrying ids (q/b1–b5)

90d `$screen` names that change under uuid/email/long-digit/alnum-code normalisation [V] (patterns only):

| normalised pattern | events | distinct raw values | persons | of which internal events | last seen |
|---|---|---|---|---|---|
| /goals/:uuid | 107 | 27 | 15 | 65 | 2026-10-07 |
| /split-bill/:uuid | 67 | 15 | 7 | 56 | 2026-09-24 |
| /goal-chat/:uuid | 63 | 6 | 8 | 50 | 2026-09-26 |
| /shopping-lists/:uuid | 32 | 18 | 3 | 31 | 2026-09-24 |
| /bank-account/:uuid | 21 | 10 | 5 | 11 | 2026-09-30 |
| /goal-journal/:uuid | 14 | 9 | 5 | 9 | 2026-10-03 |
| /family/chore/:uuid | 10 | 4 | 2 | 10 | 2026-08-07 |
| /split-bill/person/:uuid | 8 | 4 | 2 | 8 | 2026-09-24 |
| /debit-card/:uuid | 8 | 3 | 2 | 0 | 2026-09-24 |
| /split-bill/edit/:uuid | 6 | 2 | 2 | 6 | 2026-09-10 |
| /join-split/:code | 6 | 4 | 3 | 5 | 2026-09-21 |
| /challenges/:uuid, /family/monitor/:uuid, /split-bill/proof/:uuid, /credit-card/:uuid, /debit-card/manual/:uuid, /split-bill/assign/:uuid | 16 total | | | | ≤2026-09-24 |

- No email (`@`) or `?query` in `$screen_name` (30d, q/b3). `previous_screen` carried a raw uuid on 123 events in 30d,
  all `$screen` from binaries 2.0.4–2.3.0 (q/b5), last 2026-10-07.
- By binary (q/b2, 30d): raw-uuid screens only on 2.1.10, 2.2.4–2.2.8, 2.3.0 (iOS 140) and Android 2.3.0 (17);
  zero on 2.3.1+ binaries, which emit `:id`/`:code` instead. Normaliser is `lib/screenTimer.ts:49-72`
  (`normalizeScreenPath`, landed 476a1244 2026-09-29) used by `lib/analytics.ts:143-165`. [V]
- Old JS bundles keep leaking until those binaries/bundles die out; already-stored raw values stay in PostHog [I].
- `$autocapture` `elements_chain` (30d non-int, q/b4): 0 currency-amount text, 0 decimal amounts, 0 emails,
  5 chains with a uuid; only 827 / 11,981 (6.9%) carry a `ph-label`, 139 distinct labels (q/f5). [V]
- Other property leak [V]: `goal_reserve_notice` carries exact non-integer `required_per_day` and `reserved_per_day`
  on 11/11 events in 30d (q/c2) — sent by `app/(tabs)/goals/new.tsx:481-487` via `lib/analytics.ts:362-368`, contrary
  to the `amountBand` rule at `lib/analytics.ts:40-56`. With `days_left` it reveals the goal target size.
  `merchant_hash` appears on 3 scan-subscription events (hash, not name). PostHog GeoIP adds city, postal code and
  lat/long to every app event (key list q/c0) [V].

## C. Version coverage (q/c0, c1, c3, c4, c5, c6, c7, c8)

30d non-internal RN events by `$app_version`/`$app_build` (q/c3) [V]:

| ver | build | events | persons | screen_time | deep_link_opened | attribution_recorded | transaction_logged | notification_opened |
|---|---|---|---|---|---|---|---|---|
| 2.2.6 | 131 (iOS) | 6,713 | 61 | 13 | 0 | 0 | 9 | 0 |
| 2.3.0 | 140 (iOS) | 4,567 | 38 | 155 | 0 | 0 | 9 | 6 |
| 2.3.2 | 144 (iOS) | 2,822 | 16 | 250 | 0 | 1 | 11 | 3 |
| 2.3.3 | 145 (iOS) | 1,223 | 8 | 114 | 0 | 2 | 1 | 1 |
| 2.2.6 | 16 (Android) | 1,098 | 15 | 0 | 0 | 0 | 0 | 0 |
| 2.3.1 | 143 (iOS) | 1,053 | 30 | 95 | 0 | 0 | 1 | 0 |
| 2.3.0 | 17 (Android) | 865 | 7 | 0 | 0 | 0 | 0 | 1 |
| 2.2.4 | 129 | 645 | 6 | 0 | 0 | 0 | 14 | 0 |
| 2.2.6 | 15 (Android) | 603 | 9 | 0 | 0 | 0 | 0 | 0 |
| 2.2.5 | 130 | 575 | 11 | 0 | 0 | 0 | 0 | 0 |
| 2.1.10 | 111 | 516 | 7 | 0 | … | | | |
| others (2.0.4–2.3.3, 11 rows) | | ≤179 each | ≤8 each | 2.3.1/19: 25, 2.3.1/18: 12, 2.3.3/21: 16, 2.3.2/20: 10 | 0 | 0 | 0 | 0 |

Last 7 days (q/c4): persons on 2.3.1/143 27, 2.3.2/144 16, 2.3.0/140 13, 2.3.3/21 8, 2.3.3/145 8, 2.3.2/20 7,
2.3.1/18 7, 2.3.1/19 6, 2.2.6/16 3, 2.3.0/17 3, 2.2.6/131 1, 2.0.6/9 1.

- **`$app_version` is the native binary, not the JS bundle [V]**: `screen_time` (JS from 2026-09-29) appears on
  2.2.6/131 and 2.3.0/140 binaries via OTA, and the 2.3.0/140 binary shows both raw-uuid and normalised screens
  (q/b2). No OTA update id / bundle id is sent: the only registered super property is `market_device`
  (`lib/analyticsTraits.ts:118`), and the 7-day property-key list has no update/runtime key (q/c0). So "which
  version emits X" and OTA reach cannot be measured from PostHog. [V]
- **New-event coverage is version-biased [V]** (q/c8): `screen_time` reaches 1 of 85 persons on the 2.2.6 binary,
  7 of 45 on 2.3.0, 39/42 on 2.3.1, 21/23 on 2.3.2, 16/17 on 2.3.3. Medians computed from `screen_time` describe only
  ~85 of ~200 active app persons, skewed to newer installs.
- **No OS / device model [V]**: 30d non-internal RN events have `$os` null on all 21,720 (q/c1); no `$os_name`,
  `$os_version`, `$device_name`, `$device_manufacturer`, `$is_emulator` keys at all (q/c0). Cause [V]: `expo-device`
  is not in `package.json` (posthog-react-native ^4.41.1 at `package.json:77`) nor in `node_modules`, and the SDK only
  sets those keys when `OptionalExpoDevice` exists (`node_modules/posthog-react-native/dist/native-deps.js`,
  `getAppProperties`). Platform can only be inferred from build numbers (<100 = Android versionCode, ≥100 = iOS) [I].
  Simulator/emulator traffic cannot be filtered (no `$is_emulator`) — feature unavailable.
- `market_device` missing on 10,377 of 21,720 non-internal RN events (176 persons) — older JS (q/c1) [V].
- **Pre-launch/review devices [V numbers, I cause]** (q/c6): Android 2.3.2 build 20 (Play alpha only) has 7
  non-internal persons, all US, 0 identified; 2.2.6/15: 9 persons all US, 0 identified; builds 17–21 each add 6–8
  mostly-US anonymous persons. 30d non-internal app persons: US 59 (5 identified) vs GB 70 (30), NG 47 (22) (q/h4).
- `screen_time` sanity (q/c7): navigate 499 ev/61 p p50 3.6 s p90 36 s max exactly 1,800,000 ms (30-min cap);
  background 203 ev/59 p p50 16 s; 0 non-positive; 34 with `:id` screens. [V]

## D. Expense events vs Supabase transactions (q/d1–d6; D-SB1..5)

### PostHog `transaction_logged` [V]
- Properties: `category`, `amount_band`, `currency`, plus `surface`, `entry`, `named`, `backdated` on 2.3.x JS
  (`lib/analytics.ts:294-316`, `lib/afterExpenseLogged.ts:32-39`). There is no `source`/`method` property; `surface`
  is the closest.
- 30d non-internal (q/d1, d5): 45 events / 7 persons. With a surface: 22 ev / 6 p (`quick_expense` 21 — entry home 18,
  plan_card 1, whisper 1, none 1; `atlas_proposal` 1). No surface: 23 ev / 2 p.
- 90d non-internal: 132 ev / 10 p; only 22 have a surface; 110 have none (5 persons).
- `currency` mixes symbols and ISO codes (90d all persons, q/…inline): `£` 124, `₦` 109, `د.إ` 4, `$` 1, `₺` 1 vs
  `GBP` 3, `NGN` 1 — `Analytics.transactionLogged` callers pass a symbol (`components/QuickExpenseModal.tsx:437`,
  `lib/scanTransactions.ts:500`, `app/assistant/[id].tsx:1841`), `trackTransactionLogged` callers pass a code
  (`components/chat/ActionProposalCard.tsx:189`). `$` cannot be split USD/other.
- **Duplicates (same person, same event, identical props, ≤3 s)** (q/d2, d3): 90d non-internal 47 of 132 (3 persons);
  internal 17 of 111. All are surface-less rows: 39 on binary 2.0.8, 3 on 2.2.4, 3 on 2.1.10, 2 on 2.2.6.
  `quick_expense`/`atlas_proposal`/`dictation` duplicates = **0**. Every event has a distinct `uuid` (243/243, q/d4),
  so these are not SDK retries. Cause [V code]: `lib/scanTransactions.ts:500` emits one `transaction_logged` per
  imported scan row (expense **and income**: the call is outside the `isExpense` branch at :499), so a multi-row scan
  is a burst. [I] they are bursts of distinct rows, not double fires.
- `log_sheet_opened` vs `transaction_logged` by entry, 30d (q/d6): home 30 opened (7 p) → 18 logged (4 p).

### Supabase `transactions`, `recorded_at` (DB insert clock; `created_at` is the user-facing date) [V]
`recorded_at` is NULL on 0 rows created in 30d. 292 of 403 real rows recorded in 30d have `created_at` more than a
day before `recorded_at` (statement import/backdating), so `created_at` must not be used for activity.

| window | class | source | type | rows | accounts |
|---|---|---|---|---|---|
| 30d | real | statement_import | expense | 211 | 1 |
| 30d | real | manual | income | 72 | 30 |
| 30d | real | manual | expense | 56 | 13 |
| 30d | real | manual | transfer | 28 | 12 |
| 30d | real | statement_import | income | 27 | 1 |
| 30d | real | statement_scan | expense | 8 | 1 |
| 30d | real | statement_scan | income | 1 | 1 |
| 30d | internal | manual / statement_scan | expense+income+transfer | 178 | ≤6 |
| 30d | anonymous | any | any | 0 | 0 |
| 90d | real | manual | income / expense / transfer | 198 / 197 / 40 | 75 / 22 / 16 |
| 90d | real | statement_import | expense / income | 219 / 29 | 2 / 2 |
| 90d | real | statement_scan | expense / income | 8 / 1 | 1 / 1 |

No `adjustment` type and no `is_sample=true` rows in either window. Anonymous accounts wrote no transactions.

- 30d real manual expense (56 rows / 13 accounts) splits into: 41 rows with `external_id` (7 accts), 2 plain (2),
  12 savings/goal-category rows (8 accts — goal contributions written as `type='expense'`, e.g.
  `hooks/useGoalWithdrawals.ts:404`, which emit `goal_savings_added` 10 ev / 7 p, not `transaction_logged`), 1 debt.
  "Logged spend" (manual expense excluding pot/savings/goal/debt/loan categories): **30d real 43 rows / 8 accounts**;
  90d real 182 / 18; internal 30d 29 / 4.
- One account holds 27 of the 56 manual expense rows (48%); median 2 rows per account; 5 accounts logged once.
  Near-duplicate DB rows (same account/category/amount ≤3 s): 0. Rows within 1 h of sign-up: 1.

### Reconciliation (30d, non-internal/real) [V numbers, I interpretation]
| measure | PostHog | Supabase |
|---|---|---|
| typed/voice/Atlas logs | 22 events / 6 persons (with surface) | 43 logged-spend rows / 8 accounts |
| all `transaction_logged` | 45 events / 7 persons | 43 + 9 statement_scan rows; 9 accounts at most |
| goal contributions | `goal_savings_added` 10 / 7 | 12 rows / 8 accounts (`type=expense`) |
| bank statement import | none | 238 rows / 1 account |

Events ≈ half of rows, persons ≈ 6–7 of 8–9. Contributors [I]: identity split between the two internal flags
(PostHog `persons.is_internal` 19 persons vs DB 18 accounts); old-binary JS without `surface`; insert paths that never
fire the event (`lib/offlineQueue.ts:546` replay emits nothing itself; `lib/plan/planPersist.ts:206` onboarding spends fire
`onboarding_spends_saved` instead — 0 non-internal events in 30d; `lib/debtPayments.ts:78`; `components/BankImportScreen.tsx:1292`).
The earlier audit's "12 people vs 85" compared unlike things (all-time DB incl. income); in 30d the person gap is ~1–2.

## E. Ingestion lag (q/e1–e3) [V]
`_timestamp` and `inserted_at` are NOT exposed in HogQL (400 "Unable to resolve field"); `created_at` (ingestion row
time) is. Lag = `created_at - timestamp`, 30d non-internal:

| kind | events | p50 s | p90 s | p99 s | >1 min | >1 h | >1 d |
|---|---|---|---|---|---|---|---|
| rn_autocapture | 12,026 | 6 | 10 | 11 | 13 | 4 | 0 |
| rn_custom | 4,403 | 5 | 10 | 81 | 48 | 36 | 20 |
| rn_lifecycle | 2,417 | 1 | 10 | 495,255 | 116 | 98 | 52 |
| rn_screen | 2,380 | 5 | 10 | 186,896 | 48 | 39 | 25 |
| web | 1,774 | 3 | 4 | 4 | 0 | 0 | 0 |
| server (no $lib) | 5 | 0 | 2 | 3 | 0 | 0 | 0 |

Max lag ~16 days (1,395,441 s). Device-queue lag (`$sent_at - timestamp`, custom RN events): p50 4 s, p90 10 s,
124/4,403 (2.8%) queued >1 h. Late (>1 h) events are mostly `Application Backgrounded`, `$screen`,
`Application Opened` on 2.2.6/2.3.0 (q/e3) — consistent with the SDK flushing a persisted queue at next launch
(`lib/posthog.ts:24-30`: flushAt 20, flushInterval 10 s, maxQueueSize 1000) [I]. Effect: last-day/last-week counts
are ~1% low until next launches; lifecycle-based session/backgrounding metrics carry the heaviest tail.

## F. Purchases / subscriptions (q/f1–f5; F-SB1, F-SB2; list_edge_functions) [V]
- PostHog `subscription_started`: **0 events in the last 90 days, any lib**. All-2026: 33 ev / 28 p, 2026-04-15 →
  2026-06-29, client only (q/f1). `trial_started`, `subscription_cancelled`, `subscription_refunded`,
  `trial_converted`, `subscription_product_changed`: never seen. `free_trial_started` 6 ev Jun 15–29 only.
  `purchases_restored` 1 (internal).
- Client still fires it on success (`components/ProPaywallModal.tsx:422`, `components/onboarding/OfferStep.tsx:158`,
  defined `lib/analytics.ts:724`). Autocapture `paywall.purchase` taps in 90d: **0** (q/f4; plan 7/3, close 6/3,
  student 3/2 non-int).
- Supabase evidence of purchases in 90d: `recurring_payments` with `source='stash_pro'` created for **4 real users**
  (2026-07-29 → 2026-10-10; 5 all-time from 2026-06-19). `store_subscription_evidence`: 2 real users, paid, observed
  10–11 Oct. → Purchases happen that PostHog never records. [I] likely App Store offer-code redemptions / purchases
  outside the two modals, or results not reaching the success branch.
- Server-side events (no `$lib`, from `supabase/functions/revenuecat-webhook/index.ts:33-61,235-241,465` using
  `_shared/revenueCatAnalytics.ts:87-121`):
  - `subscription_expired` 5 ev / 5 p (2026-08-14 → 10-09), `subscription_billing_issue` 4 / 4, `subscription_renewed`
    1 / 1 (2026-10-10 16:53:22 UTC).
  - Before 10 Oct they lack `source`, `environment`, `rc_event_id` (older webhook format) — sandbox vs production is
    not distinguishable; one `subscription_expired` has `store=PROMOTIONAL` (a promo grant, not a paid sub) (q/f2).
  - `revenuecat-webhook` is version 60, deployed **2026-10-10 16:30:40 UTC**; `sync-entitlement` v34 deployed
    16:19:34 UTC (list_edge_functions). The `revenuecat_webhook_events` ledger has exactly **1 row ever** (RENEWAL,
    production, real user, processed, 1 attempt, received 2026-10-10 16:53:23) = the one PostHog
    `subscription_renewed` (ingest lag 3 s). Ledger did not exist before → no 90d DB baseline for webhook events.
  - `creator_subscription_events` (90d): BILLING_ISSUE, CANCELLATION, EXPIRATION on 2026-10-09 and RENEWAL on
    10-10 (1 each, real). PostHog has billing_issue + expired on 10-09 but **no `subscription_cancelled`** — the
    pre-v60 webhook did not emit cancellations [I].
- Paywall context: `paywall_viewed` 90d non-int 46 ev / 28 p; `trigger` set on 17/46 (37%); `arm`/`offering` on 43/46;
  `has_intro_price` never on `paywall_viewed` (q/f3).

## G. notification_opened / deep_link_opened / attribution_recorded (q/g1–g3; G-SB1) [V]
- `notification_opened` all-time: 15 ev / 8 p, first 2026-09-28. 30d non-int 10 ev / 7 p. Property coverage (90d):
  `kind=unknown` on 4/10 non-int; `touch_key` null on 2, `unknown` on 3; `destination=typed` on 7; `cold_start=true` on
  9/10. Kinds seen: app_update 2, checkin 2, friend_request 1, lifecycle:inactive_2d 1, logging_reminder 1,
  goal_chat_message 1. Defined `lib/analytics.ts:964-965`, wired `app/_layout.tsx:923`.
- Push denominator: `push_tickets` only starts 2026-10-11 (58 rows, 54 `notify-goal-chat-message`, 4
  `notify-goal-contribution`) → no send baseline before today; `push_tokens` for non-internal users: **63 users, all
  `ios`, zero Android** → Android opens are a feature-unavailable zero, not "no use".
- `deep_link_opened`: **0 events in 90d** (all persons). Code `lib/analytics.ts:972-978`, wired `app/_layout.tsx:1224`,
  shipped 2026-09-29 (476a1244); fires only for links carrying `utm_*`/`touch_key`. = no observed use (cannot
  distinguish "no tagged links opened" from a broken path without a known test).
- `attribution_recorded`: 3 ev / 3 p (2026-10-10 20:46 → 10-11 16:35), versions 2.3.2/2.3.3, **all
  source=unknown, method=unknown, confidence=unknown, campaign empty, capture_lag_days ≥7** (late capture after
  update), 1 with `anonymous=true`. Shipped d5db627f 2026-10-10. Person properties: `acquisition_source` on 4 of 501
  PostHog persons; `market` on 37; `is_internal` on 49 (19 true).

## H. Anonymous (never identified) persons (q/h1–h8; H-SB1, H-SB2) [V]
- PostHog app persons, non-internal: 30d 203 → **131 never identified (65%)**, 45 identified from first event,
  27 identified later in-window. 90d: 311 → 166 never (53%), 57 from first event, 88 later.
- Installs: 30d 104 persons with `Application Installed`, **86 (83%) never identified**; 90d 166 → 112 (67%).
- Web Lab: 72 persons, 100% never identified (no identify on web).
- Country split of 30d app persons (identified): GB 70 (30), US 59 (5), NG 47 (22), AE 8 (4), EG 8 (6).
  US anonymous ≈ review/pre-launch devices [I].
- SDK runs in identified-only person mode [V]: anonymous custom/lifecycle/`$screen` events carry
  `$process_person_profile=false` (2,961 ev / 165 p in 30d), but `$autocapture` (21,159 ev / 184 p) carries neither
  `$is_identified` nor `$process_person_profile` because posthog-core's `autocapture()` bypasses `capture()`
  (`node_modules/@posthog/core/dist/posthog-core.js:193-226`, flag set at :200 only in `capture`). [I] anonymous
  devices still get person profiles via autocapture. 27 of 104 30d installers did later merge (identified_later), so
  anonymous→identified merging does work.
- Supabase anonymous auth users: 26 total, 25 created in last 30d; they wrote 0 transactions. They are not mapped to
  PostHog persons (code avoids identifying the anonymous session: `lib/analytics.ts:81-88` `setIncomeModeProperty` guard).
- Sign-up accounting: DB real accounts created 30d = 12 (apple 6, google 5, email 1); PostHog `sign_up` 30d non-int =
  13 (apple 8, google 5, email 0). 90d: DB 52 real (+4 internal, +26 anonymous); PostHog 78 events / 61 persons —
  **16 persons fired email `sign_up` twice within 3 s** (binaries 2.0.6 ×14 Jul 22–28, 2.1.3 ×2 Aug 13), + 1 pair 1–60
  min apart (anon then identified). DB counts exclude deleted accounts, so some excess is real-but-deleted [I].

---

## Separation of absence types
- **Missing data (never sent):** `$os`/device model/emulator flag (no expo-device); OTA bundle id; `source`/
  `environment` on pre-10-Oct server subscription events; subscription_started for 4 DB purchasers; webhook ledger
  before 10 Oct; push send log before 11 Oct; `trigger` on 63% of paywall views; `surface` on 110/132 90d
  `transaction_logged`.
- **No observed use:** `deep_link_opened` (0/90d); `trial_started`/`subscription_cancelled` server events (no
  qualifying store events since v60 deploy, 1 day); `paywall.purchase` tap (0/90d).
- **Feature unavailable:** Android push → `notification_opened` (0 Android push tokens); `screen_time`/`attribution_recorded`
  on JS bundles before 29 Sep / 10 Oct; web Lab persons can never identify.

## Leads from the 2026-10-09 audit, re-checked
- "subscription_started last fired 29 Jun" — confirmed (still true today, 0 in 90d).
- "No OS on app events" — confirmed and root-caused (expo-device absent).
- "transaction_logged undercounts (12 vs 85)" — partly: in a like-for-like 30d window PostHog sees 6–7 loggers vs
  8–9 in DB; event count is about half of rows.
- "paywall context on ~7% of views" — now 37% have `trigger` in 90d (newer JS adds it).
- "screen_time started 30 Sep" — confirmed (first non-internal 2026-10-01; internal 2026-09-30).
- "review_prompt_skipped is noise" — confirmed (mostly internal).

## Appendix A: HogQL query log (verbatim, run order; copied from hq.log)

```sql

---
2026-10-11T17:02:18.496Z 679ms rows=1
SELECT count() AS c, min(timestamp) AS mn, max(timestamp) AS mx FROM events WHERE timestamp > now() - INTERVAL 30 DAY

---
2026-10-11T17:02:32.660Z 835ms rows=222
SELECT
  event,
  countIf(NOT is_int) AS ev_ext,
  uniqIf(person_id, NOT is_int) AS p_ext,
  countIf(is_int) AS ev_int,
  uniqIf(person_id, is_int) AS p_int,
  minIf(timestamp, NOT is_int) AS first_ext,
  maxIf(timestamp, NOT is_int) AS last_ext
FROM (
  SELECT event, person_id, timestamp,
    person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int
  FROM events
  WHERE timestamp > now() - INTERVAL 30 DAY
)
GROUP BY event
ORDER BY ev_ext DESC
LIMIT 1000


---
2026-10-11T17:02:49.955Z 843ms rows=5
SELECT
  toString(properties.$lib) AS lib,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  count() AS ev, uniq(person_id) AS p, uniq(event) AS n_event_names
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
GROUP BY lib, is_int
ORDER BY ev DESC
LIMIT 100


---
2026-10-11T17:02:50.774Z 766ms rows=27
SELECT toString(properties.$lib) AS lib, event, count() AS ev, uniq(person_id) AS p
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
  AND toString(properties.$lib) != 'posthog-react-native'
GROUP BY lib, event
ORDER BY ev DESC
LIMIT 300


---
2026-10-11T17:03:26.138Z 782ms rows=11
SELECT
  multiIf(event = '$autocapture', 'autocapture', event = '$screen', 'screen',
          event LIKE 'Application %' OR startsWith(event, '$app_'), 'lifecycle',
          startsWith(event, '$'), 'other_$', startsWith(event, 'lab_'), 'custom_web_lab', 'custom') AS cat,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  count() AS ev, uniq(person_id) AS p, uniq(event) AS names
FROM events
WHERE timestamp > now() - INTERVAL 90 DAY
GROUP BY cat, is_int
ORDER BY is_int, ev DESC
LIMIT 50


---
2026-10-11T17:03:27.187Z 996ms rows=289
SELECT event,
  countIf(NOT is_int) AS ev_ext, uniqIf(person_id, NOT is_int) AS p_ext,
  countIf(is_int) AS ev_int, uniqIf(person_id, is_int) AS p_int,
  min(timestamp) AS first_any, max(timestamp) AS last_any
FROM (
  SELECT event, person_id, timestamp,
    person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int
  FROM events WHERE timestamp > now() - INTERVAL 90 DAY
)
GROUP BY event ORDER BY ev_ext DESC LIMIT 1000


---
2026-10-11T17:03:42.606Z 887ms rows=10
SELECT event, toString(properties.$lib) AS lib, count() AS ev, uniq(person_id) AS p, min(timestamp) AS first_ts, max(timestamp) AS last_ts
FROM events
WHERE event IN ('subscription_started','trial_started','free_trial_started','subscription_renewed','subscription_expired','subscription_billing_issue','subscription_cancelled','subscription_refunded','trial_converted','subscription_product_changed','purchases_restored','paywall_viewed','paywall_purchase_tapped','pro_gate_viewed','deep_link_opened','attribution_recorded','notification_opened')
  AND timestamp > toDateTime('2026-01-01 00:00:00')
GROUP BY event, lib ORDER BY event, lib LIMIT 200


---
2026-10-11T17:03:53.693Z 912ms rows=17
SELECT norm, count() AS ev, uniq(raw) AS distinct_raw_values, uniq(person_id) AS p,
  countIf(is_int) AS ev_int, min(timestamp) AS first_ts, max(timestamp) AS last_ts
FROM (
  SELECT person_id, timestamp,
    toString(properties.$screen_name) AS raw,
    person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
    replaceRegexpAll(
      replaceRegexpAll(
        replaceRegexpAll(
          replaceRegexpAll(toString(properties.$screen_name),
            '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', ':uuid'),
          '[^/?&=]*@[^/?&=]*', ':email'),
        '[0-9]{5,}', ':num'),
      '(^|/)[A-Za-z0-9_.-]*[0-9][A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*|(^|/)[A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*[0-9][A-Za-z0-9_.-]*', '\\1\\2:code') AS norm
  FROM events
  WHERE event = '$screen' AND timestamp > now() - INTERVAL 90 DAY
)
WHERE norm != raw
GROUP BY norm ORDER BY ev DESC LIMIT 200


---
2026-10-11T17:04:10.321Z 783ms rows=25
SELECT toString(properties.$app_version) AS ver, toString(properties.$app_build) AS build,
  countIf(match(toString(properties.$screen_name), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) AS raw_uuid_ev,
  countIf(match(toString(properties.$screen_name), ':id|:code')) AS normalised_ev,
  count() AS screen_ev, max(timestamp) AS last_ts
FROM events
WHERE event = '$screen' AND timestamp > now() - INTERVAL 30 DAY
GROUP BY ver, build ORDER BY screen_ev DESC LIMIT 100


---
2026-10-11T17:04:11.228Z 851ms rows=1
SELECT
  countIf(match(toString(properties.previous_screen), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) AS prev_uuid,
  countIf(match(toString(properties.previous_screen), '@')) AS prev_at,
  countIf(match(toString(properties.screen), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) AS screen_prop_uuid,
  countIf(match(toString(properties.$screen_name), '@')) AS screen_at,
  countIf(match(toString(properties.$screen_name), '\\?')) AS screen_query,
  countIf(event='$autocapture' AND match(toString(properties.$el_text), '@')) AS autocap_text_at,
  countIf(event='$autocapture' AND match(toString(properties.$el_text), '[£$€₦][ ]?[0-9]')) AS autocap_text_money,
  countIf(event='$autocapture') AS autocap_total,
  countIf(event='$autocapture' AND toString(properties.$el_text) != '') AS autocap_with_text
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY


---
2026-10-11T17:04:26.222Z 755ms rows=1
SELECT
  count() AS autocap_total,
  countIf(elements_chain != '') AS with_chain,
  countIf(match(elements_chain, '[£$€₦]\\s?[0-9]')) AS chain_currency_amount,
  countIf(match(elements_chain, '[0-9]+\\.[0-9]{2}')) AS chain_decimal_amount,
  countIf(match(elements_chain, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}')) AS chain_email,
  countIf(match(elements_chain, '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) AS chain_uuid,
  countIf(match(elements_chain, 'ph-label')) AS chain_ph_label,
  countIf(match(elements_chain, 'text=')) AS chain_has_text_attr,
  uniq(person_id) AS p
FROM events
WHERE event = '$autocapture' AND timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')


---
2026-10-11T17:04:27.223Z 947ms rows=6
SELECT event, toString(properties.$app_version) AS ver, count() AS ev, max(timestamp) AS last_ts
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
  AND match(toString(properties.previous_screen), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')
GROUP BY event, ver ORDER BY ev DESC LIMIT 50


---
2026-10-11T17:04:36.462Z 503ms rows=181
SELECT arrayJoin(JSONExtractKeys(properties)) AS k, count() AS ev, uniq(event) AS n_events
FROM events
WHERE timestamp > now() - INTERVAL 7 DAY AND toString(properties.$lib) = 'posthog-react-native'
GROUP BY k ORDER BY ev DESC LIMIT 300


---
2026-10-11T17:04:54.035Z 1300ms rows=3
SELECT toString(properties.$device_type) AS device_type, toString(properties.$os) AS os, toString(properties.market_device) AS market_device,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY device_type, os, market_device ORDER BY ev DESC LIMIT 50


---
2026-10-11T17:04:54.967Z 878ms rows=7
SELECT event,
  countIf(JSONHas(properties, 'required_per_day')) AS has_rpd,
  countIf(JSONHas(properties, 'reserved_per_day')) AS has_respd,
  countIf(JSONHas(properties, 'filled_amount')) AS has_filled,
  countIf(JSONHas(properties, 'capacity')) AS has_capacity,
  countIf(JSONHas(properties, 'merchant_hash')) AS has_mhash,
  countIf(JSONHas(properties, 'amount_bucket')) AS has_abucket,
  countIf(JSONType(properties, 'required_per_day') = 'Double' OR JSONType(properties, 'reserved_per_day') = 'Double' OR JSONType(properties, 'filled_amount') = 'Double' OR JSONType(properties, 'capacity') = 'Double') AS non_integer_numeric,
  countIf(JSONType(properties, 'required_per_day') IN ('Int64','UInt64','Double') OR JSONType(properties, 'reserved_per_day') IN ('Int64','UInt64','Double') OR JSONType(properties, 'filled_amount') IN ('Int64','UInt64','Double') OR JSONType(properties, 'capacity') IN ('Int64','UInt64','Double')) AS numeric_any
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
  AND (JSONHas(properties, 'required_per_day') OR JSONHas(properties, 'reserved_per_day') OR JSONHas(properties, 'filled_amount') OR JSONHas(properties, 'capacity') OR JSONHas(properties, 'merchant_hash') OR JSONHas(properties, 'amount_bucket'))
GROUP BY event ORDER BY event LIMIT 50


---
2026-10-11T17:05:11.356Z 679ms rows=22
SELECT toString(properties.$app_version) AS ver, toString(properties.$app_build) AS build,
  count() AS ev, uniq(person_id) AS p,
  countIf(event = 'screen_time') AS screen_time_ev,
  countIf(event = 'deep_link_opened') AS deep_link_ev,
  countIf(event = 'attribution_recorded') AS attribution_ev,
  countIf(event = 'transaction_logged') AS txn_logged_ev,
  countIf(event = 'notification_opened') AS notif_opened_ev,
  countIf(event = 'first_home_visit') AS first_home_visit_ev,
  min(timestamp) AS first_ts, max(timestamp) AS last_ts
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ver, build ORDER BY ev DESC LIMIT 100


---
2026-10-11T17:05:12.268Z 860ms rows=12
SELECT toString(properties.$app_version) AS ver, toString(properties.$app_build) AS build,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE timestamp > now() - INTERVAL 7 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ver, build ORDER BY p DESC LIMIT 100


---
2026-10-11T17:05:36.771Z 944ms rows=13
SELECT event,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  toString(properties.kind) AS kind, toString(properties.action) AS action, toString(properties.cold_start) AS cold_start,
  toString(properties.destination) AS destination, toString(properties.touch_key) AS touch_key,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE event = 'notification_opened' AND timestamp > now() - INTERVAL 90 DAY
GROUP BY event, is_int, kind, action, cold_start, destination, touch_key ORDER BY ev DESC LIMIT 100


---
2026-10-11T17:05:37.278Z 453ms rows=3
SELECT toString(properties.source) AS source, toString(properties.medium) AS medium,
  JSONHas(properties, 'campaign') AND toString(properties.campaign) != '' AS has_campaign,
  toString(properties.method) AS method, toString(properties.confidence) AS confidence,
  toString(properties.replaced_method) AS replaced_method, toString(properties.anonymous) AS anonymous,
  multiIf(JSONType(properties, 'capture_lag_days') IN ('Int64','UInt64','Double'), multiIf(toFloat(properties.capture_lag_days) < 1, '<1d', toFloat(properties.capture_lag_days) < 7, '1-7d', '7d+'), 'null') AS lag_band,
  toString(properties.$app_version) AS ver,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE event = 'attribution_recorded' AND timestamp > now() - INTERVAL 30 DAY
GROUP BY source, medium, has_campaign, method, confidence, replaced_method, anonymous, lag_band, ver ORDER BY ev DESC LIMIT 50


---
2026-10-11T17:05:37.737Z 405ms rows=1
SELECT
  countIf(JSONHas(properties, 'acquisition_source')) AS has_acq_source,
  countIf(JSONHas(properties, 'install_source')) AS has_install_source,
  countIf(JSONHas(properties, 'attribution_source')) AS has_attr_source,
  countIf(JSONHas(properties, 'is_internal')) AS has_is_internal_any,
  countIf(toString(properties.is_internal) = 'true') AS internal_true,
  countIf(JSONHas(properties, 'market')) AS has_market,
  count() AS persons_total
FROM persons


---
2026-10-11T17:05:52.285Z 612ms rows=2
SELECT lib_kind,
  count() AS persons,
  countIf(first_ident_ts IS NULL AND n_identify = 0) AS never_identified,
  countIf(first_ident_ts IS NOT NULL AND first_ident_ts <= first_ts) AS identified_from_first_event,
  countIf(first_ident_ts IS NOT NULL AND first_ident_ts > first_ts) AS identified_later,
  countIf(first_ident_ts IS NULL AND n_identify > 0) AS identify_event_but_no_flag,
  countIf(has_installed) AS with_install_event,
  countIf(has_installed AND first_ident_ts IS NULL AND n_identify = 0) AS installed_never_identified
FROM (
  SELECT person_id,
    if(countIf(toString(properties.$lib) = 'web') > 0, 'web', 'app') AS lib_kind,
    min(timestamp) AS first_ts,
    minIf(timestamp, toString(properties.$is_identified) = 'true') AS first_ident_ts_raw,
    if(countIf(toString(properties.$is_identified) = 'true') > 0, first_ident_ts_raw, NULL) AS first_ident_ts,
    countIf(event = '$identify') AS n_identify,
    countIf(event = 'Application Installed') > 0 AS has_installed
  FROM events
  WHERE timestamp > now() - INTERVAL 90 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
    AND toString(properties.$lib) IN ('posthog-react-native', 'web')
  GROUP BY person_id
)
GROUP BY lib_kind
LIMIT 10


---
2026-10-11T17:05:52.945Z 604ms rows=2
SELECT lib_kind,
  count() AS persons,
  countIf(first_ident_ts IS NULL AND n_identify = 0) AS never_identified,
  countIf(first_ident_ts IS NOT NULL AND first_ident_ts <= first_ts) AS identified_from_first_event,
  countIf(first_ident_ts IS NOT NULL AND first_ident_ts > first_ts) AS identified_later,
  countIf(first_ident_ts IS NULL AND n_identify > 0) AS identify_event_but_no_flag,
  countIf(has_installed) AS with_install_event,
  countIf(has_installed AND first_ident_ts IS NULL AND n_identify = 0) AS installed_never_identified
FROM (
  SELECT person_id,
    if(countIf(toString(properties.$lib) = 'web') > 0, 'web', 'app') AS lib_kind,
    min(timestamp) AS first_ts,
    minIf(timestamp, toString(properties.$is_identified) = 'true') AS first_ident_ts_raw,
    if(countIf(toString(properties.$is_identified) = 'true') > 0, first_ident_ts_raw, NULL) AS first_ident_ts,
    countIf(event = '$identify') AS n_identify,
    countIf(event = 'Application Installed') > 0 AS has_installed
  FROM events
  WHERE timestamp > now() - INTERVAL 30 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
    AND toString(properties.$lib) IN ('posthog-react-native', 'web')
  GROUP BY person_id
)
GROUP BY lib_kind
LIMIT 10


---
2026-10-11T17:06:03.962Z 574ms rows=6
SELECT toString(properties.$process_person_profile) AS ppp, toString(properties.$is_identified) AS is_ident, toString(properties.$lib) AS lib, count() AS ev, uniq(person_id) AS p, uniq(event) AS names
FROM events WHERE timestamp > now() - INTERVAL 30 DAY
GROUP BY ppp, is_ident, lib ORDER BY ev DESC LIMIT 30


---
2026-10-11T17:06:04.705Z 687ms rows=12
SELECT country, count() AS persons, countIf(identified) AS identified
FROM (
  SELECT person_id, any(toString(properties.$geoip_country_code)) AS country,
    countIf(toString(properties.$is_identified) = 'true') > 0 AS identified
  FROM events
  WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
  GROUP BY person_id
) GROUP BY country ORDER BY persons DESC LIMIT 20


---
2026-10-11T17:06:19.467Z 489ms rows=25
SELECT event, toString(properties.$is_identified) AS ii, toString(properties.$process_person_profile) AS ppp, count() AS ev, uniq(person_id) AS p FROM events WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native' AND (properties.$is_identified IS NULL OR toString(properties.$process_person_profile) = 'false') GROUP BY event, ii, ppp ORDER BY ev DESC LIMIT 40

---
2026-10-11T17:06:57.856Z 1592ms rows=14
SELECT
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  ifNull(toString(properties.surface), '(none)') AS surface, ifNull(toString(properties.entry), '(none)') AS entry,
  ifNull(toString(properties.named), '(none)') AS named, ifNull(toString(properties.backdated), '(none)') AS backdated,
  JSONHas(properties, 'currency') AND toString(properties.currency) != '' AS has_currency,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 30 DAY
GROUP BY is_int, surface, entry, named, backdated, has_currency
ORDER BY is_int, ev DESC LIMIT 100


---
2026-10-11T17:06:58.676Z 767ms rows=2
SELECT is_int, count() AS events, countIf(dt <= 3) AS dup_within_3s, uniqIf(person_id, dt <= 3) AS persons_with_dups
FROM (
  SELECT person_id, is_int,
    dateDiff('second', lagInFrame(timestamp) OVER (PARTITION BY person_id, props_key ORDER BY timestamp ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), timestamp) AS dt0,
    if(row_number() OVER (PARTITION BY person_id, props_key ORDER BY timestamp) = 1, 999999, dt0) AS dt
  FROM (
    SELECT person_id, timestamp,
      person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
      concat(toString(properties.category), '|', toString(properties.amount_band), '|', toString(properties.currency), '|', ifNull(toString(properties.surface),''), '|', ifNull(toString(properties.entry),''), '|', ifNull(toString(properties.named),'')) AS props_key
    FROM events
    WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY
  )
)
GROUP BY is_int LIMIT 10


---
2026-10-11T17:07:10.862Z 717ms rows=29
SELECT is_int, surface, ver, count() AS events, countIf(dt <= 3) AS dup_within_3s, countIf(dt_any <= 3) AS within_3s_of_any_txn_event, uniq(person_id) AS p
FROM (
  SELECT person_id, is_int, surface, ver,
    if(row_number() OVER (PARTITION BY person_id, props_key ORDER BY timestamp) = 1, 999999,
       dateDiff('second', lagInFrame(timestamp) OVER (PARTITION BY person_id, props_key ORDER BY timestamp ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), timestamp)) AS dt,
    if(row_number() OVER (PARTITION BY person_id ORDER BY timestamp) = 1, 999999,
       dateDiff('second', lagInFrame(timestamp) OVER (PARTITION BY person_id ORDER BY timestamp ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), timestamp)) AS dt_any
  FROM (
    SELECT person_id, timestamp,
      person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
      ifNull(toString(properties.surface), '(none)') AS surface,
      toString(properties.$app_version) AS ver,
      concat(toString(properties.category), '|', toString(properties.amount_band), '|', toString(properties.currency), '|', ifNull(toString(properties.surface),''), '|', ifNull(toString(properties.entry),''), '|', ifNull(toString(properties.named),'')) AS props_key
    FROM events
    WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY
  )
)
GROUP BY is_int, surface, ver ORDER BY is_int, events DESC LIMIT 100


---
2026-10-11T17:07:11.453Z 534ms rows=1
SELECT count() AS ev, uniq(uuid) AS distinct_uuids, uniq(person_id, timestamp, toString(properties)) AS distinct_person_ts_props
FROM events WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY


---
2026-10-11T17:07:27.974Z 490ms rows=10
SELECT ifNull(toString(properties.surface),'(none)') AS surface, toString(properties.currency) AS currency, count() AS ev FROM events WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY GROUP BY surface, currency ORDER BY ev DESC LIMIT 30

---
2026-10-11T17:08:46.175Z 662ms rows=4
SELECT event, count() AS ev, uniq(person_id) AS p, max(timestamp) AS last_ts FROM events WHERE event IN ('onboarding_spends_saved','goal_savings_added','debt_payment_logged','voice_expense_logged','transaction_log_undone','log_sheet_opened','quick_expense_category_suggested','expense_receipt_scanned') AND timestamp > now() - INTERVAL 30 DAY AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') GROUP BY event ORDER BY ev DESC LIMIT 20

---
2026-10-11T17:09:16.886Z 654ms rows=4
SELECT w, has_surface, count() AS ev, uniq(person_id) AS p, uniqIf(person_id, ident) AS p_identified
FROM (
  SELECT person_id, JSONHas(properties, 'surface') AS has_surface, toString(properties.$is_identified) = 'true' AS ident,
    arrayJoin(if(timestamp > now() - INTERVAL 30 DAY, ['30d','90d'], ['90d'])) AS w
  FROM events
  WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
)
GROUP BY w, has_surface ORDER BY w, has_surface LIMIT 10


---
2026-10-11T17:09:17.512Z 570ms rows=5
SELECT toString(properties.entry) AS entry, countIf(event='log_sheet_opened') AS opened, countIf(event='transaction_logged') AS logged,
  uniqIf(person_id, event='log_sheet_opened') AS p_opened, uniqIf(person_id, event='transaction_logged') AS p_logged
FROM events
WHERE event IN ('log_sheet_opened','transaction_logged') AND timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY entry ORDER BY opened DESC LIMIT 30


---
2026-10-11T17:09:29.750Z 392ms rows=1
SELECT created_at, timestamp FROM events WHERE timestamp > now() - INTERVAL 1 DAY LIMIT 1

---
2026-10-11T17:09:42.159Z 765ms rows=7
SELECT
  multiIf(toString(properties.$lib) = 'web', 'web', properties.$lib IS NULL, 'server(no $lib)', event = '$autocapture', 'rn_autocapture', event = '$screen', 'rn_screen', event LIKE 'Application %', 'rn_lifecycle', startsWith(event, '$'), 'rn_other_$', 'rn_custom') AS kind,
  count() AS ev,
  quantile(0.5)(dateDiff('second', timestamp, created_at)) AS p50_s,
  quantile(0.9)(dateDiff('second', timestamp, created_at)) AS p90_s,
  quantile(0.99)(dateDiff('second', timestamp, created_at)) AS p99_s,
  max(dateDiff('second', timestamp, created_at)) AS max_s,
  countIf(dateDiff('second', timestamp, created_at) > 60) AS over_1m,
  countIf(dateDiff('second', timestamp, created_at) > 3600) AS over_1h,
  countIf(dateDiff('second', timestamp, created_at) > 86400) AS over_1d,
  countIf(dateDiff('second', timestamp, created_at) < -60) AS negative_over_1m
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY kind ORDER BY ev DESC LIMIT 20


---
2026-10-11T17:09:53.590Z 708ms rows=1
SELECT
  count() AS ev,
  countIf(properties.$sent_at IS NOT NULL) AS with_sent_at,
  quantile(0.5)(dateDiff('second', timestamp, properties.$sent_at)) AS p50_queue_s,
  quantile(0.9)(dateDiff('second', timestamp, properties.$sent_at)) AS p90_queue_s,
  quantile(0.99)(dateDiff('second', timestamp, properties.$sent_at)) AS p99_queue_s,
  countIf(dateDiff('second', timestamp, properties.$sent_at) > 3600) AS queued_over_1h,
  countIf(dateDiff('second', timestamp, created_at) > 86400) AS ingested_over_1d_late,
  countIf(dateDiff('second', timestamp, created_at) > 86400 AND timestamp > now() - INTERVAL 7 DAY) AS late_1d_in_last7d
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND NOT startsWith(event, '$') AND event NOT LIKE 'Application %'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')


---
2026-10-11T17:09:54.171Z 517ms rows=25
SELECT event, count() AS late_ev, uniq(person_id) AS p, toString(properties.$app_version) AS ver
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND dateDiff('second', timestamp, created_at) > 3600
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY event, ver ORDER BY late_ev DESC LIMIT 25


---
2026-10-11T17:11:07.477Z 2715ms rows=10
SELECT event, toDate(timestamp) AS day, toString(properties.source) AS source, toString(properties.environment) AS environment,
  JSONHas(properties, 'rc_event_id') AS has_rc_event_id, JSONHas(properties, 'plan') AS has_plan, JSONHas(properties, 'price') AS has_price,
  toString(properties.store) AS store, toString(properties.$is_identified) AS is_ident,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  dateDiff('second', timestamp, created_at) AS ingest_lag_s
FROM events
WHERE event IN ('subscription_renewed','subscription_expired','subscription_billing_issue','subscription_cancelled','subscription_started','trial_started')
  AND properties.$lib IS NULL AND timestamp > toDateTime('2026-07-01 00:00:00')
ORDER BY timestamp LIMIT 50


---
2026-10-11T17:11:08.638Z 1110ms rows=4
SELECT event, count() AS ev, uniq(person_id) AS p, min(timestamp) AS first_ts, max(timestamp) AS last_ts FROM events WHERE properties.$lib IS NULL AND timestamp > now() - INTERVAL 90 DAY GROUP BY event ORDER BY ev DESC LIMIT 30

---
2026-10-11T17:11:19.532Z 1997ms rows=8
SELECT toString(properties.$app_version) AS ver,
  count() AS ev, uniq(person_id) AS p,
  countIf(JSONHas(properties, 'trigger') AND toString(properties.trigger) != '') AS with_trigger,
  countIf(JSONHas(properties, 'arm') OR JSONHas(properties, 'offering')) AS with_arm_or_offering,
  countIf(JSONHas(properties, 'has_intro_price')) AS with_intro_flag
FROM events
WHERE event = 'paywall_viewed' AND timestamp > now() - INTERVAL 90 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ver ORDER BY ev DESC LIMIT 30


---
2026-10-11T17:11:21.955Z 2362ms rows=33
SELECT event, count() AS ev, uniq(person_id) AS p FROM events WHERE (event ILIKE '%paywall%' OR event ILIKE '%purchase%' OR event ILIKE '%subscri%' OR event ILIKE '%trial%' OR event ILIKE '%pro_%') AND timestamp > now() - INTERVAL 90 DAY AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') GROUP BY event ORDER BY ev DESC LIMIT 50

---
2026-10-11T17:11:34.839Z 4542ms rows=6
SELECT extract(elements_chain, 'ph-label="?(paywall[.][a-z_.]+)') AS label,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  count() AS taps, uniq(person_id) AS p, max(timestamp) AS last_ts
FROM events
WHERE event = '$autocapture' AND timestamp > now() - INTERVAL 90 DAY AND elements_chain LIKE '%paywall.%'
GROUP BY label, is_int ORDER BY taps DESC LIMIT 30


---
2026-10-11T17:11:36.829Z 1925ms rows=1
SELECT
  countIf(elements_chain LIKE '%ph-label%') AS labelled, count() AS total, uniq(extract(elements_chain, 'ph-label="?([A-Za-z0-9_.-]+)')) AS distinct_labels
FROM events
WHERE event = '$autocapture' AND timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')


---
2026-10-11T17:11:53.260Z 1968ms rows=2
SELECT toString(properties.$app_namespace) AS ns, toString(properties.$app_name) AS app_name,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  count() AS ev, uniq(person_id) AS p
FROM events WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
GROUP BY ns, app_name, is_int ORDER BY ev DESC LIMIT 20


---
2026-10-11T17:11:58.855Z 1454ms rows=10
SELECT toString(properties.$app_version) AS ver, toString(properties.$app_build) AS build,
  uniq(person_id) AS p,
  uniqIf(person_id, toString(properties.$is_identified) = 'true') AS p_identified,
  groupUniqArray(toString(properties.$geoip_country_code)) AS countries
FROM events WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND toIntOrZero(toString(properties.$app_build)) < 100
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ver, build ORDER BY ver, build LIMIT 30


---
2026-10-11T17:12:13.274Z 1088ms rows=2
SELECT toString(properties.ended_by) AS ended_by,
  count() AS ev, uniq(person_id) AS p,
  quantile(0.5)(toFloat(properties.duration_ms)) AS p50_ms,
  quantile(0.9)(toFloat(properties.duration_ms)) AS p90_ms,
  max(toFloat(properties.duration_ms)) AS max_ms,
  countIf(toFloat(properties.duration_ms) > 3600000) AS over_1h,
  countIf(toFloat(properties.duration_ms) <= 0) AS non_positive,
  countIf(toString(properties.screen) LIKE '%:id%') AS normalised_id_screens,
  countIf(properties.screen_feature IS NULL OR toString(properties.screen_feature) = '') AS no_feature
FROM events
WHERE event = 'screen_time' AND timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ended_by LIMIT 10


---
2026-10-11T17:12:14.379Z 1053ms rows=14
SELECT ver, countIf(event='$screen') AS screens, countIf(event='screen_time') AS screen_times, uniqIf(person_id, event='$screen') AS p_screen, uniqIf(person_id, event='screen_time') AS p_screen_time
FROM (SELECT event, person_id, toString(properties.$app_version) AS ver FROM events
  WHERE event IN ('$screen','screen_time') AND timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib)='posthog-react-native'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true'))
GROUP BY ver ORDER BY screens DESC LIMIT 20


---
2026-10-11T17:12:45.333Z 1008ms rows=5
SELECT toString(properties.method) AS method, toString(properties.new_account) AS new_account, toString(properties.$is_identified) AS ident,
  count() AS ev, uniq(person_id) AS p, uniq(distinct_id) AS distinct_ids
FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 90 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY method, new_account, ident ORDER BY ev DESC LIMIT 30


---
2026-10-11T17:12:46.185Z 798ms rows=1
SELECT countIf(c > 1) AS persons_with_multiple_sign_up, sum(c) AS events, count() AS persons, max(c) AS max_per_person
FROM (SELECT person_id, count() AS c FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 90 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') GROUP BY person_id)


---
2026-10-11T17:12:56.163Z 947ms rows=2
SELECT multiIf(gap_s <= 3, '<=3s', gap_s <= 60, '3-60s', gap_s <= 3600, '1-60min', gap_s <= 86400, '1-24h', '>1d') AS gap_band, count() AS persons,
  groupUniqArray(methods) AS method_sets
FROM (
  SELECT person_id, dateDiff('second', min(timestamp), max(timestamp)) AS gap_s, arrayStringConcat(arraySort(groupArray(concat(toString(properties.method), ':', toString(properties.$is_identified)))), ',') AS methods
  FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 90 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
  GROUP BY person_id HAVING count() > 1
) GROUP BY gap_band ORDER BY persons DESC LIMIT 10


---
2026-10-11T17:13:05.079Z 1335ms rows=2
SELECT ver, count() AS persons_double, min(first_ts) AS earliest, max(first_ts) AS latest
FROM (
  SELECT person_id, any(toString(properties.$app_version)) AS ver, min(timestamp) AS first_ts
  FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 90 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
    AND toString(properties.method) = 'email'
  GROUP BY person_id HAVING count() > 1 AND dateDiff('second', min(timestamp), max(timestamp)) <= 3
) GROUP BY ver ORDER BY persons_double DESC LIMIT 20


---
2026-10-11T17:13:06.339Z 1208ms rows=6
SELECT toString(properties.$app_version) AS ver, count() AS ev, uniq(person_id) AS p, max(timestamp) AS last_ts FROM events WHERE event = 'sign_up' AND toString(properties.method)='email' AND timestamp > now() - INTERVAL 90 DAY AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') GROUP BY ver ORDER BY ev DESC LIMIT 20

---
2026-10-11T17:13:18.953Z 692ms rows=7
SELECT toString(properties.method) AS method, toString(properties.$app_version) AS ver, count() AS ev, uniq(person_id) AS p FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 30 DAY AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') GROUP BY method, ver ORDER BY ev DESC LIMIT 20

---
2026-10-11T17:13:19.832Z 828ms rows=3
SELECT toString(properties.method) AS method, count() AS ev, uniq(person_id) AS p FROM events WHERE event = 'signup_method_selected' AND timestamp > now() - INTERVAL 30 DAY AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') GROUP BY method ORDER BY ev DESC LIMIT 20

---
2026-10-11T17:14:06.620Z 634ms rows=1
SELECT uniq(person_id) AS active_base_all,
  uniqIf(person_id, toString(properties.$lib) = 'posthog-react-native') AS active_base_app_only,
  uniqIf(person_id, toString(properties.$lib) = 'web') AS active_base_web,
  uniqIf(person_id, toString(properties.$lib) = 'posthog-react-native' AND toString(properties.$geoip_country_code) = 'US' AND toString(properties.$is_identified) != 'true') AS app_us_anon_event_persons
FROM events
WHERE timestamp >= now() - INTERVAL 30 DAY
  AND (not startsWith(event, '$') or event = '$screen')
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')


```

## Appendix B: Supabase SQL (verbatim/abridged; from sb_queries.sql)

```sql
-- All run via Supabase MCP execute_sql, project inilmwnucqhxdnznlidt, SELECT-only, 2026-10-11.
-- Account class used everywhere:
--   internal  = profiles.is_internal = true
--   anonymous = auth.users.is_anonymous = true (and not internal)
--   real      = everything else

-- D-SB1: transactions recorded in last 30d / 90d by source x type, account class
WITH acct AS (
  SELECT u.id,
    CASE WHEN coalesce(p.is_internal,false) THEN 'internal'
         WHEN coalesce(u.is_anonymous,false) THEN 'anonymous'
         ELSE 'real' END AS cls
  FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
)
SELECT w.win, a.cls, coalesce(t.source,'(null)') AS source, coalesce(t.type,'(null)') AS type,
  coalesce(t.is_sample,false) AS is_sample,
  count(*) AS rows, count(DISTINCT t.user_id) AS accounts
FROM public.transactions t
JOIN acct a ON a.id = t.user_id
CROSS JOIN (VALUES ('30d', interval '30 days'), ('90d', interval '90 days')) AS w(win, iv)
WHERE t.recorded_at > now() - w.iv
GROUP BY w.win, a.cls, t.source, t.type, coalesce(t.is_sample,false)
ORDER BY w.win, a.cls, rows DESC;

-- D-SB2: distinct real accounts with expenses; recorded_at nulls; backdating; class totals; minute dupes
-- (same acct CTE)
SELECT 'real_expense_accounts_30d_any_source', count(DISTINCT t.user_id) ... WHERE a.cls='real' AND t.type='expense' AND t.recorded_at > now() - interval '30 days'
UNION ALL 'real_manual_expense_accounts_30d' (coalesce(source,'manual')='manual')
UNION ALL 'real_any_txn_accounts_30d'
UNION ALL 'rows_recorded_at_null_created_30d'  (recorded_at IS NULL AND created_at > now()-30d)
UNION ALL 'real_rows_30d_created_more_than_1d_before_recorded' (created_at < recorded_at - 1 day)
UNION ALL 'real_rows_30d_total'
UNION ALL 'accounts_'||cls  (count per class, all time)
UNION ALL 'anonymous_accounts_created_30d'
UNION ALL 'real_manual_expense_rows_30d_by_distinct_user_minute_dupes' (groups of user,category,amount,minute with >1 row)

-- D-SB3: real manual expense rows 30d: timing vs signup, near-dups within 3s, concentration
WITH acct AS (... plus u.created_at AS u_created ...),
r AS (
  SELECT t.user_id, t.recorded_at, t.category, t.amount, a.u_created,
    lag(t.recorded_at) OVER (PARTITION BY t.user_id, t.category, t.amount ORDER BY t.recorded_at) AS prev_same
  FROM public.transactions t JOIN acct a ON a.id=t.user_id
  WHERE a.cls='real' AND t.type='expense' AND coalesce(t.source,'manual')='manual' AND t.recorded_at > now() - interval '30 days'
), per AS (SELECT user_id, count(*) c FROM r GROUP BY user_id)
SELECT (SELECT count(*) FROM r) AS manual_expense_rows,
  (SELECT count(*) FROM r WHERE recorded_at < u_created + interval '1 hour') AS rows_within_1h_of_signup,
  (SELECT count(DISTINCT user_id) FROM r WHERE recorded_at < u_created + interval '1 hour'),
  (SELECT count(DISTINCT user_id) FROM r WHERE recorded_at >= u_created + interval '1 hour'),
  (SELECT count(*) FROM r WHERE prev_same IS NOT NULL AND recorded_at - prev_same <= interval '3 seconds') AS near_dup_rows_3s,
  (SELECT max(c) FROM per), (SELECT count(*) FROM per WHERE c = 1),
  (SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY c) FROM per);

-- D-SB4: real manual expense rows 30d split by bucket
SELECT CASE WHEN t.pot_id IS NOT NULL THEN 'pot_linked'
       WHEN t.category ILIKE '%saving%' OR t.category ILIKE '%goal%' THEN 'savings_or_goal_category'
       WHEN t.category ILIKE '%debt%' OR t.category ILIKE '%loan%' THEN 'debt_category'
       WHEN t.external_id IS NOT NULL THEN 'has_external_id'
       ELSE 'plain_expense' END AS bucket, count(*), count(DISTINCT t.user_id)
FROM public.transactions t JOIN acct a ON a.id=t.user_id
WHERE a.cls='real' AND t.type='expense' AND coalesce(t.source,'manual')='manual' AND t.recorded_at > now() - interval '30 days'
GROUP BY 1;

-- D-SB5: "logged spend" = manual expense excluding pot-linked and savings/goal/debt/loan categories, 30d/90d by class
SELECT w.win, a.cls, count(*) AS rows, count(DISTINCT t.user_id) AS accounts
FROM public.transactions t JOIN acct a ON a.id=t.user_id
CROSS JOIN (VALUES ('30d', interval '30 days'), ('90d', interval '90 days')) AS w(win, iv)
WHERE t.type='expense' AND coalesce(t.source,'manual')='manual' AND t.recorded_at > now() - w.iv
  AND t.pot_id IS NULL AND NOT (t.category ILIKE '%saving%' OR t.category ILIKE '%goal%' OR t.category ILIKE '%debt%' OR t.category ILIKE '%loan%')
GROUP BY w.win, a.cls;

-- F-SB1: revenuecat_webhook_events last 90d
SELECT e.event_type, coalesce(e.environment,'(null)'), coalesce(a.cls, CASE WHEN e.user_id IS NULL THEN 'no_user_id' ELSE 'user_not_in_auth' END),
  coalesce(e.app_user_id_kind,'(null)'), count(*), count(DISTINCT e.user_id), count(*) FILTER (WHERE e.processed_at IS NOT NULL),
  max(e.attempts), min(coalesce(e.event_at, e.received_at))::date, max(coalesce(e.event_at, e.received_at))::date
FROM public.revenuecat_webhook_events e LEFT JOIN acct a ON a.id = e.user_id
WHERE coalesce(e.event_at, e.received_at) > now() - interval '90 days'
GROUP BY 1,2,3,4;
SELECT count(*), min(received_at), max(received_at) FROM public.revenuecat_webhook_events;

-- F-SB2: other billing evidence (creator_subscription_events 90d by event_type; store_subscription_evidence all;
--        recurring_payments where source='stash_pro' all-time and created in last 90d), counts + first/last day only.

-- H-SB1: accounts created in last 30d / 90d by class
SELECT w.win, a.cls, count(*) FROM acct a CROSS JOIN (VALUES ('30d', interval '30 days'), ('90d', interval '90 days')) AS w(win, iv)
WHERE a.created_at > now() - w.iv GROUP BY 1,2;

-- H-SB2: real accounts created in 30d by provider
SELECT coalesce(u.raw_app_meta_data->>'provider','(none)'), count(*),
  count(*) FILTER (WHERE u.email_confirmed_at IS NOT NULL OR u.raw_app_meta_data->>'provider' <> 'email')
FROM auth.users u LEFT JOIN public.profiles p ON p.id=u.id
WHERE u.created_at > now() - interval '30 days' AND NOT coalesce(p.is_internal,false) AND NOT coalesce(u.is_anonymous,false)
GROUP BY 1;

-- G-SB1: push_tickets 30d by source_fn (+ all-time span); push_tokens distinct non-internal users by platform.
-- Also: list_edge_functions (read-only) for revenuecat-webhook / sync-entitlement deploy times; pg_class table discovery.

```
