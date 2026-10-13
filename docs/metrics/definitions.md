# Scorecard definitions

Status: written 2026-10-10 (workstream S3, plan §2/§6/§8). The queries behind every number are in
`scripts/ops/scorecard/`, the views in `supabase/migrations/20261010152821_analytics_canonical_views.sql`
(applied to production 10 Oct), the renderer is `scripts/ops/scorecard/render.ts`. If a definition here and a query
disagree, the query is wrong: fix it and say so in the PR.

Three rules run through everything:

1. **Every rate shows its numerator, denominator, cohort dates, market, build or flow, and window.**
   A cohort with accounts still inside the window is **immature**. It is never a failure.
2. **Labels, not filters.** Market, "uncertain account", "internal-flagged" and "US-geo" are shown next to the
   numbers. Nobody is removed from a rate because of where they are.
3. **`unknown` is an answer.** So is `pending`: a missing file is never rendered as zero.

## 1. Populations

Keep four populations apart. They are not interchangeable.

| Population | Source | Counted as | 10 Oct 2026 |
|---|---|---|---|
| Store downloads | App Store Connect, Play Console (owner export, `store_downloads.json`) | acquisition only | not read |
| First opens | PostHog `Application Installed` (a person = an install; a reinstall is a new person) | acquisition, pre-sign-up funnel | ~12 real/week (audit) |
| Anonymous sessions | `auth.users.is_anonymous` (web money check, onboarding scan, test scripts) | pre-sign-up denominators only; never accounts | 26 |
| Registered accounts | `analytics.real_accounts` | everything below | 268 = 263 confirmed + 5 uncertain |

### Reconciling 263 and 268

| | n | view label |
|---|---|---|
| `auth.users` | 312 | |
| anonymous (`is_anonymous`) | 26 | `anonymous` |
| registered (non-anonymous) | 286 | |
| of which no `profiles` row | 5 | `registered_no_profile` (uncertain, kept) |
| of which profile, `is_internal` | 18 | `internal` |
| of which profile, not internal | 263 | `registered` |
| **`real_accounts`** = registered + registered_no_profile | **268** | |

The data pack's 263 filters on a `profiles` row (`join profiles`), so it drops the 5 profile-less auth users. The
audit's 268 left-joins `profiles` (Appendix A.1), so it keeps them. Both are right; they answer different
questions. The scorecard reports `account_confidence`:

* `confirmed`: a profile row, not internal, no doubt.
* `uncertain`: kept in every rate and counted separately, with `uncertain_reasons`: `no_profile_row`,
  `internal_email_pattern_not_flagged` (the email matches the internal rule but `is_internal` is false, e.g. a
  trigger gap), `demo_persona_name` ("Alex Carter").

**Geography never decides.** `market` (`uk` | `other` | `unknown`, the same table as `lib/market.ts`) and
`market_detail` (adds `ng`) are labels with a `market_basis` (`timezone` | `region` | `currency` | `none`).
The audit's Appendix A.1 SQL has no anonymous filter; that is the gap this reconciliation closes.

`scripts/ops/scorecard/population_reconcile.sql` prints these counts live, so the 312 → 263 → 268 chain can be
re-checked on any day.

## 2. A deliberate money action

A **deliberate, persisted money action** is something a real account did on purpose, that is stored. The
canonical classification is `analytics.money_action_candidates` (every row, with `action_kind` and
`excluded_reason`); `analytics.money_actions` is its strict subset.

Time is **`transactions.recorded_at`** (the database clock when Stash stored the row), never `created_at`
(which scans, plans and backdated entries set to the event date). Weeks are **local ISO weeks** (Monday
start) and days are **local calendar days**, in the account's `profiles.timezone` (UTC when missing or not a
real zone). Day arithmetic is date subtraction, never milliseconds, so the 25 Oct clock change cannot shift a
day.

### 2.1 What counts (strict)

