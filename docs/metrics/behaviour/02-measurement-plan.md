# 02 · Measurement plan: from questions to decisions

**What this is.** The plan that links each founder question to evidence, a metric and the decision it informs. It
defines the primary outcome (WMTU v2), the supporting scorecard, versioned definitions, how time and habit are measured,
the analysis rules, and what the data will cost at 1k, 10k and 100k monthly users.

**State of the work (2026-10-12).** The measurement changes are implemented in worktree `STASH_AI-behaviour-intel`,
branch `feat/behaviour-intelligence-2026-10` (base f1dcad5b), and tested locally only: type check 0 errors, full jest
green. Not committed, not deployed, no OTA. Nothing live was changed: no PostHog setting or dashboard, no Supabase table,
no edge function. Every new event or property below is **prepared in this branch; it collects data only after an
OTA/build reaches users**. The current live definitions stay in `docs/metrics/definitions.md` until you approve this
plan.

The v2 query files are in the branch: `scripts/ops/scorecard/weekly_money_task_users_v2.sql`, `activation_v2.sql`,
`value_retention_v2.sql`, `timing_v2.sql`, the HogQL slices `expense_journeys_v2.hogql` and
`measurement_coverage_v2.hogql`, the reducer `scripts/posthog/expenseMetrics.cjs` and the dashboard setup in
`scripts/posthog/setup.mjs`. The four SQL files ran read-only on the live DB on 12 Oct; the first v2 numbers are in
`04-baseline-2026-10-11.md` §12. No HogQL has run live: the PostHog personal API key was rejected (403) on 12 Oct.
Where the code differs from the final design, this document follows the code and says so.

**Code references** are repo-relative `path:line` at origin/main `f1dcad5b` unless a branch file is named.

| Shorthand | Meaning |
|---|---|
| **PH** | PostHog project 156279 (EU), read-only HogQL, 2026-10-11 ~17:00 UTC, non-internal persons unless stated |
| **SB** | Supabase `inilmwnucqhxdnznlidt`, SELECT-only SQL, same day, real accounts unless stated |
| **RC** | RevenueCat (payer truth; owner export, not read in this pass) |
| **person** | A PostHog person: one install, merged into the account when it signs in. Not an account |
| **account** | One `auth.users` row in `analytics.real_accounts` (not internal, not anonymous) |
| **MAU** | App persons with ≥1 event in 30 days, anonymous included |

Evidence labels: **[OBS]** observed in events or DB rows; **[SELF]** self-reported through a controlled code; **[HYP]**
our explanation or rule, not observed. **[I]** marks an inference from code or SDK behaviour that still needs a device or
live check.

Absence labels, never merged: **missing data** (the code never sends it), **no observed use** (it can be sent, zero or few
occurrences), **feature unavailable** (the platform or code path cannot produce it).

Live baseline numbers are in `04-baseline-2026-10-11.md`. The weekly routine that uses this plan is
`05-weekly-review.md`. Privacy and identity details are in `03-privacy-identity-data-quality.md`.

---

## Read this first

- **One headline: WMTU v2.** Distinct real accounts that complete at least one deliberate, persisted money task in a
  local week, split into new, retained, reactivated and churned. It comes from Supabase and can be computed today.
- **A 28-day guard sits beside it**, so people with monthly jobs (goals, pots, imports) are not read as churn.
- **Most new evidence is about expense logging.** v1 instruments the expense journey end to end: start, capture,
  save, durability, edits, offline sync and loss on sign-out. Budgets, goals, AI and the paywall journey stay
  DB-only or legacy in v1.
- **No numeric targets yet.** At today's scale (8 real accounts logged spend in 30 days, SB) almost every rate is
  `insufficient sample`. Targets are set only after a baseline and only in a pre-registered brief.
- **Cost is not a v1 problem.** At today's event rate the PostHog free tier (1M events a month) lasts to roughly 9k
  MAU. v1 adds about 5% to event volume at the base assumption.

---

## 1. The defining goal

Know each week **how many real people got real money value from Stash, and whether they came back**. Then know what
stopped the others, what to fix next, and whether the fix worked.

"Value" is a persisted money task. Opens, screen views, taps, lifecycle events, `*_shown` exposures and server events
are presence or exposure, never value (`metrics.md` §0.1 rule 1).

---

## 2. The founder questions

Q0 is the trust gate. Q1 to Q7 are the seven product questions. Every new event or property in the catalogue names at
least one of them; anything that cannot was not added.

### Q0. Can the data be trusted (coverage, environment, identity)?

| | |
|---|---|
| Evidence today | Person flag `is_internal` (current value only, set after sign-in); `$lib` separates the app from the web Lab; `$app_version`/`$app_build` name the **native binary**, not the JS bundle. [OBS] No `$os` on any app event in 30 days, no OTA update id, no environment or emulator flag (PH). Internal persons sent ~50% of app events in 30 days (PH) |
| New in v1 (prepared in this branch; data only after an OTA/build reaches users) | Common context on every event: `$os_name`, `$os_version`, `$is_emulator`, `ota_update_id`, `ota_embedded`, `ota_emergency`, `app_environment`, `analytics_schema`. Events `identity_reset{cause}`, `analytics_delivery_issue`. Fixes: `sign_out` from Profile, `sign_up` on the onboarding email path, a policy backstop that drops forbidden keys |
| Metric | H1 schema coverage per OS and per `ota_update_id`; H2 population and environment; H3 privacy guard; S8b reconciliation after cutover |
| Decision | Which charts to trust this week; the cutover date; whether an OTA must be published per runtime to lift coverage |
| Still missing | Old bundles can never be back-filled. Anonymous devices that never sign in cannot be deduplicated. Internal phones are unlabelled until someone signs in on them. Deleted accounts vanish from DB denominators. `$is_emulator` is omitted when detection fails [I] |

### Q1. What are users trying to accomplish?

| | |
|---|---|
| Evidence today | DB task mix under classification v2 (§3.4), computable by hand from the `V2_TASKS` query. New-user intent from `onboarding_swipe_answered` [SELF]: 110 answers from 12 non-internal people in 30 days, first on 2026-10-03 (PH); the answer split has not been pulled yet |
| New in v1 | One feedback card after an online Quick Expense save, **disabled by default**: `expense_log.intent` v1 (`just_bought`, `catching_up`, `checking_left`, `trying_app`, `other`) and a once-per-account `account.discovery` v1. Journey `surface` and `entry_point` |
| Metric | [SELF] answer counts with n and response rate, read only at ≥20 answers; [OBS] DB task mix (user-weighted and task-weighted) |
| Decision | Which job to make first-class (first-week experience, what Home leads with) |
| Still missing | The DB cannot see budget set/edit, statement-import apply, goal and pot creation, most Atlas proposals, or earlier weekly plan saves (missing data, `metrics.md` §1.2). The card reaches only established users (≥72 h) who just saved online, so it over-represents loggers. No answers exist until you enable it. Attribution today gives no usable discovery signal: 3 `attribution_recorded` events, all `unknown` (PH) |

### Q2. What do they do, in what order, from which entry points?

| | |
|---|---|
| Evidence today | `log_sheet_opened.entry` (first non-internal event 2026-10-03; counts opens hidden behind the Face ID vault, EXP-06; some entries mislabelled, EXP-05). `transaction_logged.surface` only on 2.3.x JS; scanner and Atlas-planned rows carry none. 30 days: 30 Home opens by 7 people, 18 logged by 4 people, not joined (PH) [OBS] |
| New in v1 | `expense_journey_started` with `surface`, `entry_point` (28 values incl. `unknown`), `start_kind`; `expense_journey_ended` with `surfaces_path`, `methods_path`; `prev_journey_*` links a retry within 30 minutes |
| Metric | J1 completion by entry point; J2 outcome by surface × input method; J9 reactivation trigger |
| Decision | Keep, promote or delete an entry point on Home |
| Still missing | Order of non-expense actions comes only from the DB. `entry_point` falls back to `unknown` when a hand-off note is older than 15 s |

### Q3. When (user-local time) and how often?

| | |
|---|---|
| Evidence today | `$timezone` on every app event [OBS], but per the SDK code it is the zone at **cold start**. DB `transactions.recorded_at` (insert time) and `profiles.timezone` (current zone only) |
| New in v1 | `local_hour`, `local_dow`, `utc_offset_min` at the moment the event happened, on every non-`$` event and `$screen`. `log_delay` (day-level) on journeys. `entry_point = push_quick_add` and `notification_opened` for reminder attribution |
| Metric | J7 when (self vs reminder); J8 logging delay; DB `timing_v2.sql`; S4 logging depth |
| Decision | Reminder timing (both reminders default to 20:30), habit design, the weekly ritual |
| Still missing | Expense dates are date-only, so "how long after buying" is never known within a day. DB time is insert time (offline rows land at sync). Heatmaps stay at 8 cells until ≥100 users (§7.8) |

### Q4. Where do they succeed, struggle, recover or leave?

| | |
|---|---|
| Evidence today | Almost none. `transaction_logged` fires at local enqueue, not at server success. No validation or failure events (EXP-08), no offline-sync outcomes (EXP-02), no edits or deletes (EXP-01), no scanner funnel (EC-01). Online Quick Expense shows "Saved" before any server write (EXP-07). Missing data |
| New in v1 | `expense_capture_result`, `expense_save_result` (non-durable outcomes only), `expense_journey_ended` (`outcome`, `persistence`, `last_stage`, `exit_via`, `error_code`), `offline_record_resolved`, `offline_queue_discarded`, `expense_record_changed`, `balance_checkin_failed`, `account_deletion_result`. One closed `error_code` vocabulary |
| Metric | J1 completion; J3 failures by `error_code`; J4 assisted→typed fallback; J5 durability and discards per sign-out; J6 time to log |
| Decision | What to fix: bug, UX, offline, or server |
| Still missing | Why someone left is inferred, never observed ("frustrated" is [HYP] and is never an event). A killed app is reconstructed only if the person relaunches within 7 days on the same identity. Goals, budgets, AI and paywall failures are not instrumented in v1 |

### Q5. Which features give repeat value, and to whom?

| | |
|---|---|
| Evidence today | DB tasks by type (classification v2). Feature dashboards today count exposure and resumed screens as use (DASH-1, D04), and the digest "Remove" rule cannot tell "unavailable" from "unused" (D05) |
| New in v1 | `expense_record_changed` (edit/delete, net vs gross logging); `persistence` on `transaction_logged`. Digest fix C17: off features print `unavailable` and "Remove" becomes "Low reach (not a removal signal)", read from a simple `featureAvailability.json` |
| Metric | WMTU and S4 depth by task type; S5 retention; feature adoption (§5.6) for DB-visible tasks only |
| Decision | Invest or cut |
| Still missing | The feature decision matrix, value linkage and habit segments are deferred. DB-invisible features (budgets, AI) cannot be judged in v1. At today's scale, counts only |

### Q6. What to fix next (blocked people × reach)?

| | |
|---|---|
| Evidence today | `health_failures.hogql`: `push_token_register_failed`, `statement_scan_failed` (mixes the 402 free-scan wall with real failures, EC-06), `referral_redeem_failed`, `$exception` |
| New in v1 | Journey outcomes with `error_code` and `last_stage`; `offline_queue_discarded` ÷ `sign_out` (backlog B1); reconstructed `unconfirmed` saves (B2); `concurrent` save tries (B3); `source_date_delay` (B4) |
| Metric | People blocked per week by failure point (J3, J5), user-weighted |
| Decision | Backlog order (B1–B15 in the final design §D.4) |
| Still missing | Only expense-side blocks are visible in v1 |

### Q7. Did an improvement help?

| | |
|---|---|
| Evidence today | `$app_version` is the binary, so OTA reach cannot be measured (LIVE-04). No feature flags are read in app code (GATE-1) |
| New in v1 | `ota_update_id`, `ota_embedded`, `analytics_schema` on every event |
| Metric | The one metric pre-registered in the brief; journey metrics split by bundle; retention and WMTU by calendar before/after or difference-in-differences (§9) |
| Decision | Keep, iterate or roll back an OTA |
| Still missing | No randomisation. A new bundle runs only from the second cold start (`app.json:11` `fallbackToCacheTimeout: 0`), so new-bundle users are selected for coming back. Below 30 per arm a result is `directional` |

---

## 3. Primary outcome: WMTU v2

### 3.1 Definition

| Field | Definition |
|---|---|
| Name | **WMTU** (weekly money-task users). Headline sub-number: **returning WMTU** = retained + reactivated |
| Numerator | Distinct accounts with ≥1 strict-v2 money task (§3.4) whose local date falls in local ISO week W |
| Decomposition | `new`: W is the account's first task week. `retained`: also had a task in W−1. `reactivated`: had a task before W−1 but not in W−1. `churned(W)`: task in W−1, none in W. Checks: WMTU(W) = new + retained + reactivated; WMTU(W−1) = retained + churned |
| Denominator | None for the headline (it is a count). Beside it: returning ÷ WMTU(W); retained ÷ WMTU(W−1) |
| Unit | Account |
| Include | `analytics.real_accounts`, including `uncertain` accounts (counted separately) |
| Exclude | Internal, anonymous, sample rows, every v2 exclusion reason. "Lenient" (onboarding batch, setup plan save) is a sensitivity column only |
| Window | Local ISO week (Monday start) in `profiles.timezone` via `analytics.safe_tz` (UTC fallback). A week is complete at the following Monday 12:00 UTC, which covers UTC−12. The in-progress week is printed, flagged, never read as a drop |
| Calendar | Built from a (week × market) grid, so a week with churners and 0 active users still prints. `churned` prints only when the week is complete |
| Cohort | None; `new` is by first task week. Rows per market (`uk/ng/other/unknown`); `uncertain` accounts get their own column. The design's platform split is not in the file |
| Dedupe | Distinct `(user_id, week_start)`. Retries cannot inflate (unique `(user_id, external_id)`) |
| Time basis | `recorded_at` (DB insert clock). An offline row counts in the week it synced (rare, stated) |
| Source | SB. `scripts/ops/scorecard/weekly_money_task_users_v2.sql` (read-only; the last 12 local weeks, from 24 Aug 2026). First run 12 Oct: `04-baseline` §12 |
| Owner | Founder decides; the weekly page computes |
| Exists now? | **Yes.** No new events needed. History is recomputed once under v2 and the date annotated (no v1/v2 dual run, final design §A.6) |
| Caveats | `recorded_at` is a real insert time only from 18 Aug 2026 (a Tuesday). Older rows were back-filled from `created_at`, the financial or backdated date (SN-11), so earlier weeks sit on a different time basis. Read WMTU from the week starting Monday 24 Aug 2026, the first full week on insert time (`metrics.md` says "no WMTU before 25 Aug 2026"; same intent). Deleted accounts take their history with them (survivorship) |

### 3.2 Why weekly

The product promise is weekly: "safe to spend this week", the weekly plan, the weekly recap. The deepest job, logging an
expense, is daily to weekly: Quick Expense offers only today or yesterday (`components/ExpenseEntry.tsx:87-91`), and
there is a daily reminder. A weekly window fits both (`metrics.md` §1.3).

Monthly jobs do **not** fit a weekly window: goal contributions and pot moves (payday or monthly), statement import and
screenshot scans (monthly or one-off), budget setting. A monthly saver is idle 3 weeks in 4.

### 3.3 The 28-day guard

Two numbers sit beside WMTU every week so monthly jobs are not read as churn:

- **L28 money-task users (S5c):** accounts with ≥1 strict-v2 task in the last 28 complete local days.
- **Cadence-adjusted retention (S5b):** of accounts active in the previous 28-day block, the share active in the latest.

How to read them together: WMTU falling while L28 holds = people shifting to monthly use, not loss. Both falling =
real loss.

### 3.4 What counts as a money task (classification v2)

Base: `analytics.money_action_candidates.counts_strict`
(`supabase/migrations/20261010152821_analytics_canonical_views.sql:201-283`). v2 fixes eight row shapes in scorecard SQL
only (no migration):

| Rule | Row shape | v2 decision | Seen live |
|---|---|---|---|
| R1 | `Debt Payment` with a bank account, no external id | counts (`debt_payment`) | once in 90 days [OBS] |
| R2 | Client goal withdrawal (`Refunded from …`, `local:` id) | counts | once in 90 days [OBS] |
| R3 | Server goal refund to a removed member (no external id) | excluded | — |
| R4 | `Payday auto-save` cron row | excluded | 0 rows in 90 days (no observed use) |
| R5 | `Chore reward` income written by the parent | excluded | — |
| R6 | `Pot deleted` refund | excluded (housekeeping) | 1 row in 90 days [OBS] |
| R7 | Bank-sync rows (`eb_`/`tl_` prefix), even after an account delete | excluded always | all 306 such rows are internal today [OBS] |
| R8 | Round-up `Stashed to …` within 2 minutes of an expense | excluded from task **counts** only | — |

Tasks: `expense`, `expense_import`, `income`, `income_import`, `balance_check_in`, `goal_contribution`,
`goal_withdrawal`, `pot_move`, `debt_payment`, `plan`. **Expense family** = `expense` + `expense_import`. Scan and import
rows collapse to one task per user per 5-minute bin for task-weighted counts.