| `action_kind` | Stored as | Written by |
|---|---|---|
| `money_in` | `type = income`, category `Income`/other, `external_id` `local:…` | `components/AddCashModal.tsx` (adds an `external_id`; a merchant defaults to "Income"), the log sheet through `lib/offlineQueue.ts` |
| `money_out` | `type = expense`, any category not listed below, `external_id` `local:…` | `lib/offlineQueue.ts`, quick expense, Atlas proposals |
| `balance_correction` | category `Adjustment` (`transfer`, or `expense` once labelled), merchant "Balance check-in" | `lib/balanceCheckIn.ts` / `lib/balanceCheckInSave.ts` through `set_manual_wallet_balance_with_adjustment` (also the "Update balance" pop-up) |
| `scan_import` | `source` `statement_scan` / `statement_import` | `lib/scanTransactions.ts:379,433` (the reviewed rows the person applied) |
| `goal_contribution` | category `Goal`, `type = expense`, merchant "Saved to …" / "Contributed to …" | `hooks/useGoals.tsx:487`, `app/(tabs)/goals/[id].tsx:828`, `hooks/useGoalWithdrawals.ts` |
| `goal_withdrawal` | category `Goal`, `type = income` (not "Refunded from …") | `hooks/useGoalWithdrawals.ts:537,622,707,794` |
| `pot_move` | category `Manual Stash` | `lib/wallet.ts:195,317` from `components/PotBottomSheet.tsx`; **also** round-up sweeps (`lib/roundupSweep.ts`, flag `roundups: true`), which only ever follow a logged expense, so they cannot create a user-week on their own |
| `plan_save` | `weekly_plans.saved_at`, after setup | `lib/plan/planRecovery.ts savePlanHomeToServer` from `hooks/usePlanWeek.ts:320` |
| `spend_plan` | `spend_plans.created_at` (big day / comeback) | `lib/spendPlanStore.ts` |
| `goal_plan` | `goal_plans.accepted_at` | `save_goal_plan` RPC (migration `20261008220034`) |

### 2.2 What is excluded, and why (`excluded_reason`)

| `excluded_reason` | Rule | Certainty |
|---|---|---|
| `sample_row` | `is_sample` | certain |
| `setup_balance` | category `Initial Setup` or merchant "Starting Balance" | certain (`lib/plan/planPersist.ts:35,149-155`; `lib/auditFacts.ts:285` uses the same test) |
| `auto_billed_subscription` | `external_id like 'subscr%'` | certain (`subscription:<id>:<due>`, migration `20260908140000_atomic_subscription_billing.sql:46`) |
| `auto_split_ledger` | `external_id like 'split:%'` | certain (`supabase/functions/_shared/splitLedger*`) |
| `auto_payday_income` | `income`, category `Income`, merchant "Income", **no `external_id`**, `is_one_off = false` | **inferred**. `lib/paydayTrigger.ts:773-785` credits payday when the app opens and writes exactly this row. A typed "add money" row always has an `external_id` (`AddCashModal.tsx:159`) and `is_one_off = true`. Before idempotency (Aug 2026) a typed row could lack the id, but not `is_one_off` |
| `auto_goal_refund` | `income`, category `Goal`, merchant "Refunded from …" | certain-ish (`supabase/functions/notify-goal-payout/index.ts:431-437`) |
| `bank_sync_import` | `bank_account_id` set and no `local:` id | inferred (no such rows exist today: the source CHECK allows only manual / statement_*) |
| `onboarding_entry` | stored within ±10 minutes of the account's Starting Balance row | **inferred**. Onboarding writes the starting balance and the spend step's rows in one flush (`planPersist.ts`), with `created_at` backdated to the spend day; `recorded_at` is the flush time. The person typed or scanned these rows, but the flow asked them to |
| `setup_plan_save` | `weekly_plans.saved_at` within 10 min of the Starting Balance (or within 1 h of sign-up when there is none) | inferred; onboarding saves the first plan (`planPersist.ts:266`) |

Duplicates and retries cannot inflate any number: `transactions` has a unique `(user_id, external_id)`
index, and every scorecard measure counts **distinct user-weeks or user-days**, never rows.

### 2.3 Known limits (stated, not hidden)

* `weekly_plans` has one row per user, so only the **latest** plan save survives; an earlier week's save is
  invisible. `goal_plans.accepted_at` is likewise the latest acceptance. Plan actions therefore under-count
  *earlier* weeks. The scorecard shows this by listing action kinds per week. A real fix is an append-only
  `plan_saved` event; it is not built (out of scope, see PR notes).
* `auto_payday_income` and `onboarding_entry` are rules of thumb. Both are shown as `is_inferred`, and the
  **lenient** view (below) puts the onboarding rows back so the effect of the rule is visible.
* "Typed a purchase" in the audit (Appendix A.2) is a different, narrower definition. Do not compare.

### 2.4 Strict and lenient

* **Strict** (`counts_strict`): the definition above. The scorecard's headline.
* **Lenient** (`counts_lenient`): strict plus `onboarding_entry` and `setup_plan_save`. A sensitivity column
  beside every strict number, never a replacement.

## 3. Measures

### 3.1 Returning weekly value user (the primary measure)

A **non-test registered account** (`analytics.real_accounts`) with a **deliberate, persisted money action** in
this local ISO week **and** in an earlier week (`analytics.returning_weekly_value_users.is_returning`).

* New stricter baseline. The audit's "22 returning weekly users" counts any activity and is **not**
  comparable; never present 22 as this measure's baseline.