### 3.5 Today's context (not a baseline)

The first v2 run (12 Oct) is the baseline: `04-baseline-2026-10-11.md` §12. Context [OBS, SB 2026-10-11, 30 days]:
43 logged-spend rows from 8 real accounts; one account holds 48% of manual expense rows; 328 strict actions, of which 247
(75%) are scan-import rows from 2 accounts. The weekly binary "did a task this week" is not distorted by import size;
any "tasks per user" figure is. **Read counts, not rates.**

---

## 4. Supporting scorecard

Every metric below uses the same ten fields. "Exists now" means computable from data that already exists. "Needs new
events" means prepared in this branch; the metric is readable only after an OTA/build reaches users **and** coverage passes
the cutover rule (§5.1). Every rate prints as `n/d (x%)` with a status (§5.8).

**PostHog filters for every canonical chart:** app library only, not internal, `analytics_schema >= 2`,
`app_environment = 'production'`, not an emulator (final design §F.2).

### 4.1 Accounts and value (Supabase)

**S1. Account activation, A2.v2**

| Field | Definition |
|---|---|
| Numerator | Eligible accounts with ≥1 strict-v2 task on local days 0–6 after sign-up (day 0 = sign-up local date) |
| Denominator | Accounts in the cohort whose own day 7 has passed (`today_local ≥ signup_date + 7`) |
| Unit | Account |
| Include / exclude | `real_accounts`; exclusions as WMTU. Lenient v2 as a sensitivity column |
| Window | Local days 0–6 |
| Cohort | Calendar-month sign-up cohorts, plus a rolling pooled figure over the last 4 closed cohorts with n/d and a Wilson interval. Weekly cohort rows print counts only. Only cohorts whose window has closed |
| Dedupe | One boolean per account |
| Source | SB, `activation_v2.sql` (sign-ups from 6 months before the current month; the pooled figure is computed in `render.ts`) |
| Owner | Founder |
| Exists now? | Yes |

**S2. Time to first money task (account level)**

| Field | Definition |
|---|---|
| Numerator | Accounts per band of local days from sign-up to first strict-v2 task: `day 0`, `day 1`, `days 2–6`, `days 7–27`, `none by day 28` |
| Denominator | Accounts whose day 28 has passed; the rest print as `immature` |
| Unit | Account |
| Include / exclude | As S1 |
| Window | Local days 0–27 |
| Cohort | Sign-up month |
| Dedupe | First task per account |
| Source | SB, a hand query on the `V2_TASKS` logic. No file in the branch computes these bands |
| Owner | Founder |
| Exists now? | Computable from existing data, not scripted. The install-level version (first open → first task) is out of v1 |

**S4. Weekly expense loggers and logging depth**

| Field | Definition |
|---|---|
| Numerator | Accounts with ≥1 expense-family task in week W; typed-expense loggers; depth = typed loggers on 2+ distinct local days in W. The design's `1` / `2–3` / `4+` bands are not in the file |
| Denominator | None (counts); the depth share uses typed loggers in W |
| Unit | Account |
| Include / exclude | As WMTU. `expense_import` is its own row so one big import cannot look like a habit |
| Window | Local ISO week |
| Cohort | None |
| Dedupe | Distinct `(user_id, week)`; days distinct per account |
| Source | SB, `weekly_money_task_users_v2.sql` (columns `expense_family_users`, `expense_typed_users`, `expense_typed_2plus_days`, `expense_import_users`) |
| Owner | Founder |
| Exists now? | Yes |

**S5a. Week-4 value retention**

| Field | Definition |
|---|---|
| Numerator | Cohort accounts with a strict-v2 task on local days 22–28 |
| Denominator | Cohort accounts with `today_local > signup_date + 28` |
| Unit | Account |
| Include / exclude | As WMTU |
| Window | Days 22–28 after sign-up |
| Cohort | Calendar-month sign-up cohorts |
| Dedupe | One boolean per account |
| Source | SB, `value_retention_v2.sql` (metric `w4`) |
| Owner | Founder |
| Exists now? | Yes. The proposed "W4 ≥ 15%" threshold in `docs/metrics/definitions.md` is read only at ≥50 fully observed accounts |

**S5b. Cadence-adjusted retention (L28)**

| Field | Definition |
|---|---|
| Numerator | Accounts from the denominator with ≥1 task in the latest 28 complete local days (block B) |
| Denominator | Accounts with ≥1 task in the 28 local days before that (block B−1) |
| Unit | Account |
| Include / exclude | As WMTU |
| Window | Two adjacent complete 28-day blocks |
| Cohort | Block B−1 actives |
| Dedupe | One boolean per account per block |
| Source | SB, `value_retention_v2.sql` (metric `s5b`) |
| Owner | Founder |
| Exists now? | Yes |

**S5c. L28 money-task users (the guard)**

| Field | Definition |
|---|---|
| Numerator | Distinct accounts with ≥1 strict-v2 task in the last 28 complete local days |
| Denominator | None (count) |
| Unit | Account |
| Include / exclude | As WMTU |
| Window | Rolling 28 complete local days |
| Cohort | None |
| Dedupe | Distinct account |
| Source | SB, `value_retention_v2.sql` (metric `l28`, with all real accounts as `members`) |
| Owner | Founder |
| Exists now? | Yes |

### 4.2 Money (RevenueCat and server events)

**S7a. Paying subscriptions, MRR, new paid in 28 days**

| Field | Definition |
|---|---|
| Numerator | RevenueCat figures as exported |
| Denominator | None |
| Unit | Subscription |
| Include / exclude | Never from `profiles.is_pro`, `subscription_*` or `recurring_payments.source = 'stash_pro'`: that marker is also written for trials (`lib/subscription.ts:963-1040`, critic §3.4) |
| Window | As of the export date (printed) |
| Cohort | None |
| Dedupe | RC's own |
| Source | RC export `revenue.json` (owner action) |
| Owner | Founder supplies the export |
| Exists now? | Yes in RC; prints `pending` until the file is supplied |

**S7b. Paid starts and trial starts (event level)**

| Field | Definition |
|---|---|
| Numerator | Distinct persons with server `subscription_started` where `source = 'revenuecat_webhook'`, `environment = 'production'`; `period_type` `NORMAL`/`INTRO` = paid, `TRIAL` = trial |
| Denominator | None (counts) |
| Unit | Person |
| Include / exclude | Server events only. Client `subscription_started` is legacy and never a payer count: 0 events in 90 days although purchases happened (PH, LIVE-01) |
| Window | Weekly |
| Cohort | None |
| Dedupe | Webhook ledger and fixed event ids (GM-27) |
| Source | PH server events |
| Owner | Founder |
| Exists now? | Only from 10 Oct 2026: webhook v60 deployed 2026-10-10 16:30 UTC; its ledger had 1 row on 2026-10-11 (SB). Earlier server events lack `source` and `environment`. Value-before-paying (S7c) is out of v1 |

### 4.3 Expense journeys (PostHog; all need new events)

Journey rules shared by J1–J9 (final design §F.3):

- **Unit:** one journey = one task "record this spending", from first visible entry to one terminal outcome, across
  hand-offs between Quick Expense, Scanner and Voice.
- **Maturity:** only journeys started ≥24 hours ago.
- **Terminal row (dedupe):** the first `expense_journey_ended` per `journey_id`, preferring `reconstructed != true`, then
  the earliest timestamp. No ended event → `abandoned_unreported`, staged by its furthest capture/save event.
- **Comparisons** of completion and abandonment use `start_kind = 'user_open'` only. Statement backfill is reported as
  offer acceptance; Atlas as save success only.
- **Voice and Siri.** The voice screen is a `voice` journey started by `user_open`, with `entry_point` `voice_direct`,
  or `siri_dictation` when "Hey Siri" opened it (`app/voice-expense.tsx:132-136`). A Shortcuts automation is a
  `siri_text` journey started by a `commit_tap` (`entry_point: shortcuts_automation`, `app/siri-action.tsx:67`), so,
  like Atlas cards, it is outside the `user_open` comparisons (J1, J7). The legacy `transaction_logged.surface` stays
  `dictation` / `siri`.
- **Partial saves.** A journey where some items were saved and some were not ends `partially_saved`. It counts as
  saved in J1 (durable under §5.3), J5, J6 and J8, is its own outcome row in J2, and its `partial` save try also
  appears in J3 (`scripts/posthog/expenseJourneyQueries.cjs:35,342`).
- **Reading:** week W−1 is `provisional`; W−2 is re-read as final. Failures count only when their window closed
  (`< now() − 24 h`).
- **Windows, as coded:** the dashboard charts read journeys started 1–29 days ago (28 matured days); the weekly
  slices read one UTC ISO week (`scripts/posthog/expenseJourneyQueries.cjs:32,56-98`). Both are UTC windows, not the
  design's local weeks; J7 still places each start in its local-time cell.
- **Weighting:** user-weighted headline; journey-weighted figure as a secondary column next to the top person's share.
- **Exists now?** No for every J metric: needs new events (prepared in this branch; data only after an OTA/build reaches
  users), and readable only after cutover.
- **Source and owner:** PH dashboard "Stash v2 · Expense journeys" (created by `setup.mjs --apply`, an owner action) and
  the weekly slice `expense_journeys_v2.hogql`, both built from `scripts/posthog/expenseJourneyQueries.cjs`; reference
  reducer `scripts/posthog/expenseMetrics.cjs`, tested on fixture streams. None of this HogQL has run live yet (403 on
  12 Oct). Founder decides.

**J1. Journey completion (headline), by entry point**

| Field | Definition |
|---|---|
| Numerator | People with ≥1 **durable** (§5.3) matured `user_open` journey |
| Denominator | People with ≥1 matured `user_open` journey |
| Unit | Person (signed-in) |
| Include / exclude | Canonical filters; `start_kind = 'user_open'` |
| Window | Dashboard: 28 matured days. Weekly slice: one UTC ISO week, journeys older than 24 h |
| Cohort | None; split by `entry_point` |
| Dedupe | Terminal row per `journey_id`; distinct person |
| Extra columns | `pending` (queued, unresolved, <7 days) as its own column; journey-weighted rate |
| Source · owner · exists | PH chart J1 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

**J2. Outcome by surface and input method**

| Field | Definition |
|---|---|
| Numerator | Journeys per terminal `outcome` (`saved`, `partially_saved`, `duplicates_only`, `unconfirmed`, `failed`, `blocked`, `abandoned`, `abandoned_unreported`) |
| Denominator | Matured journeys in the cell |
| Unit | Journey, with distinct people beside it |
| Include / exclude | Canonical filters |
| Window | 28 matured days |
| Cohort | None; cells = final `surface` × `final_input_method` |
| Dedupe | Terminal row per `journey_id` |
| Source · owner · exists | PH chart J2 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

**J3. Failures by error code**

| Field | Definition |
|---|---|
| Numerator | People per step (capture or save) × input method × outcome × code: the `error_code` (closed list, e.g. `network`, `timeout`, `server`, `pro_required`, `image_unreadable`, `parse_rejected`), else `blocked:<block_reason>` |
| Denominator | None in the chart (counts). The design's per-surface denominator is not computed; `journeys_saved_after` shows how many of those journeys still ended saved |
| Unit | Person (events and journeys beside it) |
| Include / exclude | Capture `error`/`blocked`/`empty`/`unparseable`; save `failed`/`partial`/`unconfirmed`/`blocked`. Gates (`pro_required`, `blocked:…`) are their own rows: read them apart from failures |
| Window | 28 closed days |
| Cohort | None |
| Dedupe | `(journey_id, attempt_index)` for capture; `(journey_id, save_try)` for save |
| Source · owner · exists | PH chart J3 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

**J4. Assisted → typed fallback**

| Field | Definition |
|---|---|
| Numerator | People whose screenshot, receipt or voice attempt ended `error`/`empty`/`unparseable`/`cancelled` (or who excluded rows) and who then made a typed save, in the same journey (`methods_path`) or the next within 30 minutes (`prev_*`) |
| Denominator | People with ≥1 such assisted attempt |
| Unit | Person |
| Include / exclude | Canonical filters; split by capture outcome and `error_code` |
| Window | 28 matured days |
| Cohort | None |
| Dedupe | Distinct person |
| Source · owner · exists | PH chart J4 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

**J5. Offline durability and loss on sign-out**

| Field | Definition |
|---|---|
| Numerator | Queued journeys whose items all reached `synced` or `already_on_server` within 7 days (durable); separately `lost` (parked, removed by user, or unresolved at 7 days) |
| Denominator | Journeys with `persistence` `local_queued` or `mixed`, queued ≥7 days ago |
| Unit | Journey, people beside it |
| Include / exclude | Rows queued before v2 carry no `qk` and cannot be followed |
| Window | 7 days after queueing |
| Cohort | Week of queueing |
| Dedupe | Final state per `qk` = latest timestamp; `res_n` orders repeats |
| Second figure | `offline_queue_discarded` per `sign_out` (sizes backlog B1), counted per sign-out, not joined to journeys |
| Source · owner · exists | PH chart J5 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

**J6. Time to log**

| Field | Definition |
|---|---|
| Numerator | Median of each person's median `form_ms` (typed) and `active_ms`, by `final_input_method` |
| Denominator | People with ≥1 saved journey of that method |
| Unit | Person (median of medians), journeys beside it |
| Include / exclude | Saved journeys; values capped at 30 minutes by the catalogue |
| Window | Last 28 days |
| Cohort | None |
| Dedupe | Terminal row per `journey_id` |
| Source · owner · exists | PH chart J6 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

**J7. When people log (self vs reminder)** — definition in §7.7–7.8.