* The week in progress is incomplete: it is shown, flagged `week in progress`, and never read as a drop.
* **Consulted an existing plan** is tracked separately (`consulted_plan.hogql`: PostHog `$screen` views of
  `/money-plan`, `/runway` and Home). It is people (installs), not accounts, and is never added to the value
  count. Home views are reach, not proof a plan exists.

### 3.2 Funnels (anonymous and registered are separate)

* **Anonymous / pre-sign-up** (`funnel_prelogin.hogql`, PostHog): first open → started onboarding → finished
  onboarding → saw the sign-up prompt → signed up. Denominator = every first open of the cohort week, signed
  up or not. Internal-flagged persons are removed; US-geo and unlabelled stay in. Split by `flow_version`
  (stamped on every `onboarding_*` / `signup_*` event) and build.
* **Registered** (`funnel_registered.sql`, Supabase): sign-up cohort → **first value within 7 days** (a strict
  action on local days 0-6) → first-week repetition. Split by market, platform and build
  (`profiles.app_version`, `unknown` when never written: 213 of 263 accounts on 10 Oct).
* Stable account ids after sign-in; the pre-sign-in journey is never matched to an account across devices. An
  anonymous session's id is left behind at sign-up.

### 3.3 First-week repetition

Registered accounts with deliberate actions on **≥ 2 distinct local-calendar days in days 0-6**
(`repeat_2days_7d`). Proposed threshold ≥ 20%, read only after ≥ 50 eligible accounts, ideally over two
acquisition batches. The audit's related 2/31 used another definition and is not a baseline.

### 3.4 Week-4 value retention

Share of a sign-up cohort with a strict action on **days 22-28** (local days, inclusive; `retained_w4`).
Proposed threshold ≥ 15% after ≥ 50 fully observed accounts.

### 3.5 Maturity

An account is in a denominator only when **its own window has closed in its own time zone**:
`today_local >= signup_date + 7` for 7-day measures, `today_local > signup_date + 28` for week 4. The query
returns `immature_*` (accounts still inside the window); a cohort with any is **immature**, and the renderer
also checks the cohort's last sign-up day against the read date. These are decision thresholds, not forecasts.
Show uncertainty; the sample sizes do not prove product-market fit.

### 3.6 Acquisition

First opens (PostHog, geo-IP country as a label) beside store downloads (owner export) by week, market and
campaign. A first open is not a download and a download is not a first open; the ratio is shown with both
counts and never as conversion.

### 3.7 Revenue and operating health

* Revenue: RevenueCat only (paying subscriptions, normalised MRR, proceeds, renewals), supplied as
  `revenue.json` from the S1 payer report; "pending" until then. Never count payers from `profiles.is_pro` or
  `subscription_*`. Promotional access and free trials are not paid revenue.
* Operating health: measurement coverage (platform / build / source known), the internal-flag coverage,
  release reach (`$app_version`), failures the app reports, and owner-supplied crash-free rate, purchase
  failures, job outcomes and cash spend. Failed money writes are **not instrumented**: a flat failure chart is
  not "no failures", and the renderer says so.

## 4. Attribution vocabulary

Source (`profiles.acquisition_source`, PostHog `acquisition_source`): a static list (`tiktok`, `instagram`,
`creator`, `referral`, `web_money_check`, `google_play`, ...), plus `unknown` and `other`.

| Method (how we know) | Evidence | Confidence |
|---|---|---|
| `creator_code`, `referral_code`, `web_handoff` | the person's own action | high |
| `play_install_referrer` | Play Install Referrer with a campaign | high |
| `play_install_referrer` (`google-play` / `organic`) | store organic, no tagged link | low |
| `appsflyer` | non-organic conversion with a media source | medium |
| `appsflyer` (organic / restricted) | no matched click; **not** proof of organic | low (source `unknown`) |
| `deep_link` | a campaign utm on a link that opened the app, first 7 days after install | medium |
| `unknown` | nothing observed | unknown |

A new touch replaces the stored one only when its rank is strictly higher (confidence first, then how direct
the method is); the first touch of equal strength wins. Email, push and lifecycle utms are re-engagement and
never claim acquisition. See `docs/metrics/attribution-findings-2026-10.md` and
`docs/growth/campaign-links-2026-10.md`.

`NULL` in `profiles.acquisition_*` means the account predates capture; `unknown` means capture ran and saw
nothing. `analytics.account_labels.source_effective` fills older accounts from creator redemptions, referral
redemptions and claimed web money checks (`attribution_origin = derived`).

## 5. Privacy

Nothing in analytics carries an amount, merchant, balance, description, email or a referral / hand-off code. A
campaign is one of: an owner-made id (`^(uk|ng|gl)_[a-z0-9]+(_[a-z0-9]+){0,4}$`), a known server touch key, a public
creator code, or `other`. `is_internal` is the only account flag sent to PostHog (a boolean). Scorecard queries
return aggregates only.