| Field | Definition |
|---|---|
| Numerator | User-normalised journey starts per local day-part × weekday/weekend cell |
| Denominator | Users with ≥1 `user_open` journey start in the window (each user's weights sum to 1) |
| Unit | Person-weight, with users and starts per cell |
| Include / exclude | `user_open` starts; `clock_suspect` and `time unknown` excluded and counted |
| Window | 28 matured days (UTC window; cells by local time) |
| Cohort | None; split self-initiated vs reminder-initiated |
| Dedupe | `journey_id` |
| Source · owner · exists | PH chart J7 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

**J8. Logging delay**

| Field | Definition |
|---|---|
| Numerator | Saved journeys per `log_delay` band of the newest item (`same_day`, `1d`, `2_7d`, `8_30d`, `31d_plus`, `future`, `unknown`) |
| Denominator | Saved journeys of that method; user-normalised |
| Unit | Saved journey (never summed rows) |
| Include / exclude | Split by `final_input_method` |
| Window | Last 28 days |
| Cohort | None |
| Dedupe | Terminal row per `journey_id` |
| Source · owner · exists | PH chart J8 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

**J9. Reactivation trigger**

| Field | Definition |
|---|---|
| Numerator | People per `entry_point` of their first expense journey after a gap of ≥7 local days |
| Denominator | People with such a return in the window |
| Unit | Person |
| Include / exclude | Canonical filters |
| Window | Last 28 days |
| Cohort | Returners |
| Dedupe | First return per person |
| Source · owner · exists | PH chart J9 + `expense_journeys_v2.hogql` · founder decides · **needs new events** (prepared in this branch; data only after an OTA/build reaches users, read after cutover) |

### 4.4 Measurement health (read first every week)

**H1. Schema coverage (S8a)**

| Field | Definition |
|---|---|
| Numerator | Signed-in weekly active persons whose events carry `analytics_schema >= 2` |
| Denominator | Signed-in weekly active persons (non-resumed `$screen` or a non-`$`, non-`Application …` event) |
| Unit | Person |
| Include / exclude | Not internal; app library only |
| Window | UTC ISO week (8 weeks on the dashboard, one in the slice) |
| Cohort | None; split per OS and per `ota_update_id`. OS before v2 is inferred from build numbers (≥100 iOS, else Android) [I] |
| Dedupe | Distinct person |
| Source / owner | PH "Stash v2 · Measurement health" H1 and `measurement_coverage_v2.hogql`; founder |
| Exists now? | Denominator yes; numerator 0% until an OTA/build with v2 reaches users |

**H2. Population and environment**

| Field | Definition |
|---|---|
| Numerator | Persons and events per population (`internal`, `signed_in`, `anonymous_unlabelled`) × `app_environment` × `$is_emulator`; persons with `analytics_delivery_issue`; PostHog-side people with a durable journey |
| Denominator | All weekly app persons |
| Unit | Person and event |
| Include / exclude | Web Lab and server events excluded |
| Window | Last 7 closed days |
| Cohort | None |
| Dedupe | Distinct person |
| Source / owner | PH H2; founder |
| Exists now? | Population yes (65% of 30-day app persons never identified, PH); environment and emulator need new properties |

**S8b. Reconciliation (after cutover only)**

| Field | Definition |
|---|---|
| Numerator | PH: signed-in people with a durable `server_confirmed` expense journey in week W |
| Denominator | SB: accounts with an expense-family strict-v2 task in the same week |
| Unit | Person vs account, printed side by side as aggregates; no row-level join |
| Include / exclude | Canonical filters vs WMTU exclusions |
| Window | One week: UTC ISO week in PostHog, local ISO week in the DB (`render.ts` prints both) |
| Cohort | None |
| Dedupe | Distinct per system |
| Source / owner | PH H2 + SB; founder |
| Exists now? | Legacy comparison yes (30 days: 22 surfaced events / 6 persons in PH vs 43 rows / 8 accounts in SB); v2 needs new events. Healthy band 0.9–1.1 (`metrics.md` S8b); outside it, journey charts for that week are `partial coverage` |

**H3. Privacy guard**

| Field | Definition |
|---|---|
| Numerator | Keys a canonical event does not list; removed keys coming back; numbers on keys not typed as integers (on legacy events, money-word keys without a band/bucket/pct/count suffix); non-UUID strings over 40 characters on keys not allowed long strings |
| Denominator | None; each row is an incident |
| Unit | Key × event |
| Include / exclude | Canonical filters: schema-2 production app events, not internal. Old bundles are not scanned |
| Window | Last 7 closed days |
| Cohort | None |
| Dedupe | Distinct key per event |
| Source / owner | PH H3, generated from `docs/analytics/catalogue.json`; founder |
| Exists now? | No: it is empty until a schema-2 bundle reaches users, and it has not run live (403 on 12 Oct). The allowlist is `docs/analytics/catalogue.json` in this branch |

### 4.5 Self-reported [SELF]

**F1. Intent and discovery answers**

| Field | Definition |
|---|---|
| Numerator | People per answer code (`feedback_prompt_answered`) |
| Denominator | People shown the card (`feedback_prompt_shown`); response rate printed |
| Unit | Person (one `prompt_id` per showing) |
| Include / exclude | Signed-in, non-anonymous, accounts ≥72 h old; online Quick Expense saves only. Never merged with observed counts; never extrapolated to non-responders |
| Window | Last 28 days |
| Cohort | Established users |
| Dedupe | `prompt_id` |
| Source / owner | PH; founder (enabling it is an owner SQL step, staged no row → internal → all, from `supabase/manual/feedback_prompt_v1.sql`) |
| Exists now? | No: needs new events **and** your decision to enable. Read only at ≥20 answers |

---

## 5. Versioned definitions and cutovers

### 5.1 One cutover rule

- `analytics_schema` is an integer on every event. Bundles without it count as schema 1.
- A meaning change is a **new name**. Removals happen only as privacy fixes. Code-path fixes are labelled and dashboards
  annotate the OTA date.
- **PostHog cutover:** canonical charts include only persons sending `analytics_schema >= 2`. The headline switches in the
  first complete local week in which ≥80% of signed-in weekly active persons send it, **computed separately per OS**
  (OTAs are per runtime). A platform that plateaus is shown as a "legacy-only population" row.
- Legacy and v2 series are never chained into one line. Legacy events retire only by your decision, ≥90 days after
  cutover.
- **DB metrics:** no dual run. History is recomputed once under classification v2 and the date is annotated.

(The final design replaces the earlier "two consecutive weeks" and "4-week dual run" proposals in `metrics.md`.)

### 5.2 Activation: install vs anonymous person vs account

| Unit | What it is | Today [OBS] | v1 use |
|---|---|---|---|
| Install | First `Application Installed` of a PostHog person. A reinstall or second phone is a new anonymous person until sign-in | 104 installer persons in 30 days, 86 (83%) never identified (PH) | Install activation (A1) is **out of v1**. Install counts are an upper bound |
| Anonymous person | A PostHog person with no `first_seen_at` (never signed in). Includes App Review and Play pre-launch devices [HYP] | 131 of 203 app persons (65%) in 30 days (PH) | Population label `anonymous_unlabelled`, a separate row, never silently included |
| Account | `analytics.real_accounts` | 268 real, 18 internal; 26 anonymous auth users excluded (SB) | **The canonical activation unit** |

| Version | Definition | Status |
|---|---|---|
| A0 `activated` event | First of: Quick Expense/scan/Atlas log, any Atlas reply, affordability check, **opening the Solon call screen**, goal created, balance check-in, onboarding spends (`lib/analytics.ts:1247-1264`). Per-install flag wiped by Profile sign-out, so it re-fires: 3 persons fired it twice in 90 days (PH) | **Legacy.** Keeps firing (PMF survey, first-days gate use it). Never a KPI |
| A1 install activation | First open → first task within 7 local days | Out of v1 |
| A2.v1 | `first_value_7d` under classification v1 (`funnel_registered.sql`) | Current scorecard |
| **A2.v2** | S1: first strict-v2 task in local days 0–6 | **Canonical** once you approve; history recomputed |

### 5.3 Successful expense recording: durable, pending, lost

| Level | Definition |
|---|---|
| DB truth | An expense-family strict-v2 `transactions` row, at `recorded_at` |
| **Durable** (PH v2) | Journey outcome `saved` or `partially_saved` **and** either `persistence = server_confirmed`, or every queued item reached `synced`/`already_on_server` within 7 days (count ≥ `items_queued`) |
| **Pending** | Queued, unresolved, younger than 7 days. Its own column, never success |
| **Lost** | Any item finally `parked` or `removed_by_user`, or unresolved at 7 days. Discards on sign-out are counted per sign-out |
| Not success | Opening the sheet; tapping Save; the "Saved" tick (shown before any server write, EXP-07, backlog B2); `transaction_logged` (fires at local enqueue, mixes income, one per scan row; after cutover it is record volume only, never tasks) |

Why it matters: Profile sign-out runs `AsyncStorage.clear()`, which deletes the offline queue after
`transaction_logged` already fired (`app/(tabs)/profile.tsx:418-433`, `lib/offlineQueue.ts:97-107`). Today that loss is
invisible (missing data).

### 5.4 Useful AI completion: what v1 can and cannot say

The target definition (`metrics.md` §1.6.3): an answered request is *useful* when, within 30 minutes in the same
conversation, the person accepts a proposal that persists or rates the reply helpful. v1 does **not** ship the AI events
it needs (`ai_request_outcome`, `ai_reply_rated` are a later catalogue version). S6 is not on the v1 scorecard.

| We can say in v1 | We cannot say in v1 |
|---|---|
| People who received ≥1 Atlas reply: `atlas_reply_received` / `atlas_message_sent` both mean "a reply arrived" (`app/assistant/[id].tsx:2720,3019`) [OBS] | How many requests were sent, failed, timed out or were stopped (missing data, AI-1) |
| Atlas log proposals that became a durable expense: v1 journeys with `surface` `atlas_proposal`/`atlas_affordability` | What the user waited: `ai_calls.latency_ms` is model time per attempt, not the wait (AIOPS-1) |
| Client quota refusals: `atlas_limit_reached` | Helpful rate: thumbs exist only in Supabase `ai_feedback`, on Atlas chat and AIWhisper only; production state of that table not verified |
| Model attempts, errors, tokens: Supabase `ai_calls` (per attempt, no cost column, misses CSV and cache paths) | Solon usefulness: `solon_call_started` is a screen mount; `solon_call_ended` is lost if the OS kills the app [I] |
| | Goals, pots, budgets created by Atlas (no event, critic §2) |

### 5.5 Meaningful return

A **meaningful return** is a local day after the account's first-value day with ≥1 strict-v2 task. A day with only
opens or plan views is an **informational return**, printed beside it, never inside it. In v1 this is DB-only; the
PostHog "useful AI completion" branch is unavailable. "Consulting the plan predicts later tasks" stays [HYP] until
shown.

### 5.6 Feature adoption

For a feature with cadence c: **tried** = ≥1 completion while eligible; **adopted** = completions in ≥2 of the last 4
cadence periods (weekly: 2 of 4 weeks; monthly: 2 of the last 3 months); **established** = 3 of 4. Exposure, opens and
starts never count. In v1 this is computable only for DB-visible tasks. The registry `kinds`, per-feature cadence and
the decision matrix are deferred, so v1 issues no feature verdicts. The one availability piece in v1 is the digest fix
C17: a simple `scripts/posthog/featureAvailability.json` (live/off) so off features print `unavailable`, never "unused".

### 5.7 Retention

| Name | Definition | Unit |
|---|---|---|
| Week-N value retention | Share of a sign-up cohort with a strict-v2 task in local week N (week 0 = days 0–6); read only when week N has closed for every member | Account |
| W4 value retention | S5a | Account |
| Cadence-adjusted | S5b | Account |
| App-open retention | Non-resumed `$screen` return in week N. **Labelled presence, not value** | Person |

### 5.8 Status vocabulary and the three absences

Every cell carries one status; a blank is a bug.

| Status | Meaning |
|---|---|
| `ok` | Rate denominator ≥20; cells ≥5 users |
| `zero (measured)` | Instrumented, eligible population > 0, nothing happened. **This is "no observed use"** |
| `unavailable` | **Feature unavailable**: the platform or gate prevents it (e.g. Android remote push: 0 Android push tokens, SB; voice expense on Android) |
| `missing data` | The data was never sent (e.g. edits/deletes before v2, OS before v2). This document adds the label; it is not in the final design's status list, which folds "build lacks the event" into `unavailable` (`metrics.md` §0.3). Until the weekly page adds it, read such `unavailable` cells with care |
| `partial coverage` | Fewer than 80% of the population run a bundle that sends the field |
| `insufficient sample` | Denominator <20, or a cell <5 users (printed `<5`) |
| `immature` | The window is still open for some members |
| `pending` | An owner input is missing (RC export, store downloads). Never rendered as 0 |
| `n/a` | Does not apply |

---

## 6. Product outcomes vs analytics engineering acceptance (kept separate)

### 6.1 Product outcomes

What we want to move: WMTU and returning WMTU (with the L28 guard), A2.v2 activation, W4 and L28 retention, expense
journey completion and durability, time to log.

**No numeric improvement is promised before a baseline exists.**

- DB metrics: the baseline is the first v2 recomputation (history from the week starting Monday 24 Aug 2026, §3.1).
- PostHog journey metrics: no baseline until cutover, then ≥2 complete local weeks with closed windows.
- A brief may name the expected **direction** at any time. It may name a **size** only after the baseline, and the
  readout must meet the floors: denominators ≥20 for rates, ≥50 eligible for cohort thresholds, ≥30 per arm for a
  before/after verdict, otherwise `directional`.

### 6.2 Analytics engineering acceptance criteria

These say whether the measurement works. They are not product goals.

| # | Criterion | How checked |
|---|---|---|
| E1 | Type check 0 errors; full jest green, including the gate that fails a test on any `canonical_*` violation; `git diff package.json` empty | Integration gate (final design §I) |
| E2 | Analytics never blocks or changes product behaviour: with `posthog.capture` throwing, the journey-store write rejecting, or `randomUUID` throwing, the same Supabase inserts/RPCs, the same queue contents, no extra alert, the same round-up sweep | Fault-injection tests |
| E3 | No forbidden keys or content: static scan of every call plus a runtime poison test with two values (PII-shaped, and innocuous free text); H3 empty | `__tests__/analyticsForbiddenKeys.test.ts`; H3 |
| E4 | Local time is right across the clock change: offsets differ either side of 2026-10-25 01:00 UTC with `TZ = 'Europe/London'` set in the test file | Unit test |
| E5 | Journey folds are correct on fixture streams (reconstructed + real end, parked → restored → synced, concurrent save, abandoned_unreported, heavy-user weighting, closed windows) | `scripts/posthog/expenseMetrics.cjs` tests |
| E6 | Every property a query reads exists in the catalogue or the frozen legacy key list | Jest check over `lib.cjs`, query builders and scorecard HogQL |
| E7 | Release-device check passes: context fields present, `local_hour` matches the phone, lifecycle events still arrive, no `attr__testID`, and Profile sign-out sends `sign_out` → `offline_queue_discarded` (only if rows were waiting) → `identity_reset`. The code sends `sign_out` first (`app/(tabs)/profile.tsx:423-431`), unlike the order in final design §G.1 | Final design §G.1, PostHog Live events on an internal device |
| E8 | Event budgets per journey met (§10.5) | Fixture tests and Live events |
| E9 | Coverage ≥80% per OS before any v2 headline; S8b inside 0.9–1.1 after cutover | H1, S8b |
| E10 | OTA safety: native modules used are present in the live 2.3.x binaries; `npm run test:release`; `ota:prepare`/`ota:publish` only | Owner, `docs/deploy/ota-safety.md` |

---

## 7. Time and habit

### 7.1 Occurrence time vs ingestion time

- **Occurrence time** = the SDK `timestamp`, stamped when the event is queued on the device and kept through the
  persisted queue. Offline events keep their real time. Reconstructed journey ends pass the last-activity time
  explicitly, so their time is the time it happened.
- **Ingestion time** = PostHog `created_at`. (`_timestamp` and `inserted_at` are not exposed in HogQL.)
- Lag today [OBS, PH, 30 days]: custom events p50 5 s, p99 81 s, 20 of 4,403 later than a day. `$screen` p99 ≈2.2 days;
  lifecycle p99 ≈5.7 days; maximum ≈16 days. On-device queue lag for custom events: p50 4 s, 2.8% over an hour.
- Consequence: charts bucket by occurrence time; the last 2 local days of any PostHog chart are `provisional`; week
  W−1 is provisional and W−2 is final.
- DB: `recorded_at` is insert time; offline rows get the sync time. `created_at` is the user-facing date and is never
  used for activity: 292 of 403 real rows recorded in 30 days had a `created_at` more than a day earlier (SB).

### 7.2 Local hour, day and offset

Computed in the SDK's `before_send` from the event's own timestamp, so they describe the same instant:

| Property | Value |
|---|---|
| `local_hour` | 0–23 on the device clock |
| `local_dow` | ISO 1 = Monday … 7 = Sunday |
| `utc_offset_min` | Minutes east of UTC at that instant (BST +60, GMT 0, WAT +60) |

Canonical local time = UTC `timestamp` + `utc_offset_min`. `local_hour` and `local_dow` are a cross-check and allow
one-click breakdowns. They are added to every non-`$` event and to `$screen`; not to `$autocapture`, `$identify`, `$set`
or other `$` events. No event may send these names itself.

### 7.3 Why no IANA time zone is collected per event

- The SDK already sends `$timezone` (an IANA name) on every app event, but it is the zone at **cold start**, so it can
  be wrong after travel or a long-running session. It stays as the fallback for old bundles.
- A per-row zone name is hard to use in HogQL, because ClickHouse expects a constant zone [I]. The offset gives exact
  local time with one addition.
- In the DB, `profiles.timezone` holds only the current zone (`lib/timezoneSync.ts:38-65` overwrites it when the device
  disagrees). Keeping zone history would need a migration, which the design judged not worth it at this scale.
- The offset plus local hour and day answer every v1 timing question.

### 7.4 Edge cases

| Case | Rule |
|---|---|
| DST (UK 25 Oct 2026; Nigeria none) | The offset is per event. Day logic uses calendar dates (`utils/calendarDays`), never milliseconds. On the change day one hour occurs twice or not at all; heatmap cells are not re-normalised; the day is footnoted |
| Travel | PostHog local time follows the event's own offset. DB weeks use the current zone (history is re-bucketed if someone moves). Persons with >1 offset in a window can be counted as travellers (`metrics.md` §2.8); that count is not one of the 12 v1 charts, so it is an ad hoc query |
| Bad device clock | If `(hour of canonical local time − local_hour + 24) % 24` is not 0, 1 or 23, the event is `clock_suspect`: excluded from heatmaps, counted. Future timestamps clamped by ingestion are excluded too. [I] This test only works if PostHog corrects device clock skew with `$sent_at` on these app batches; not yet verified |
| Old clients (no offset) | Fall back to `$timezone` (`time_basis = launch_zone`); no `$timezone` → `time unknown`. GeoIP time zone is never used |
| Unknowns | `time unknown` is a printed bucket with its count, never imputed |
| Server events | No device time: excluded from every local-time chart |

### 7.5 Logging time vs expense date (day level only)

The exact expense date never leaves the phone. Only a day-level bucket does, computed on the device with calendar-day
arithmetic: `log_delay` ∈ `same_day`, `1d`, `2_7d`, `8_30d`, `31d_plus`, `future`, `unknown`.

| Method | What it can show |
|---|---|
| Typed Quick Expense | `same_day` or `1d` only (today/yesterday toggle, `components/ExpenseEntry.tsx:87-91`). The DB `created_at` of a "yesterday" row is synthetic (now − 24 h, EXP-17); its `recorded_at` is the real insert time |
| Voice and Siri | `same_day` only; they cannot backdate |
| Screenshot scan, receipt, statement backfill | Any band; `log_delay_oldest` too when there is more than one item. Receipts also send `source_date_delay` (printed date vs today) |
| Edits and deletes | `record_age` of the changed row |

DB approximation (exists now, labelled approximate): local `recorded_at` date minus local `created_at` date. Offline
rows inflate it; Quick Expense "yesterday" rows show 1 by construction.

### 7.6 Immediate, same-day catch-up, backfill, bulk import [HYP rule]

These labels are **derived at query time** from saved journeys and are never sent as events or properties (the final
design dropped `logging_mode` for this reason). No chart or file in the branch computes them yet; J8 prints the
`log_delay` bands they start from. The rule is the one in the expense contract (§2.3), mapped onto the v1
journey fields. It is a hypothesis; check it against [SELF] `just_bought` vs `catching_up` once there are ≥20 answers.

First match wins:

| Label | Rule at query time |
|---|---|
| 1. Bulk import | `surface = statement_backfill` |
| 2. Backfill | The oldest saved item is a day or more old: `coalesce(log_delay_oldest, log_delay)` in `1d` … `31d_plus` (Quick Expense "yesterday", receipt, scan) |
| 3. Same-day catch-up | Every item `same_day`, and either more than one item (`items_saved_band` not `1`) or `final_input_method = screenshot_scan` (a bank-app list is after the fact by nature) |
| 4. Immediate (likely) | One `same_day` item through typed, receipt, voice, Siri text or Atlas |
| Not classified | `log_delay` is `future` or `unknown`; printed with its count |

Splitting any label by self- vs reminder-initiated (§7.7) is a separate cut, not part of the rule.

Limit: we never know the purchase time within a day, so "immediate" can only ever be "same day, single item, direct
entry".

### 7.7 Self-initiated vs reminder-initiated

Both reminders default to **20:30**: the logging reminder (`lib/loggingReminder.ts:52`) and the daily balance check-in
reminder (`lib/notificationService.ts:595`). Both send `action: 'scan_expenses'` and open the balance check-in on tap
(`lib/loggingReminder.ts:140`, `lib/notificationService.ts:611`). So an evening peak may be the reminder, not a habit.

| Class | Rule (final design §F.3) |
|---|---|
| Reminder-initiated | `entry_point = push_quick_add`, or a `notification_opened` within 60 minutes before the journey start |
| Self-initiated | Everything else |
| DB companion | `timing_v2.sql`: expense tasks within ±60 minutes of the user's own `profiles.logging_reminder_minutes` vs others; `balance_check_in` excluded from the expense view |

Any reminder-timing decision reads only the **self-initiated, expense-only, user-normalised** view, with counts.
Delivery of a notification is never known; a reminder counts from the tap. Both 20:30 reminders are scheduled on the
phone as local notifications (`scheduleNotificationAsync` with a date trigger and an Android channel option,
`lib/loggingReminder.ts:143-146`, `lib/notificationService.ts:603-619`), so they are not limited by remote push.
Remote push is iOS-only today: 63 users with push tokens, all iOS, 0 Android (SB); that affects server-sent pushes,
not these two reminders. Notification opens: 10 events from 7 people in 30 days (PH).

### 7.8 Heatmaps: user-weighted vs task-weighted

| View | Formula | Answers | Bias |
|---|---|---|---|
| User-weighted (reach) | Users with ≥1 task in the cell ÷ users with ≥1 task in the window | How many people ever act at this time | Ignores frequency |
| Task-weighted (load) | Tasks in the cell ÷ all tasks | When the work happens | Heavy users dominate |
| **User-normalised (default)** | Each user's tasks weighted so that user sums to 1; summed per cell ÷ users | When the typical user acts | Light users count as much as heavy ones (intended) |

Today one account holds 48% of manual expense rows (SB), so a task-weighted heatmap would mostly show one person. Every
task-weighted view prints the top account's share, with a warning above 25%. Resolution: weekday/weekend × 4 day-parts
(8 cells) until ≥100 users; cells under 5 users print `<5`. Weekday and weekend cells are compared per day (÷5 vs ÷2).

### 7.9 Whose time zone sets cohort boundaries

| Metric family | Zone |
|---|---|
| Account cohorts, activation windows, W4, WMTU weeks (DB) | The account's **current** `profiles.timezone`, UTC when missing or invalid |
| Every PostHog local-time chart | The event's **own** local date (timestamp + offset; `$timezone` before v2), so a traveller's Sunday-night log lands on the Sunday they lived |
| Operational charts (lag, volume) | UTC, and they say so. The PostHog project time zone is never relied on |

HogQL `today()` is UTC, so local-date windows are trimmed by a day each side to stay complete in every zone.

### 7.10 Active day

| Term | Definition |
|---|---|
| Value day | A local day with ≥1 strict-v2 task (DB). In PostHog v1: a local day with ≥1 durable expense journey (expense only) |
| Presence day | A local day with ≥1 non-resumed `$screen` or custom app event. Labelled presence, never value |
| Active week | A local ISO week with ≥1 value day (the WMTU unit) |
| Depth | Value days per active week: `1`, `2–3`, `4+` |

---

## 8. Payday: why it is not in v1

- **Rejected as an event property.** A `days_from_payday` band would ship a financial schedule on every event. Only
  users who configured income would have it.
- **No decision could be made from it today:** 8 real accounts logged spend in 30 days (SB).
- **Allowed later as a DB-only analysis** with no new data: task rates by day relative to the payday credit row, only
  when ≥50 accounts have ≥2 complete pay cycles of tasks. Until then: `insufficient sample`. The final design defers it
  from v1.

---

## 9. Analysis rules

1. **Cohort maturity.** A member counts only when its own window has closed in its own zone. Immature cells are shown,
   never read.
2. **Exposure window, then outcome window.** Membership is decided in an exposure window (e.g. days 0–6, or the week a
   bundle first ran). The outcome is measured strictly after it. The exposure action can never be the outcome.
3. **State the weighting.** User-weighted for "how many people", task-weighted for "how much work", user-normalised for
   "the typical person".
4. **Small samples.** Proportions with a denominator ≥20 get a Wilson 95% interval; below that, counts only. A change
   in a count from a to b is noise unless |a − b| > 2·√(a + b) (e.g. 8 → 14 is noise). A trend needs 3 consecutive
   complete periods in one direction, or a pre-registered test. Segments: at most two dimensions at once.
5. **Correlation is not causation.** Feature users select themselves. Comparisons are stratified and tagged
   `[OBS] correlation`. Causal language is reserved for randomised tests, and still says `directional` below 30 per arm.
6. **One source per ratio.** Never divide PostHog persons by DB accounts, except the labelled reconciliation S8b.
7. **Legacy and v2 are never chained** into one line.
8. **Self-reported answers** print the response rate, are never extrapolated, never merged with observed counts, and
   are read only at ≥20 answers.
9. **Survivorship.** DB retention is printed beside deletion attempts: 24 `account_deletion_survey` events from 23
   persons in 90 days (PH) against 52 real sign-ups (SB). Deleted accounts leave DB denominators.
10. **Multiple looks.** When scanning many segments, the top finding is a hypothesis until it repeats in the next block.
11. **Did it help: the OTA bundle-split caveat.** The bundle split (`ota_update_id`, new vs old in the same weeks) is
    used **only** for journey-conditional metrics: completion, `form_ms`, error rate and fallback rate per started
    `user_open` journey. Retention, return and WMTU effects are read by calendar before/after (≥2 complete local weeks
    each side) or difference-in-differences against the platform or market that did not get the OTA. Reason: with
    `fallbackToCacheTimeout: 0` (`app.json:11`) a new bundle runs only from the second cold start, so new-bundle users
    are selected for opening the app again. OTAs are also per runtime (`runtimeVersion` policy `appVersion`), so iOS
    and Android are read separately.
12. **Pre-register.** Every change meant to move a metric gets a brief before release: one metric and version,
    population, exposure definition, outcome window, comparison, decision rule, readout date (template in
    `05-weekly-review.md`).

---

## 10. Event volume and cost

### 10.1 Today [OBS, PH, 30 days to 2026-10-11, non-internal]

| Measure | Value |
|---|---|
| App events | 21,713 from 203 app persons ≈ **107 per person per 30 days** |
| `$autocapture` (taps) | 11,981 (**55%** of app events); only 6.9% carry a `ph-label` |
| `$screen` | 2,360 (11%) |
| Lifecycle (`Application …`) | 2,392 (11%) |
| Custom app events | ≈4,372 (20%) (derived: 6,151 custom minus 1,774 web Lab minus 5 server) |
| `$set` / `$identify` | 608 (3%) |
| Foreground starts | `Application Opened` 408 + `Became Active` 1,045 ≈ **7 per app person per 30 days** (derived) |
| Expense saves | `transaction_logged` 45 events from 7 persons ≈ 0.22 per app person (derived) |

Internal persons are excluded here; they sent about as many app events again (21,878 from 8 persons). The bill
counts every event in the project: ≈45k in 30 days today (23,492 non-internal, including 1,774 web Lab events, plus
21,894 internal), far below the free 1M. The scenarios below scale only the app-user part.

### 10.2 Assumptions (stated; revisit at each 10× step)

| Assumption | Low | Base | High | Basis |
|---|---|---|---|---|
| Legacy events per MAU per month | 60 | 107 | 200 | Base measured (§10.1); low/high from `metrics.md` §6.6. Legacy events keep firing; nothing is subtracted |
| Sessions (foreground starts) per MAU per month | — | ≈7 | — | §10.1; already inside the legacy rate |
| Expense journeys per MAU per month | 0.22 | 2 | 8 | Low = today's `transaction_logged` rate (an upper bound on journeys, since a scan sends one per row); base and high are scenarios, not forecasts |
| New v1 events per journey | 2.3 | 2.3 | 2.3 | Final design §F.7: typed online +2 (started, ended), offline +3 (+ `offline_record_resolved`), scan +3 (+ capture result), backfill +2; failures add 1. Mix assumed 80% typed online, 10% offline, 10% scan, plus ≈0.1 failure events |
| Other v1 events per MAU per month | 0.3 | 1 | 3 | `identity_reset`, `expense_record_changed`, `analytics_delivery_issue` (≤1 per process, only after a drop), deletion result, discards. High includes the feedback card at its cap (3 asks per 60 days, 2 events each) |
| Autocapture share | 55% | 55% | 55% | Live (§10.1) |
| Share billed as identified events | — | most [I] | — | Anonymous events carrying `$process_person_profile=false` were ≈2,961 in 30 days; autocapture bypasses that flag (LIVE-13, CORE-13) |

Per MAU per month: low ≈61, base ≈113, high ≈221 events. v1's own share at base: ≈5.6 events (5%).

### 10.3 Scenarios

| MAU | Events/month (low / base / high) | v1 events at base | PostHog cost/month at base, all identified [I] | At base, anonymous only | Range, all identified |
|---|---|---|---|---|---|
| 1,000 | 61k / 113k / 221k | 5.6k | $0 | $0 | $0 |
| 10,000 | 0.61M / 1.13M / 2.21M | 56k | ≈$31 | ≈$6 | $0 – ≈$270 |
| 100,000 | 6.1M / 11.3M / 22.1M | 560k | ≈$1,211 | ≈$368 | ≈$672 – ≈$2,068 |

v1's marginal cost at base: $0 at 1k; ≈$14 (identified) or ≈$3 (anonymous) at 10k; ≈$58 or ≈$19 at 100k.
The free 1M events last to about **4.5k MAU (high), 8.9k (base) or 16k (low)**.

### 10.4 PostHog pricing used (fetched 2026-10-11 from https://posthog.com/pricing)

- Page text: "The first 1M events are free, every month." Free plan: 1 project, 1-year data retention, and
  "Usage stops at the free tier limits, so you can't be charged by surprise." Pay-as-you-go: the same free tier,
  6 projects, 7-year retention.
- Per-event rates (USD) from the Markdown version of the page, https://posthog.com/pricing.md (linked from the pricing
  page), same date. Product analytics and the "Identified events" add-on each list the first 1,000,000 as free:

| Monthly events | Analytics event | Identified-events add-on |
|---|---|---|
| 0–1M | $0 | $0 |
| 1–2M | $0.00005 | $0.000198 |
| 2–15M | $0.0000343 | $0.0000697 |
| 15–50M | $0.0000295 | $0.000036 |
| 50–100M | $0.0000218 | $0.0000146 |
| 100–250M | $0.000015 | $0.0000037 |
| 250M+ | $0.000009 | $0.000001 |

The cost columns assume an identified event costs the analytics rate plus the add-on [I]; check that and the rates in
the page calculator before any spend decision. Prices are USD, excluding tax.

**Two owner checks that matter more than price:** (1) which plan the project is on. On the free plan, usage stops at
the limit; that would show up as **missing data**, not as a drop in use. (2) Free-plan retention is 1 year; the page
says data older than the retention period "may be permanently deleted", so PostHog history older than a year may go.
DB metrics are unaffected.

### 10.5 Budgets (measurable)

| Budget | Value | How measured |
|---|---|---|
| Custom events per typed online save | ≤4: `log_sheet_opened`, `expense_journey_started`, `transaction_logged`, `expense_journey_ended` (+ `activated` once, + `quick_expense_category_suggested` sometimes; `expense_save_result` only on a non-durable save) | Fixture tests; Live events on a release device |
| Offline typed save | ≤5 (the 4 above + `offline_record_resolved` later) | As above |
| Screenshot scan of N rows | 3 + N × `transaction_logged` (+1 per failed save try) | As above |
| Statement backfill | 3 | As above |
| Journey end | Exactly one `expense_journey_ended` per journey, real or reconstructed | Reducer tests; duplicates per `journey_id` on H2 |
| Added payload | v1 context ≈212 B on every message, +≈51 B local time on custom and `$screen` (computed from sample JSON with a full update id). Budget ≤300 B per event | Live events inspection |
| Queue | SDK cap 1,000 events (`lib/posthog.ts:27`), whole file rewritten on each capture (CORE-20). Taps are shed when ≥600 are queued. Journey store ≤10 open journeys, no amounts, names or dates | `analytics_delivery_issue` bands (shed, overflow, HTTP drops) on H2 |
| Startup | Context built once, synchronously, at client construction; native modules loaded lazily inside `try`; journey recovery waits for PostHog and retries ≤3× at 2 s, never awaited on a user path. Zero awaited analytics calls on render, scan, save, auth or purchase | Code review, E2 fault tests, cold-start comparison before/after on the release device (no ms target until measured) |
| Dashboard queries | ≤12 PostHog charts; 2 HogQL slices + 4 SQL files a week; every HogQL query has an explicit `LIMIT`, filters by event name first, and reads one-week slices for the weekly page. Today: 62 read-only HogQL queries ran with median ≈0.81 s, max 4.5 s (2026-10-11 audit log) | Query timings in the weekly run |
| Database | v2 scorecard SQL scans the canonical view plus a join to `transactions`. On 12 Oct (268 real accounts, 1,050 candidate rows) the first versions ran into the 2-minute statement timeout, because `analytics.safe_tz()` (≈54 ms a call) ran per row; the files now call it once per account; in that form activation, retention and timing ran in 14–15 s (WMTU was not re-timed). Scaling to ≈10k MAU is untested [I] | Query time in the weekly run |

At ≈1,000 events of ≈1.0 KB [I] plus ≈0.26 KB of v1 context, a full queue file is ≈1.3 MB rewritten per capture [I].
Device upload at base is ≈113 events × ≈1.2 KB ≈ 0.14 MB per MAU per month [I].

### 10.6 Levers at scale (owner decisions, not in v1)

- Restrict tap autocapture to labelled controls: ≈93% of taps are unlabelled, so this removes about half of all events
  (`metrics.md` §6.6). Rage-tap tiles would then cover labelled controls only.
- Drop `Application Became Active`/`Backgrounded` (≈8% of events) once old bundles no longer need them.
- Retire legacy events after cutover (your decision, ≥90 days after it).
- At ≈100k MAU, per-person HogQL over 28 days risks the query time limit [I]: keep one-week slices and ask PostHog to
  materialise the hot v2 properties. Beyond ≈10k MAU, a prepared migration for a nightly weekly-task table.

---

## Sources

- Final design (wins where sources differ): `final_design.md` §0, §A–§J. Base definitions: `metrics.md` §0–§2, §6.
  Platform design: `platform.md` §2.3. Expense contract: `expense_contract.md` §2.3 (logging-mode rule, §7.6). These are in
  `design/` next to this file.
- Verified audit notes (`evidence/2026-10-11/`): `live.md` (PH and SB pulls, 2026-10-11; event inventory
  `evidence/2026-10-11/out/a1_inventory30.jsonl`, `evidence/2026-10-11/out/a5_inventory90.jsonl`; query log `evidence/2026-10-11/queries/hq.log`), `critic.md`, `server_native.md`,
  `expense_manual.md`, `dashboards.md`, `features_ai.md`, `findings-index.md` (finding ids such as EXP-07, CORE-13; "partly" verdicts read
  through their corrections).
- Code checked for this document at `f1dcad5b`: `lib/loggingReminder.ts:52,140,143-146`,
  `lib/notificationService.ts:595,603-619`, `app/(tabs)/profile.tsx:418-433`, `lib/subscription.ts:963-1040`,
  `lib/timezoneSync.ts:38-65`, `components/ExpenseEntry.tsx:87-91`, `app.json:5-11`, `lib/posthog.ts:24-27`.
- Branch code re-checked 2026-10-12: the four `scripts/ops/scorecard/*_v2.sql` files, `scripts/ops/scorecard/render.ts`,
  `scripts/posthog/expenseJourneyQueries.cjs`, `app/(tabs)/profile.tsx`, `app/voice-expense.tsx`,
  `app/siri-action.tsx`, `lib/expenseJourney.ts`. First v2 run: `evidence/2026-10-12-v2-query-validation.md`.
- PostHog pricing: https://posthog.com/pricing (plan text) and https://posthog.com/pricing.md (per-event rate tables),
  both fetched 2026-10-11.
