# Stash behaviour measurement: outcome metrics, time and habit, feature value, dashboards

Design v1, 2026-10-11. Role: outcome metrics, time/habit measurement, feature-value framework, dashboards and analysis rules.
Status: DESIGN ONLY. Nothing in the repository, PostHog, Supabase or RevenueCat was changed. Every live write named here
(running `setup.mjs --apply`, a migration, a PostHog setting, `mark-internal.mjs --apply`) is an **owner action** and is
listed in §7.

Inputs read: the verified audit (`../evidence/2026-10-11/dashboards.md`, `live.md`, `features_ai.md`, `growth_money.md`,
`server_native.md`, `critic.md`, `_findings_index.md`, plus the relevant parts of `core.md`, `expense_manual.md`,
`expense_capture.md`), and in the clean worktree `STASH_AI-behaviour-intel` @ f1dcad5b: `docs/metrics/definitions.md`,
`scripts/posthog/{README.md,setup.mjs,lib.cjs,launchQueries.cjs,digestRules.cjs,digest.mjs}`,
`scripts/ops/scorecard/{README.md,render.ts,*.sql,*.hogql}`,
`supabase/migrations/20261010152821_analytics_canonical_views.sql`, `lib/timezoneSync.ts`, and the SDK's
`node_modules/posthog-react-native/dist/{native-deps.js,posthog-rn.js}`.
Paths below are repo-relative to that worktree unless marked `understand/…`.

Labels: **[V]** verified in code or live aggregate (cited); **[I]** inferred, to verify; **NOW** = computable from data
that exists today; **NEW** = depends on new instrumentation (§1.7); **LEGACY** = an existing event kept with its
historical meaning but no longer used for a headline.

---

## 0. How to read this design

### 0.1 Ten rules every number obeys

1. **Value is a persisted money task, never presence.** Opens, `$screen` views (including `resumed:true`), taps
   (`$autocapture`), `Application *` lifecycle events, `*_shown/_viewed/_offered/_opened` exposures and server-side
   events (`checkin_pushed`, RevenueCat webhooks) are never value. They are presence, exposure or intent, and are
   labelled as such.
2. **One unit per number.** Account (Supabase `auth.users.id`), PostHog person (an install, merged into the account on
   identify), or task. A chart never mixes units in one ratio.
3. **Counts behind every percentage.** A rate is printed `n/d (x%)` (`scripts/ops/scorecard/render.ts:147-151` already
   does this). A rate with `d < 20` prints counts only with status `insufficient sample`.
4. **Status is an answer.** Every cell carries one of: `ok`, `zero (measured)`, `unavailable`, `insufficient sample`,
   `n/a`, `immature`, `pending`, `partial coverage` (§0.3). A blank is a bug.
5. **Local time, local days.** Weeks are ISO weeks (Monday start) and days are calendar days in the user's own zone;
   day arithmetic is date subtraction, never milliseconds (the known `Math.ceil` DST bug class).
6. **Immature is not failure.** An account or install is in a denominator only when its own window has closed.
7. **Labels, not silent filters.** Market, population (signed-in / anonymous / internal), platform, build and
   environment are shown as labels or split rows. The only hard filters are: internal flag, non-app libraries
   (web Lab, server), development builds (once `env` exists), and sandbox billing.
8. **Observed, self-reported and hypothesis are never blended.** Every insight carries one tag: `[OBS]` behaviour we
   recorded, `[SELF]` what the person told us (reason codes, surveys), `[HYP]` our explanation. Source tags `[DB]`
   Supabase, `[PH]` PostHog, `[RC]` RevenueCat.
9. **Semantics are versioned.** A broken event is not redefined: a new canonical event or definition version is
   introduced, the old one is marked LEGACY with an explicit cutover (§1.8).
10. **Every new event or property names its question and decision** (§1.7). Anything that cannot is not added.

### 0.2 Question → metric → chart → decision index

| Founder question | Metric(s) | Where | Decision it informs |
|---|---|---|---|
| What are users trying to accomplish? | First-week task mix [OBS]; onboarding swipe answers and optional intent codes [SELF] | D1.2, D2.7, D5.6 | Which job the first-week experience should lead with |
| What do they do, in what order, via which entry points? | Expense flow outcomes by entry; first-three-task sequences; task share by entry | D2.1, D2.7, D4.1 | Which entry points to promote, fix or drop from Home |
| When (local time) and how often? | Time-of-week heatmaps; weekday/weekend; logging delay; repeat intervals; active days per week | D3.1–D3.7 | Reminder timing, default reminder hour, which weekly ritual to design around |
| Where do they succeed, struggle, recover, leave? | Save success rate, failure classes, recovery within 10 min, abandonment, offline durability, last-seen context | D2.1, D2.4, D5.1–D5.8 | The ranked "fix next" list (users blocked per week) |
| Which features produce repeat value for whom? | Feature ladder (eligible→exposed→opened→started→completed→repeated) by segment; value linkage | D4.1–D4.6 | The feature decision matrix (§3.5) |
| Do they return and pay? | WMTU new/retained/reactivated/churned; W4 value retention; L28 cadence retention; RC paid starts; value-before-paying | D1.1, D1.4, D6.3–D6.6 | Where the paywall sits; which habit loop to strengthen |
| How did they discover Stash? | First opens by week/market; attribution coverage; store downloads [owner export]; optional "where did you hear" code [SELF] | D6.1, D6.2 | Channel spend; whether attribution work is worth more effort |
| What to fix next? | Users blocked per week by failure/abandon point, lifecycle-weighted | D5.7 | Weekly improvement brief (§6.4) |
| Did an improvement help? | Pre-registered metric on release cohorts (`ota_update_id`), exposure period then outcome period | §6.1 rule 9, D7.1 | Keep / iterate / revert |

### 0.3 Status vocabulary and minimum aggregation sizes

| Status | Meaning | Rule |
|---|---|---|
| `ok` | Measured, population large enough | denominator ≥ 20 (rates), cell ≥ 5 users (counts) |
| `zero (measured)` | Instrumented, eligible population > 0, nothing happened | numerator = 0, eligible ≥ 1, coverage ok |
| `unavailable` | Users could not do it: feature off/gated, platform cannot (Android push: 0 Android push tokens, `../evidence/2026-10-11/live.md` §G), build lacks the event | from the availability registry (§3.2) or schema coverage |
| `insufficient sample` | Too few to read | rate denominator < 20, or a cell < 5 users (shown as `<5`) |
| `n/a` | Metric does not apply (trial-to-paid where no trial is offered) | by definition |
| `immature` | Window still open for some members | per-member maturity in own zone |
| `pending` | Owner-supplied input missing (store downloads, `revenue.json`) | never rendered as 0 |
| `partial coverage` | Fewer than 80% of the population run a bundle that emits the needed field | schema coverage (D7.1) < 80% |

Minimums: cell display ≥ 5 distinct users (privacy and noise); rate ≥ 20 in the denominator; a cohort threshold
(e.g. W4 ≥ 15%) is read only at ≥ 50 fully observed accounts (already in `docs/metrics/definitions.md` §3.3-3.4);
a before/after verdict needs ≥ 30 exposed accounts per arm, otherwise it is labelled `directional`. A heatmap's
resolution adapts to sample size (§2.3).

---

## 1. Outcome metrics

### 1.1 Units and populations

| Unit | Defined by | Use for | Known limits |
|---|---|---|---|
| **Account** | `analytics.real_accounts` (registered, non-internal, non-anonymous; `uncertain` kept and counted) | Primary metric, activation, retention, payers | Deleted accounts vanish from DB denominators (no tombstone; `../evidence/2026-10-11/critic.md` §3.3) → DB rates biased up; PostHog keeps them |
| **PostHog person** | Install-level identity; merges into the account person on `identify` (distinct_id = Supabase user id) | Pre-sign-up funnel, journeys, timing, exposure | 65% of 30-day app persons never identify (`../evidence/2026-10-11/live.md` §H); a reinstall or second device is a new anonymous person until sign-in; no `$device_id` on events |
| **Task** | One deliberate money task (§1.2): one typed/voice save, one scan or import batch, one check-in, one plan save | Task-weighted views, load | A scan batch is many DB rows; collapsed to one task |

Population labels for every PostHog chart (computed, never silently dropped):
`internal` (current person flag `is_internal = true`), `signed_in` (person has `first_seen_at`, `$set_once` at
identify, `context/AuthContext.tsx:271-273`, already used by `setup.mjs:303`), `anonymous_unlabelled` (everything
else: pre-sign-up devices, App Review / Play pre-launch devices, internal phones before sign-in). Web Lab (`$lib = web`,
72 persons/30d) and server events (no `$lib`) are excluded from app charts entirely.

### 1.2 Qualifying money tasks, classification v2

The current strict definition (`analytics.money_action_candidates.counts_strict`, migration
`20261010152821_analytics_canonical_views.sql:201-283`) is sound but misclassifies six row shapes that the audit
verified. v2 re-classifies them **in scorecard SQL, with no migration**, by joining the view back to
`public.transactions` on `source_id` (the view exposes `source_table` and `source_id`, `:206-209`).

| Rule | Row shape (verified literal) | v1 | v2 | Evidence |
|---|---|---|---|---|
| R1 | `category = 'Debt Payment'`, `bank_account_id` set, no external_id | excluded `bank_sync_import` | **counts** (deliberate debt payment, task `debt_payment`) | `lib/debtPayments.ts:78-86`; observed once (`critic.md` §3.5) |
| R2 | `type income`, `category Goal`, merchant `Refunded from …`, `external_id like 'local:%'` | excluded `auto_goal_refund` | **counts** (client goal withdrawal) | `hooks/useGoalWithdrawals.ts:534-546`; observed once |
| R3 | `category Goal`, merchant `Refunded from …`, **no** external_id, any `type` | counted as the removed member's `goal_contribution` when `type` defaulted to expense | excluded `auto_goal_refund` | `supabase/migrations/20260514000000_shared_goal_payouts.sql:1058-1071` |
| R4 | merchant `Payday auto-save` (server cron) | counted `pot_move` | excluded `auto_payday_autosave` | `supabase/functions/payday-autosave/index.ts:334`; 0 rows in 90d (no observed use) |
| R5 | `type income`, merchant `Chore reward…` (written by the parent) | counted member's `money_in` | excluded `family_income_received` | `20260806150000_family_chores.sql:555,571` |
| R6 | merchant `Pot deleted…` (refund on pot delete) | counted `pot_move` | excluded `pot_delete_refund` (housekeeping, not a money task) | `app/(tabs)/spending.tsx:590-592` |
| R7 | `external_id ~ '^(eb_\|tl_)'` (bank sync), regardless of `bank_account_id` | excluded only while `bank_account_id` is set; becomes strict after an account delete (`ON DELETE SET NULL`) | excluded `bank_sync_import` always | `critic.md` §3.6 |
| R8 | `pot_move` `Stashed to …` within 2 minutes after an expense by the same user (round-up sweep) | counted | excluded from **task counts only** as `roundup_inferred` (inferred); never changes a user-week because the expense already counts | `lib/roundupSweep.ts:68-80`, `lib/wallet.ts:195-208` |

Task taxonomy (column `task`, derived from `action_kind` + R-rules):
`expense` (money_out, not Debt Payment), `expense_import` (scan_import expense rows), `income_import`,
`income` (money_in), `balance_check_in` (balance_correction), `goal_contribution`, `goal_withdrawal`, `pot_move`,
`debt_payment`, `plan` (plan_save, spend_plan, goal_plan). **Expense family** = `expense` + `expense_import`.

Batching (task-weighted counts only): rows with `source in ('statement_scan','statement_import')` collapse to one task
per `(user_id, date_bin('5 minutes', recorded_at, timestamptz '2001-01-01 00:00:00+00'))`. A batch straddling a 5-minute boundary
counts twice (accepted, rare).

Shared CTE (every v2 scorecard file starts with it; read-only):

```sql
-- V2_TASKS: analytics.money_action_candidates re-classified (definition v2). Read-only; service role via MCP execute_sql.
with cand as (
  -- Named columns, never m.*: the view's local-date columns call analytics.safe_tz (~55 ms) per row,
  -- which ran the scorecard files into the 2-minute timeout (fixed 2026-10-12; see the *_v2.sql files).
  select m.user_id, m.account_confidence, m.market_detail, m.action_at, m.source_table, m.source_id,
         m.action_kind, m.excluded_reason, t.merchant, t.category, t.type, t.external_id, t.source as txn_source
  from analytics.money_action_candidates m
  left join public.transactions t
    on m.source_table = 'transactions' and t.id::text = m.source_id
),
cls as (
  select cand.*,
    case
      when excluded_reason = 'bank_sync_import' and category = 'Debt Payment'
           and coalesce(external_id, '') !~ '^(eb_|tl_)'                              then null                      -- R1
      when excluded_reason = 'auto_goal_refund' and external_id like 'local:%'         then null                      -- R2
      when excluded_reason is null and category = 'Goal' and merchant like 'Refunded from%'
           and external_id is null                                                     then 'auto_goal_refund'        -- R3
      when excluded_reason is null and merchant = 'Payday auto-save'                   then 'auto_payday_autosave'    -- R4
      when excluded_reason is null and type = 'income' and merchant like 'Chore reward%' then 'family_income_received' -- R5
      when excluded_reason is null and merchant like 'Pot deleted%'                    then 'pot_delete_refund'       -- R6
      when excluded_reason is null and coalesce(external_id, '') ~ '^(eb_|tl_)'        then 'bank_sync_import'        -- R7
      else excluded_reason
    end as excluded_reason_v2
  from cand
),
v2 as (
  select cls.*,
    case
      when category = 'Debt Payment'                          then 'debt_payment'
      when action_kind = 'scan_import' and type = 'income'    then 'income_import'
      when action_kind = 'scan_import'                        then 'expense_import'
      when action_kind = 'money_out'                          then 'expense'
      when action_kind = 'money_in'                           then 'income'
      when action_kind = 'balance_correction'                 then 'balance_check_in'
      when action_kind in ('plan_save','spend_plan','goal_plan') then 'plan'
      else action_kind
    end as task,
    case when action_kind = 'scan_import'
         then user_id::text || '|' || date_bin('5 minutes', action_at, timestamptz '2001-01-01 00:00:00+00')::text
         else source_table || '|' || source_id end as task_key
  from cls
),
strict_v2 as (select * from v2 where excluded_reason_v2 is null)
-- lenient v2 = excluded_reason_v2 is null or excluded_reason_v2 in ('onboarding_entry', 'setup_plan_save')
```

Merchant literals above are only used inside SQL on the server; they never leave the database (aggregates only).
R8 is applied as a separate window step in task-count queries (lag over the user's rows), not in the CTE.

**What the DB cannot see (stated gap):** budget set/edit (`category_budgets`, `profiles.budget_limits`: no event, no
history), statement-import *apply* (subscriptions/budgets written, `components/BankImportScreen.tsx:1439-1688`), goal
and pot creation, Atlas proposals other than log/contribute, and earlier weekly plan saves (one row per user,
`server_native.md` §4.4). These count as tasks only in PostHog v2 (`money_task_completed`, §1.7) and are reported as a
**PostHog-only sensitivity column**, never merged into the DB primary (merging would need row-level identity export).

### 1.3 Cadence validation (why weekly is primary)

| Job | Natural cadence | Evidence in product | Fits a weekly window? |
|---|---|---|---|
| Log an expense (deepest job) | daily–weekly | Quick Expense today/yesterday only (`components/ExpenseEntry.tsx:87-91`); daily logging reminder; streaks | yes |
| Check "safe to spend this week" / weekly plan | weekly | `weekly_plans`, weekly recap, "This week" Home number | yes |
| Balance check-in | daily–weekly | daily check-in push (`lib/notificationService.ts:611`) | yes |
| Goal contribution, pot move | payday / monthly | payday trigger, auto-save rules | **no**: a monthly saver is idle 3 of 4 weeks |
| Statement import / screenshot scan | monthly or one-off | 247 of 328 strict rows in 30d came from 2 accounts (`critic.md` §3.5) | **no** |
| Budget setting, subscription review | monthly | EditBudgetModal, subscription audit | **no** |
| Ask Atlas (affordability, check-in) | ad hoc | quota of 5 free messages per rolling window | not a habit by itself |

Verdict: the product's core promise is weekly (safe-to-spend this week, weekly plan, weekly recap) and the deepest
job (expense logging) is daily-to-weekly, so the **primary metric stays weekly**. To stop monthly jobs reading as
churn, two guards are mandatory beside it: **L28 money-task users** (rolling 28 local days) and
**cadence-adjusted retention** (S5b), and every feature is judged in its own cadence (§3.2).

### 1.4 Primary metric M0: Weekly Money-Task Users (WMTU), new vs returning

This is the scorecard's existing primary measure ("returning weekly value user", `docs/metrics/definitions.md` §3.1)
re-based on classification v2 and decomposed by growth accounting so "first-time vs repeat" is explicit.

| Field | Definition |
|---|---|
| Name | **WMTU** (weekly money-task users); headline sub-number: **returning WMTU** |
| Numerator | Distinct accounts with ≥ 1 strict-v2 task (§1.2) whose `action_local_date` falls in local ISO week W |
| Decomposition | `new` = W is the account's first-ever task week; `retained` = also had a task in W−1; `reactivated` = had a task before W−1 but not in W−1; `churned(W)` = had a task in W−1 and none in W. Identity: WMTU(W) = new + retained + reactivated; WMTU(W−1) = retained + churned. **Returning WMTU** = retained + reactivated |
| Denominator | None for the headline (a count). Rates beside it: returning ÷ WMTU(W); retained ÷ WMTU(W−1) ("week-over-week value retention") |
| Unit | Account |
| Inclusion | `analytics.real_accounts` (incl. `uncertain`, counted separately) |
| Exclusion | internal, anonymous, sample rows, every v2 `excluded_reason_v2`; lenient v2 (onboarding batch + setup plan save) shown as a sensitivity column only |
| Window | Local ISO week in `profiles.timezone` (`analytics.safe_tz`, UTC fallback); week complete when `now() ≥ week_end + 1 day + 12 h UTC` (covers UTC−12). In-progress week shown, flagged, never read as a drop |
| Cohort | Not cohort-based; `new` is by first task week. Split rows: market (`uk/ng/other/unknown`), platform, account confidence |
| Dedupe | Distinct `(user_id, week_start)`; duplicates and retries cannot inflate (unique `(user_id, external_id)`) |
| Time basis | `recorded_at` (DB insert clock). An offline row lands in the week it synced (rare; stated) |
| Source | Supabase **[DB]** (truth). PostHog v2 mirror (`money_task_completed`, `persistence='server'`) used only for journeys and reconciliation (D7.2) |
| Owner | Founder (decision owner); computed by `scripts/ops/scorecard/weekly_money_task_users_v2.sql` (new file, read-only) |
| Exists? | **NOW** (v1 numbers via `returning_weekly_value.sql`; v2 file to add). No new instrumentation needed |
| Continuity | v1 and v2 printed side by side for 4 complete weeks, then v2 is the headline; v1 kept in an appendix 8 more weeks |
| Caveats | `recorded_at` exists only from 18 Aug 2026 (back-filled from `created_at` before, `server_native.md` §4.4): no WMTU before 25 Aug 2026. Account deletion removes history (survivorship). At today's scale (30d: 43 typed spend rows from 8 accounts; one account holds 48% of manual expense rows, `live.md` §D) read counts, not rates |

Sketch (after `V2_TASKS`):

```sql
, uw as (select distinct user_id, week_start, market_detail from strict_v2),
lab as (
  select uw.*,
         min(week_start) over (partition by user_id)                       as first_week,
         lag(week_start) over (partition by user_id order by week_start)  as prev_week
  from uw
),
churn as (
  select (a.week_start + 7) as week_start, a.market_detail, count(*) as churned
  from uw a left join uw b on b.user_id = a.user_id and b.week_start = a.week_start + 7
  where b.user_id is null group by 1, 2
)
select l.week_start, l.market_detail,
       count(*)                                                              as wmtu,
       count(*) filter (where l.week_start = l.first_week)                  as new_users,
       count(*) filter (where l.prev_week = l.week_start - 7)               as retained_users,
       count(*) filter (where l.week_start > l.first_week
                          and l.prev_week < l.week_start - 7)               as reactivated_users,
       coalesce(max(c.churned), 0)                                           as churned_users,
       (l.week_start + 7 <= (now() at time zone 'UTC' - interval '12 hours')::date) as week_complete  -- Monday 12:00 UTC
from lab l left join churn c on c.week_start = l.week_start and c.market_detail = l.market_detail
group by 1, 2 order by 1, 2;
```

### 1.5 Supporting scorecard (eight metrics)

Each metric uses the same fields. "NOW" means computable today; "NEW" lists the dependency from §1.7.

**S1. Account activation (A2.v2): first money task within 7 local days of sign-up**

| Field | Definition |
|---|---|
| Numerator | Eligible accounts with ≥ 1 strict-v2 task on local days 0–6 after sign-up (day 0 = sign-up local date) |
| Denominator | Accounts in the sign-up cohort week whose own day-7 has passed (`today_local ≥ signup_date + 7`) |
| Unit / source | Account / [DB] |
| Inclusion / exclusion | `real_accounts`; exclusions as M0. Lenient v2 (onboarding-batch rows) shown as sensitivity |
| Window / cohort | Sign-up local ISO week; 11-week look-back (as `funnel_registered.sql`) |
| Dedupe | Per account (boolean) |
| Owner / file | Founder / `funnel_registered.sql` + v2 CTE (new file `activation_v2.sql`) |
| Exists? | NOW (v1 = `first_value_7d`; v2 adds R1–R8) |
| Read | Counts until ≥ 50 eligible per cohort; never compare to the legacy `activated` event |

**S2. Time to first money task (install and account level)**

| Field | Definition |
|---|---|
| Account level [DB] | Bands of local days from sign-up to first strict-v2 task: `day 0`, `day 1`, `days 2–6`, `days 7–27`, `none by day 28`; members whose day 28 has not passed are `immature` |
| Install level [PH] | From first `Application Installed` of the merged person to first `money_task_completed`: `same session (<30 min)`, `<24 h`, `1–6 days`, `7–27 days`, `none by day 28` |
| Unit | Account / PostHog person |
| Exclusion | Install level: persons whose first `Application Installed` is not their earliest event in 365 days are `reinstall/new device`, reported separately |
| Exists? | Account level NOW; install level NEW (`money_task_completed`) |
| Decision | Where the first task should be offered (onboarding spend step vs Home) |

**S3. Expense save success and durability**

| Field | Definition |
|---|---|
| S3a Save success rate | Per flow (`flow_id`, so a retry inside one sheet counts once): flows ending in `money_task_completed{task:expense, persistence:server}` ÷ flows with a save attempt (a completion of any persistence, or a `money_task_failed` with `failure_class ≠ validation`). Validation blocks are reported separately as "blocked inputs" |
| S3b Offline durability | Queued saves whose flow later has `money_task_synced{outcome:synced}` ÷ queued saves that are ≥ 7 days old (`parked` and `discarded_signout` are the losses) |
| Unit | Save attempt (`flow_id`), with a distinct-user count beside it |
| Window | 7 days rolling for the read; weekly for trend |
| Source | [PH] v2 events; cross-check: DB expense rows (D7.2) |
| Exists? | **NEW** (today failures and sync outcomes are not instrumented: `expense_manual.md` §2-3, EXP-07/08, EXP-02) |
| Decision | Reliability work on Quick Expense, offline queue, scans; the Profile sign-out queue wipe (backlog B1, §7) is sized by `discarded_signout` |

**S4. Weekly expense loggers and logging depth**

| Field | Definition |
|---|---|
| Numerator | Accounts with ≥ 1 expense-family task in week W; depth = distinct local days with an expense task in W (`1`, `2–3`, `4+`) |
| Unit / source | Account / [DB] |
| Exclusion | `expense_import` reported as its own row so one big import cannot look like a logging habit |
| Exists? | NOW |
| Decision | Whether logging is becoming a habit (depth) or a one-off (single days) |

**S5. Value retention**

| Field | Definition |
|---|---|
| S5a Week-4 value retention | Share of a sign-up cohort with a strict-v2 task on local days 22–28; eligible only when `today_local > signup_date + 28` (existing `value_retention_w4.sql`, re-based on v2) |
| S5b Cadence-adjusted (L28) retention | Of accounts with ≥ 1 task in the 28 local days ending 28 days ago (block B−1), the share with ≥ 1 task in the last 28 local days (block B). Unit account; complete blocks only |
| S5c L28 money-task users | Distinct accounts with ≥ 1 strict-v2 task in the last 28 complete local days (the monthly-cadence guard for M0) |
| Source / exists? | [DB] / NOW |
| Decision | Whether retention problems are weekly-habit problems (S5a/M0) or real loss (S5b) |

**S6. Useful AI completion users**

| Field | Definition |
|---|---|
| Numerator | Distinct signed-in persons with ≥ 1 useful AI completion (§1.6.3) in local ISO week W |
| Context | AI requests, ok replies and useful completions per surface (Atlas chat, Solon call, goal coach) |
| Unit / source | PostHog person (signed-in) / [PH]; `ai_feedback` [DB] and `ai_calls` [DB] for cross-checks |
| Exists? | **NEW** (`ai_request_outcome`, `ai_reply_rated`; today `atlas_message_sent` fires only on success and there is no failure event, `features_ai.md` §3.1) |
| Decision | Whether Atlas/Solon earns its cost and its place in activation |

**S7. Paid conversion (RevenueCat truth)**

| Field | Definition |
|---|---|
| S7a Paying subscriptions, MRR, new paid in 28 d | RevenueCat export (`revenue.json`, owner); never from `profiles.is_pro`, `subscription_*`, or `recurring_payments.source='stash_pro'` (that marker includes trials, `critic.md` §3.4) |
| S7b Paid starts and trial starts (event level) | Distinct persons with server `subscription_started` where `source='revenuecat_webhook'`, `environment='production'`, `period_type in ('NORMAL','INTRO')` (paid) or `period_type='TRIAL'` (trial) |
| S7c Value before paying | Of new paid starters, share with ≥ 1 money task in the 14 days before purchase |
| Unit / source | Subscription (RC), person (server events) / [RC], [PH server] |
| Exists? | S7a pending owner export; S7b NOW only from 10 Oct 2026 (webhook v60; earlier server events lack `source`/`environment`, `live.md` §F); S7c NEW for the PostHog task side, NOW via DB tasks joined to RC export only at aggregate level |
| Caveat | Client `subscription_started` is 0 in 90 days while purchases happened (`live.md` §F): client purchase events are LEGACY and never a payer count |

**S8. Measurement health gate**

| Field | Definition |
|---|---|
| S8a Schema coverage | Signed-in, non-internal weekly active app persons whose events carry `schema_v ≥ 2` ÷ all such persons |
| S8b Reconciliation | PostHog v2 weekly expense-family task persons (`persistence='server'`, signed-in) ÷ DB weekly expense-family task accounts. Healthy band 0.9–1.1; outside it every PostHog-based journey chart for that week is `partial coverage` |
| S8c Population hygiene | Share of weekly app persons that are `anonymous_unlabelled`; share of events from `env ≠ production` |
| Source / exists? | [PH]+[DB] / S8a, S8b NEW; S8c NOW (population) and NEW (`env`) |
| Decision | Whether this week's journey charts can be trusted at all; the cutover date (§1.8) |

### 1.6 Core definitions

#### 1.6.1 Activation (versioned)

| Version | Name | Definition | Unit | Status |
|---|---|---|---|---|
| A0 | `activated` event | First of: Quick Expense / scan / Atlas log, any successful Atlas reply, affordability check, **Solon call screen mount**, goal created, balance check-in, onboarding spends (`lib/analytics.ts:1247-1264`). Per install AsyncStorage flag, wiped by Profile sign-out (`AsyncStorage.clear()`), so it re-fires (3 non-internal persons fired it twice in 90 d, `critic.md` §3.2) | install-ish | **LEGACY**: keeps firing, never a KPI. Its PMF-survey / first-days product uses are untouched |
| A1 | Install activation | First open (earliest `Application Installed` of the merged person) → first `money_task_completed` (any persistence that is later not parked) within 7 local days | PostHog person | NEW; pre-sign-up and acquisition analysis only |
| A2.v1 | Account activation v1 | `first_value_7d` strict in `funnel_registered.sql` (classification v1) | account | current scorecard |
| **A2.v2** | **Account activation (canonical)** | S1 above (classification v2) | account | **canonical** after cutover |

Reinstalls: a merged person with an earlier `Application Installed` is a reinstall or new device and leaves the install
cohort (label `reinstall/new device`). An anonymous device that never signs in cannot be deduplicated: install-level
counts are an upper bound, stated on every chart. Multi-device: account-level metrics are unaffected; device count per
account is estimated from distinct `$anon_distinct_id` values on `$identify` events (no `$device_id` is sent).
Deleted and re-created accounts are new accounts (no tombstone).

Cutover A2.v1 → A2.v2: the week `activation_v2.sql` lands, print both for the 4 most recent complete cohorts; from the
5th week A2.v2 is the headline. Because A2 is DB-based, older cohorts are recomputed under v2 (retroactive is
legitimate: same stored rows, documented rules). A1 starts only when S8a ≥ 80%.

#### 1.6.2 Successful expense recording

| Level | Definition | Source |
|---|---|---|
| **E-DB (truth)** | A `transactions` row in the expense family that is strict-v2, i.e. persisted on the server, at `recorded_at` | [DB] |
| **E-PH completed** | `money_task_completed{task:'expense'}` with `persistence='server'` (server write confirmed: insert + balance RPC succeeded) | [PH] NEW |
| **E-PH provisional** | `persistence='queued'` (offline queue durable on disk); becomes successful at `money_task_synced{outcome:'synced'}`; lost if `parked` or `discarded_signout` | [PH] NEW |
| Not success | Opening the sheet, tapping Save (autocapture fires even on disabled buttons, `expense_manual.md` §0), a "Saved" tick shown before the server write (`components/QuickExpenseModal.tsx:473-482`), `transaction_logged` (LEGACY: fires at local enqueue, mixes income, one per scan row, misses most entry paths; `dashboards.md` §3 #10, EXP-03) | — |
| Batch | One scan/import save = one task with `rows_band` (`1`, `2–5`, `6–20`, `21+`); rows counted only in [DB] | — |

#### 1.6.3 Useful AI completion

Ladder: **requested** (`ai_request_outcome`, any outcome) → **answered** (`outcome='ok'`) → **useful** → **repeated**.
An answered request is *useful* when, in the same conversation within 30 minutes, any of:
(a) the person accepts a proposal that persists (`money_task_completed` with `surface` in `atlas_proposal`,
`atlas_affordability`, or a goal/pot/budget task with `surface='atlas'`);
(b) the person rates the reply helpful (`ai_reply_rated{rating:'up'}`; mirror of Supabase `ai_feedback` without the
excerpt);
(c) Solon: a call with `turns ≥ 2` and `end_reason` not `fatal`/`error`, followed by (a) or (b).
A bare successful reply is *answered*, never *useful*. A Solon call screen mount is *opened*, never activation.
Repeated = useful in ≥ 2 distinct local weeks of the last 4.

#### 1.6.4 Meaningful return

A **meaningful return** is a local calendar day after the account's first-value day on which the account completes
≥ 1 strict-v2 task (or, PostHog-only, a useful AI completion). A day with only opens or plan viewing is an
**informational return** and is reported beside it, never inside it (consistent with `consulted_plan.hogql`).
`[HYP]` "consulting the plan predicts later tasks" is testable with D4.3 and stays a hypothesis until shown.

#### 1.6.5 Feature adoption

For feature F with cadence c (§3.2): **tried** = ≥ 1 completion while eligible; **adopted** = completions in ≥ 2
distinct cadence periods out of the last 4 (weekly: 2 of the last 4 weeks; monthly: 2 of the last 3 months, i.e.
≥ 8 weeks of observation); **established** = 3 of the last 4 periods. Exposure, opens and starts never count.

#### 1.6.6 Retention

| Name | Definition | Unit |
|---|---|---|
| Week-N value retention | Share of a sign-up cohort with a strict-v2 task in local week N after sign-up (week 0 = days 0–6); mature only when week N has closed for every member | account |
| Cadence-adjusted retention | S5b | account |
| App-open retention | `$screen` (non-resumed) return in week N; **labelled presence, not value** | PostHog person |

### 1.7 Instrumentation this design depends on

Names are proposed for the metrics contract; the event catalogue may rename them, in which case the definitions map
one-to-one through the listed properties. All capture stays fire-and-forget inside `track()` (`lib/analytics.ts:120-129`),
exception-safe, no awaits on user paths. No amount, merchant, description, typed text, AI content, id, code, raw error
or exact expense date is sent.

| # | Event / property | Values | Question it answers | Decision it supports |
|---|---|---|---|---|
| P1 | `schema_v` (super) | int, starts at 2 | Which data obeys v2 semantics? | Cutover date; trust gate (S8a) |
| P2 | `platform` (super, `Platform.OS`) | `ios`/`android` | Do iOS and Android users succeed and return differently? (no `$os` today, `live.md` §C) | Platform-specific fixes |
| P3 | `ota_update_id` (first 8 chars of `Updates.updateId`, or `embedded`), `runtime_version` (super, expo-updates) | short strings | Which bundle produced this behaviour? Did the fix reach people? | Release-cohort comparisons; "did it help" |
| P4 | `env` (super) | `production`/`preview`/`development` from `__DEV__` + `Updates.channel` | Is this a real user on a store build? (dev clients write to prod today, `critic.md` §3.9) | Hard filter |
| P5 | `entitlement_state` (super, re-registered on change) | `free`/`trial`/`paid`/`promo`/`unknown` | Was the person eligible for a Pro surface; value before paying | Paywall placement; eligibility denominators |
| P6 | `local_hour` (0–23), `local_dow` (1–7 ISO), `utc_offset_min` (int) on every `track()`/`screen()` event, computed at capture | ints | When in the user's day/week did it happen? | Reminder timing; weekly ritual design |
| P7 | `money_task_completed` | `task`, `surface`, `entry`, `method` (`typed`/`voice`/`siri`/`receipt_prefill`/`screenshot_scan`/`statement_import`/`atlas`), `persistence` (`server`/`queued`), `flow_id`, `rows_band` (batches), `logging_delay_band` (single) or `rows_same_day`/`rows_1d`/`rows_2_6d`/`rows_7_30d`/`rows_31d_plus` (batch, capped 99) | What value happened, where from, how, how late? | M0 mirror, S3, D2, D3 |
| P8 | `money_task_failed` | `task`, `surface`, `entry`, `method`, `failure_class` (`validation`/`network`/`server`/`auth`/`quota`/`offline_card`/`unknown`), `flow_id` | Where do saves fail and why? | Reliability backlog |
| P9 | `money_task_synced` | `task`, `outcome` (`synced`/`parked`/`discarded_signout`), `queue_age_band` (`<1h`,`1–24h`,`1–7d`,`7d+`), `flow_id` | Do offline saves survive? | Offline queue fixes |
| P10 | `offline_queue_discarded` | `count_band` (`1`,`2–5`,`6+`), `reason` (`sign_out`/`account_delete`) | How much unsynced data does Profile sign-out destroy? (measure only; behaviour unchanged) | Prioritise backlog B1 |
| P11 | `flow_id` (uuid v4 via expo-crypto) on existing open events (`log_sheet_opened`, `balance_checkin_opened`, scan/import opens) + `visible` on `log_sheet_opened` (false when opened behind the Face ID vault, EXP-06) | additive props | Which opens ended in success, failure or abandonment? | Flow-level funnels without joins |
| P12 | `ai_request_outcome` | `surface` (`atlas_chat`/`solon_call`/`goal_coach`/`goal_chat`/`simulator`), `persona`, `outcome` (`ok`/`error`/`timeout`/`network`/`quota`/`stopped`), `latency_band` (`<2s`,`2–5s`,`5–15s`,`15s+`) | Do AI requests succeed and how long do people wait? | AI reliability and cost |
| P13 | `ai_reply_rated` | `surface`, `rating` (`up`/`down`) | Was the reply helpful? (today only in Supabase, `features_ai.md` §3.1) | Useful AI completion |
| P14 | `paywall_opened` | `trigger` (registry feature id), `offering_state` (`loaded`/`loading`/`failed`) | How many people actually saw the paywall? (`paywall_viewed` is lost when the modal closes before offerings load, GM-07) | Paywall reach and placement |
| P15 | `purchase_outcome` | `outcome` (`success`/`cancelled`/`failed`/`pending`), `is_trial`, `plan`, `trigger`, `failure_class` | Where do purchases fail on the client? | Purchase-flow fixes |
| P16 | `feedback_prompt_shown` / `feedback_reason_given` / `feedback_prompt_dismissed` | `prompt_id`, `code` (controlled list) | What were they trying to do; what got in the way? [SELF] | Brief evidence; never a headline |
| P17 | Registry config: `kinds` (event → `exposure`/`open`/`start`/`complete`/`fail`/`system`/`server`), `availability` and `cadence` per feature in `lib/analyticsFeatures.json` | config, not events | Is a low number "no use" or "could not use"? | Decision matrix inputs |
| P18 | `money_task_corrected` (catalogue owns the final shape; EXP-01) | `task`, `action` (`edit`/`delete`/`undo`), `age_band` (`<1h`,`1–24h`,`1–7d`,`7d+`), `method_of_original` | Are saved expenses (especially scanned rows) wrong often enough that people fix them? | Scan extraction quality work; undo placement |
| P19 | `home_variant` (super) | `focused`/`classic` | Which Home did this person see? (`lib/homeFocused.ts:11-54`, no property today) | Home card decisions without confusing variants |

Controlled reason codes (proposal for analysis; the final list belongs to the catalogue; shown only behind a
disabled-by-default control, after a completed task or on an idle Home, never while typing, saving, paying,
answering a permission prompt or recovering from an error):
intent `log_spend`, `check_safe_to_spend`, `plan_week`, `save_for_goal`, `understand_spending`, `ask_ai`,
`manage_subscriptions`, `split_bill`, `other`;
friction `too_slow`, `couldnt_find`, `didnt_understand`, `wrong_result`, `didnt_trust_numbers`, `not_now`, `other`;
discovery `friend`, `tiktok`, `instagram`, `creator`, `search`, `app_store_browse`, `school_uni`, `other`.

### 1.8 Legacy catalogue and cutover rule

| Legacy (kept firing, meaning frozen) | Why it cannot be a headline | Canonical replacement |
|---|---|---|
| `transaction_logged` | Local enqueue, income mixed in, N per scan row, most paths missing, currency symbol vs code (EXP-03, LIVE-09) | `money_task_completed{task:'expense'}` + [DB] |
| `activated` | Per install, wiped by sign-out, counts a Solon screen mount (ACT-1) | A2.v2 [DB], A1 [PH] |
| `paywall_viewed` | Fires only after offerings load; `trigger` on 37% (LIVE-18, GM-07) | `paywall_opened` |
| client `subscription_started`, `free_trial_started` | Trials included; 0 events in 90 d despite purchases; duplicates server name (D01, LIVE-01) | `purchase_outcome` (client journey) + server RC events (truth) |
| `atlas_message_sent` | Means "reply arrived", not "sent" (AI-1) | `ai_request_outcome` |
| `onboarding_completed` | Means "plan save call returned", fires on `saved===false` (ONB-1) | kept as an onboarding step; value = A2.v2 |
| `$screen` with `resumed:true` | A foreground resume, not a visit | excluded from opens |

**Cutover rule.** Dual-emit from the first bundle with `schema_v = 2`. The cutover Monday is the first Monday after
**two consecutive complete weeks with S8a ≥ 80%**. Before it, every affected chart shows the legacy series and the v2
series side by side with the coverage figure. After it, legacy tiles move to a "Legacy" dashboard (descriptions say
"LEGACY since <date>, see v2 · …"). If coverage plateaus below 80% for 6 weeks because old binaries cannot take the
OTA (OTA policy is per app version), cut over anyway and report the uncovered persons as a separate
`legacy-only population` row. Legacy events are never redefined and are retired only by an owner decision.

---

## 2. Time and habit

### 2.1 Which clock and whose time zone

| Time | Meaning | Use |
|---|---|---|
| PostHog `timestamp` | Device time at enqueue (`@posthog/core` `prepareMessage`, `core.md` §2.3); kept through the persisted queue. PostHog corrects device clock skew using `$sent_at` [I: verify on RN batches] | Event order, intervals, local time (with offset) |
| `utc_offset_min` (NEW, P6) | Device zone offset at the moment of capture | Canonical local time = `timestamp` (UTC) + offset |
| `local_hour`, `local_dow` (NEW, P6) | Device wall clock at capture | Verification of the canonical value; flags bad clocks |
| `$timezone` (exists on 100% of RN events, `understand/out/c0_prop_keys.jsonl`) | Zone at **cold start**: the SDK computes app properties once in the constructor (`posthog-rn.js` `_appProperties = getAppProperties()`) | Fallback local time for pre-v2 events (`time_basis='launch_zone'`) |
| `transactions.recorded_at` | DB insert clock | DB task time (insert time; offline rows = sync time) |
| `transactions.created_at` | The financial event date the user chose (date-only meaning; QE backdate is synthetic now−24 h) | Logging delay (DB approximation) only |
| `profiles.timezone` | **Current** device zone, overwritten on app start when it changes (`lib/timezoneSync.ts:37-63`) | DB local days and weeks (via `analytics.safe_tz`) |

**Whose zone controls cohort boundaries.**
- Account cohorts, activation windows, W4, WMTU weeks: the **account's current `profiles.timezone`** (UTC when
  missing or invalid), exactly as the canonical views do. Limit: history is re-bucketed if the person moves zone; the
  DB keeps no zone history and storing one would need a migration, which is not justified at this scale.
- Install cohorts and every PostHog local-time chart: the **event's own local date** (`timestamp + utc_offset_min`, or
  `$timezone` for pre-v2), so a traveller's Sunday-night log lands on the Sunday they lived.
- The PostHog project time zone is never relied on: every query converts explicitly from UTC. Operational charts
  (ingestion lag, volume) use UTC and say so.

### 2.2 Active day and active week

| Term | Definition |
|---|---|
| Value day | A local calendar day with ≥ 1 strict-v2 task [DB] (or v2 `money_task_completed` [PH]) |
| Presence day | A local day with ≥ 1 non-resumed `$screen` or custom app event; labelled presence |
| Active week | A local ISO week containing ≥ 1 value day (= the M0 unit) |
| Depth | Value days per active week: `1`, `2–3`, `4+` |

### 2.3 Hour × weekday heatmaps

Let T be the qualifying tasks in the window (default 28 complete local days), each with user u, local weekday d and
local hour h (canonical local time), scan batches already collapsed to one task.

| View | Formula | Answers | Bias |
|---|---|---|---|
| **User-weighted (reach)** | R(d,h) = distinct users with ≥ 1 task in cell ÷ distinct users with ≥ 1 task in window | "What share of active users ever do a task at this time?" | Ignores frequency |
| **Task-weighted (raw)** | N(d,h) = tasks in cell ÷ all tasks | "When does the work happen?" (load, server capacity, support) | Heavy users dominate (one account = 48% of manual rows today) |
| **User-normalised (default)** | S(d,h) = Σ over tasks in cell of 1/|T_u| ÷ |U| (every user's weights sum to 1) | "When does the typical user do tasks?" | Light users count as much as heavy ones (intended) |

Resolution ladder (chosen automatically by the number of users in the window, so cells stay ≥ 5 users):
L1 `weekday/weekend × 4 day-parts` (00–05, 06–11, 12–17, 18–23; 8 cells) below 100 users; L2 `7 weekdays × 4 day-parts`
(28 cells) from 100; L3 `7 × 24` (168 cells) from 500. Cells under 5 users print `<5`. Weekday cells are compared per
day (÷5 vs ÷2 for weekend). Every heatmap prints the users and tasks behind it and the share of tasks dropped as
`clock_suspect` or `time unknown`.

### 2.4 Weekday versus weekend

Weekend = local ISO day 6–7 (Saturday, Sunday; true for UK, Nigeria and UAE today). Report: share of value days on
weekends (user-normalised) against the uniform expectation 2/7 = 28.6%, with counts; and per-day task rate weekday vs
weekend. Decision: whether a weekend-specific prompt (e.g. Sunday plan for next week) is worth testing.

### 2.5 Logging delay

Definition: `delay = local date at save − expense date` (date-only arithmetic, computed on device; the exact expense
date is never sent). Bands: `future_dated` (< 0), `same_day` (0), `next_day` (1), `2_6_days`, `7_30_days`,
`over_30_days`, `unknown`. Single saves send `logging_delay_band`; batches send per-band row counts (P7).

| Method | Expected shape | Why it matters |
|---|---|---|
| Typed Quick Expense | only `same_day`/`next_day` (UI offers today/yesterday) | share of `next_day` = catch-up behaviour |
| Voice / Siri | `same_day` only (cannot backdate, `expense_manual.md` §1) | — |
| Screenshot scan / statement import | wide | shows scans used as catch-up vs as a daily habit |

DB approximation (NOW, labelled approximate): `(recorded_at at time zone tz)::date − (created_at at time zone tz)::date`
for expense-family rows; offline-queued rows inflate it (queue time is indistinguishable in the DB), QE backdated rows
show 1 by construction.

### 2.6 Repeat intervals and habit segments

For each account, sort value days; gaps g = d(i+1) − d(i) in local days. Report the gap distribution (`1`, `2–3`,
`4–7`, `8–14`, `15–35`, `36+`) both task-day-weighted and per account (median gap). Habit segment from the median gap
over the last 84 days with ≥ 3 value days: `daily-ish` (≤ 2), `weekly-ish` (3–9), `monthly-ish` (10–35),
`irregular` (> 35); fewer than 3 value days = `too few days`. Per feature, the same on that feature's completions
(feeds the cadence check in §3.2). Decision: which segment to design reminders for, and whether the weekly ritual fits
how people actually behave.

### 2.7 Time from first open to first task

S2 above. Additionally the first-week path: the ordered list of each new account's first three distinct task types in
days 0–6 (e.g. `expense → expense → plan`), top sequences with ≥ 5 accounts, rest `other`.

### 2.8 Edge cases

| Case | Rule |
|---|---|
| DST (UK 25 Oct 2026; Nigeria none) | All day logic is date arithmetic. On a transition day one local hour occurs twice or never; heatmap cells are not re-normalised (≤ 1 of 672 cell-hours per 28 days), the day is footnoted |
| Travel | Event-level offset keeps PostHog local time correct; DB weeks use the current zone (stated). Persons with > 1 distinct `utc_offset_min` in the window are counted as `traveller` on D7.6 |
| Bad device clock | v2: if `(toHour(canonical) − local_hour + 24) % 24 ∉ {0, 1, 23}` the event is `clock_suspect`: excluded from heatmaps, counted on D7.6. Future timestamps clamped by ingestion are also excluded |
| Old clients (no P6) | Fall back to `$timezone` (zone at cold start), `time_basis='launch_zone'`; no `$timezone` → `time unknown`. GeoIP time zone is never used (IP location, VPNs, and GeoIP may be disabled for privacy) |
| HogQL zone functions | ClickHouse may reject a non-constant zone argument [I]; the fallback is generated in JS as `multiIf($timezone = 'Europe/London', toHour(toTimeZone(timestamp, 'Europe/London')), …)` over the zones seen in the last 90 days, other zones → `time unknown` |
| Late events | Custom events: p50 5 s, p99 81 s, 0.45% later than 1 day; lifecycle and `$screen` have a multi-day tail (`live.md` §E). The last 2 local days of any PostHog chart are `provisional`; the weekly read happens Monday 12:00 UTC |
| Server events | No `$lib`, ingest or store time: excluded from every local-time chart |
| Unknowns | `time unknown` is a printed bucket with its count, never imputed |

### 2.9 Payday timing: rejected as instrumentation, allowed as a DB analysis

Rejected as an event property in v1: a `days_from_payday` band would ship financial-schedule data on every event, only
users who configured income have it, and at today's scale (8 typed loggers in 30 days) no decision could be made.
Allowed as a **quarterly DB-only analysis** with no new data: for accounts with configured pay cycles, compute
user-normalised task rates by day relative to the payday credit row (merchant `Income`, the auto payday shape already
identified by `auto_payday_income`), buckets `−3…−1`, `0`, `+1…+3`, `+4…+10`, `rest`, against the uniform expectation.
Run it only when ≥ 50 such accounts have ≥ 2 complete pay cycles of tasks. Decision it would inform: timing of plan
and goal prompts around payday. Until then: `insufficient sample`.

---

## 3. Feature value framework

### 3.1 The ladder

| Step | Definition | Never counts |
|---|---|---|
| **Eligible** | Signed-in (or install, for pre-sign-up features), non-internal, production person active in the window (≥ 1 presence day) who meets the feature's availability: platform, minimum native build, flag, market, entitlement, quota | People the feature cannot reach |
| **Exposed** | Saw the entry point: an `exposure`-kind event fired while the surface was visible (focus-guarded and `AppState` active) | Mount-time impressions on retained tabs that are not focus-guarded (EXPO-1 list) are reported as `exposure (unguarded)` and excluded until fixed |
| **Opened** | An `open`-kind event or a non-resumed `$screen` of the feature's route | `resumed:true` screens; redirect routes (`/two`); `FeatureUnavailable` landings (feature `unavailable`) |
| **Started** | First meaningful input or action (`start` kind; for flows with `flow_id`, an attempt) | Opening alone |
| **Completed** | The feature's value step (`complete` kind), persisted where persistence applies | Exposure, open, start, intent taps |
| **Repeated** | Completed in ≥ 2 cadence periods out of the last 4 (§1.6.5) | Two completions in the same period |

Exposure rules: one exposure per surface per person per local day for reach; frequency reported separately; a push
send is `sent` (server), never exposure; a notification counts from the tap (`notification_opened`) because delivery is
unknowable (`growth_money.md` §1.3); a gated route's `$screen` with a `pro_gate_viewed` in the same second is an
exposure to the gate, not an open of the feature.

Rates shown: exposed/eligible (discovery), opened/exposed (pull), started/opened (intent), completed/started (success),
repeated/completed (value). Each with counts and status.

### 3.2 Registry extensions (P17) and cadence

Add to `lib/analyticsFeatures.json` (config consumed by app and scripts; no behaviour change):

```json
"kinds":   { "log_sheet_opened": "open", "money_task_completed": "complete", "money_task_failed": "fail",
             "scan_gift_shown": "exposure", "dashboard_viewed": "exposure", "copy_mode_active": "system",
             "checkin_pushed": "server", "...": "..." },
"featureMeta": {
  "transactions": { "cadence": "weekly",  "availability": { "status": "live" } },
  "goals":        { "cadence": "monthly", "availability": { "status": "live", "free_limit": 3 } },
  "solon_voice":  { "cadence": "adhoc",   "availability": { "status": "live", "requires": "pro_or_free_call" } },
  "tax":          { "cadence": "monthly", "availability": { "status": "off", "reason": "off_thesis_gate" } },
  "bank_linking": { "cadence": "monthly", "availability": { "status": "off", "reason": "open_banking_flag_false" } }
}
```

A jest guard (extend `__tests__/analyticsFeatures.test.ts`) requires every registered event to have a kind and every
feature a cadence and availability. Cadence values: `daily`, `weekly`, `monthly`, `adhoc`, `oneoff`. The repeat window
for `adhoc` is 2 of the last 4 weeks; `oneoff` features have no repeat step.

**Unavailable today (status `unavailable`, never "no use", never a retire candidate):** tax, complaints, credit health,
debt help, summer challenge (off-thesis gate, `lib/featureGates.ts:26-54`); open banking / bank linking and providers
(`app.config.js:76-118` flags false); giveaway (flag false); Android push notifications (no FCM config, 0 Android
tokens); voice expense on Android and old binaries (native module iOS only); Focused Home slots below native 2.3.3.

### 3.3 Feature specifications (proportionate depth)

Legend for the last column: NOW = ladder computable today (with stated caveats); NEW = needs §1.7.

| Feature (cadence) | Eligible | Exposed | Opened | Started | Completed (value) | Repeated | Failure signal | Data |
|---|---|---|---|---|---|---|---|---|
| **Expense logging** (weekly) | all signed-in | Home FAB / plan check-in / reminder push / widget (per `entry`) | `log_sheet_opened{visible}` (`flow_id`) | amount entered → attempt | E-PH completed / E-DB (§1.6.2) | adopted = 2 of 4 weeks | `money_task_failed`, sync `parked` | DB NOW; flow NEW |
| **Onboarding** (oneoff) | first opens on the swipe flow | first `onboarding_step_viewed` | `onboarding_started` | first `onboarding_step_completed` | account created and plan saved with `saved=true` (additive prop on `onboarding_completed`); **value outcome = A2.v2** | n/a | save failure (today emits nothing, `PlanOnboardingFlow.tsx:922-923`) | step reach NOW; save outcome NEW |
| **Home / dashboard** (daily) | all signed-in; Focused Home only ≥ native 2.3.3 (`home_variant` super prop) | each card's focus-guarded `*_shown` | `$screen /` non-resumed | card tap | a task whose `entry` is a Home card/FAB within the same flow | — | — | Home has no value of its own: judged by task share by Home entry and card tap → task conversion |
| **Budgets / planning** (weekly plan, monthly budgets) | all signed-in | `budget_rebalance_shown`, plan card | `/money-plan`, EditBudgetModal open (needs open event; `budget_viewed` is dead) | edit begun | `plan` task [DB] (latest-only), `money_task_completed{task:'plan_save'|'budget_set'}` [PH] | 2 of 4 weeks (plan), 2 of 3 months (budget) | none | DB partial NOW; PH NEW. Consulted-plan views stay separate |
| **Goals** (monthly) | all signed-in; 3 free goals | `goal_coach_shown`, goals card | `$screen /goals…` | goal form opened | `goal_created` (all surfaces incl. Atlas `GoalBottomSheet`, missing today, `critic.md` §2), `goal_contribution` [DB] | contribution in 2 of last 3 months | none | contribution NOW; creation partially (Atlas path NEW) |
| **Pots** (monthly) | all signed-in; 3 free pots | pots card | `$screen /spending` (**remap from `budgets` to `pots`**, MAP-1) | pot sheet opened | `pot_created`, `pot_move` [DB] (R6/R8 applied) | 2 of 3 months | none | NOW (with remap) |
| **Atlas chat** (adhoc) | signed-in; quota state (`entitlement_state`, free messages) | `aha_cta_shown`, AIWhisper | `atlas_chat_opened` | `ai_request_outcome` (any) | useful AI completion (§1.6.3) | useful in 2 of 4 weeks | `outcome` ≠ ok; `atlas_limit_reached` (gate, not failure) | NEW (today success-only events) |
| **Solon voice** (adhoc) | Pro or one free call | `solon_free_call_offered`, badge | `solon_call_started` (screen mount) | first user turn (`turns ≥ 1` on `solon_call_ended`) | useful completion (§1.6.3 c) | 2 of 4 weeks | `end_reason='fatal'`, `error_count`, `solon_call_blocked` (gate) | partly NOW; useful NEW |
| **Screenshot scan** (monthly/adhoc) | free scan allowance or Pro | `scan_gift_shown`, import nudge | `$screen /scan-expenses`; Home Money Scan modal has no `$screen` (EC-11) → open event with `flow_id` | capture started | `money_task_completed{method:'screenshot_scan'}` / DB `statement_scan` rows | 2 of 3 months | extraction empty / error / timeout; `402` free-scan wall is a **gate**, not a failure (EC-06) | DB NOW; stages NEW (EC-01: no stage events today) |
| **Statement import** (monthly) | as scan | import nudge | `/import` or modal open | `statement_scan_started` | backfill rows [DB `statement_import`]; **apply** (subscriptions/budgets) `money_task_completed{task:'import_apply'}` [PH] | 2 of 3 months | `statement_scan_failed` minus gate rows | partly NOW |
| **Notifications** (daily) | iOS with permission granted and a push token (Android `unavailable`) | `sent` from `lifecycle_messages` / `push_tickets` [DB] (from 11 Oct 2026 only) | `notification_opened` (by `kind`/`touch_key`) | — | a task within 60 minutes of the open (attributed), within 24 h (assisted) | 2 opened-and-completed in 4 weeks | dead-end destinations (`destination='typed'`, no route, GM-13) | opens NOW; send baseline only from 11 Oct |
| **Notification permission** (oneoff) | iOS persons with state `none`/`quiet` | `notif_preprompt_shown`, onboarding reminder step | — | OS prompt (where tracked) | `notification_state` becomes `full` [person prop] | n/a | denied | NOW, fragmented vocabularies (GM-15) |
| **Pro / paywall / purchase** (oneoff, renewals monthly) | `entitlement_state` free | `pro_gate_viewed` (gate) | `paywall_opened` | `purchase_outcome` attempt (today only autocapture `paywall.purchase`) | **RC truth**: trial start, paid start (server, production) | renewal (`subscription_renewed`, RC) | `purchase_outcome{failed}`, `subscription_billing_issue` | server NOW from 10 Oct; client NEW |

Features not listed (roast, split bill, challenges, shopping lists, runway, referral, family, net worth, subscriptions
audit) use the same ladder generated from the registry kinds; they get a row in D4.1 automatically and a verdict only
when their samples allow.

### 3.4 Value linkage (does completing F go with later value?)

For a 4-week block B, take accounts with ≥ 1 task in B. Compare completers of F with non-completers on the share with
≥ 1 task in the next block B+1, **within strata** of: sign-up month, value days in B (`1`, `2–3`, `4+`), market,
platform. Report the stratified difference with counts per stratum and the pooled difference (Mantel–Haenszel style
weighting by stratum size). Strata with < 5 users per side are dropped and the dropped share is printed. Label
`[OBS] correlation`. It can rank features for investigation; it never claims a feature causes retention.

### 3.5 Feature decision matrix

Computed per feature per complete 4-week block (monthly-cadence features: per 8-week block). A verdict is issued only
when the same pattern holds for **two consecutive blocks** and the sample floors are met; otherwise the verdict is
`collect evidence`. Comparisons are **relative to same-cadence peers** (quartiles of the live features with the same
cadence), not fixed percentages; the only absolute numbers are sample floors.

| Verdict | Signal pattern | Sample floor | Typical action |
|---|---|---|---|
| **Improve reliability** | Failures (`fail` kind, non-gate) are the largest loss between started and completed, or failure share of starts is in the top quartile of peers | ≥ 20 starts | Fix the failing class first (D5.1) |
| **Simplify** | completed/started in the bottom quartile and abandonment (no outcome within 30 min) dominates failures; drop concentrated at one step | ≥ 20 starts | Remove a step, prefill, change defaults |
| **Improve discovery** | exposed/eligible in the bottom quartile, while opened/exposed and completed/started are at or above median | ≥ 30 eligible, ≥ 10 exposed | Move or label the entry point |
| **Deepen value** | completed/started at or above median, repeated/completed in the bottom quartile for its cadence | ≥ 10 completers with closed repeat windows | Add the next step after first use (follow-up prompt, link to plan) |
| **Maintain** | No step in the bottom quartile; repeat at or above median | floors met | Leave alone; monitor |
| **Investigate** | Signals conflict (e.g. high repeat, low completion), exposure not instrumented, coverage < 80%, or a recent release changed the flow | — | Look at flows, session evidence, [SELF] codes |
| **Consider retiring (evidence pack, owner decision)** | Availability `live` for ≥ 2 blocks; exposed ≥ 30; started/exposed in the bottom quartile **and** repeated/completed in the bottom quartile; no segment (market, platform, entitlement, intent code) where it ranks in the top half; no other feature depends on it; maintenance/incident cost recorded | as listed | First a reversible step (hide from nav or move) with a pre-registered readout; never removal on reach alone |
| **Unavailable / n/a** | Availability not `live` for the population | — | No verdict |

The digest prints the verdict, the numbers behind it (counts), the two blocks used, and the evidence classes
(`[OBS]`, `[SELF]`).

---

## 4. Dashboards 1–7

### 4.0 Shared building blocks

**Where each dashboard lives.** PostHog charts are HogQL tables generated by `scripts/posthog/setup.mjs` from a new
`V2_DASHBOARDS` plan (names `Stash v2 · 1 Product outcomes` … `Stash v2 · 7 Measurement health`); creating or updating
them is `setup.mjs --apply`, an **owner action**. Supabase and RevenueCat charts are new read-only scorecard files
(`scripts/ops/scorecard/*_v2.sql`) rendered as new sections by `render.ts` in the weekly markdown. A chart that needs
both sources is computed separately in each and printed side by side in the scorecard (aggregates only; no row-level
identity crosses systems).

**HogQL macros** (new pure helpers in `scripts/posthog/lib.cjs`, unit tested like the existing ones):

```text
APP        properties.$lib = 'posthog-react-native'
REAL       person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
SIGNED_IN  person_id IN (SELECT id FROM persons WHERE notEmpty(toString(properties.first_seen_at)))
POP        multiIf(person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true'), 'internal',
                   person_id IN (SELECT id FROM persons WHERE notEmpty(toString(properties.first_seen_at))), 'signed_in',
                   'anonymous_unlabelled')
PROD       coalesce(nullIf(toString(properties.env), ''), 'pre_v2') IN ('production', 'pre_v2')
NOT_RESUME NOT (event = '$screen' AND toString(properties.resumed) = 'true')
LT         addMinutes(toTimeZone(timestamp, 'UTC'), toInt(properties.utc_offset_min))       -- canonical local time (v2)
CLOCK_OK   ((toHour(LT) - toInt(properties.local_hour) + 24) % 24) IN (0, 1, 23)
RC_PROD    toString(properties.source) = 'revenuecat_webhook' AND toString(properties.environment) = 'production'
STATUS(n,d,avail)  multiIf(avail = 0, 'unavailable', d < 20, 'insufficient sample', n = 0, 'zero (measured)', 'ok')
```

**Default filters** for every app chart: `APP AND REAL AND PROD`, `POP` as a split row (headline rows use `signed_in`),
`NOT_RESUME` wherever `$screen` is read. Server billing charts: `RC_PROD`. Web Lab and server events never enter app
charts.

**Freshness.** PostHog tiles query live data on refresh; the last 2 local days are `provisional` (late events, §2.8).
Scorecard files run weekly, Monday 12:00 UTC, for the previous complete local ISO week. RevenueCat figures are as of the
owner's export date (printed). Every chart prints its window and "as of".

**Rendering rules.** Percentages always with `n/d`; status column per row; cells < 5 users print `<5`; immature and
in-progress periods printed and flagged; v1/v2 dual-run columns until cutover.

---

### 4.1 Dashboard 1: Product outcomes

**D1.1 Weekly money-task users: new, retained, reactivated, churned** [DB]
- Q: How many accounts got real value this week, and is it repeat value?
- Def: M0 (§1.4). Headline returning WMTU; L28 money-task users beside it (S5c).
- Query: §1.4 sketch over `V2_TASKS`; S5c = `count(distinct user_id) from strict_v2 where action_local_date >= today_local − 28` per account zone.
- Filters: real accounts; market split; uncertain counted.
- Freshness: weekly scorecard; in-progress week flagged.
- Read: watch returning WMTU and churned together; growth in `new` without `retained` = activation without habit.
- Caveats: before 25 Aug 2026 no `recorded_at`-based weeks; deleted accounts vanish; import-heavy accounts can make a week (one task per batch, not per row).
- Decision: whether the week's focus is activation (new low), habit (retained low) or win-back (reactivated low, churned high).
- Exists: NOW (v2 file to add).

**D1.2 What people accomplish: task mix** [DB] + [PH]
- Q: Which jobs produce value, for how many people, how often?
- Def: per week × task: distinct accounts (user-weighted) and distinct `task_key` (task-weighted); PostHog-only tasks (budget_set, goal_created, pot_created, import_apply, Atlas proposals) in a separate block.
- Query:
  ```sql
  -- [DB] after V2_TASKS
  select week_start, task, count(distinct user_id) as users, count(distinct task_key) as tasks
  from strict_v2 group by 1, 2 order by 1, 2;
  ```
  ```sql
  -- [PH] PostHog-only tasks (v2)
  SELECT toStartOfWeek(LT, 1) AS week, toString(properties.task) AS task, uniq(person_id) AS people, count() AS tasks
  FROM events
  WHERE event = 'money_task_completed' AND APP AND REAL AND PROD AND SIGNED_IN
    AND toString(properties.task) IN ('budget_set', 'goal_created', 'pot_created', 'import_apply', 'plan_save')
    AND timestamp >= now() - INTERVAL 63 DAY
  GROUP BY week, task ORDER BY week, task LIMIT 500
  ```
- Read: user-weighted answers "how many rely on it"; task-weighted "how much work it carries".
- Caveats: `plan` in DB keeps only the latest weekly plan save (earlier weeks invisible); concentration warning printed when one account holds > 25% of a task's rows.
- Decision: which job the first-week experience and Home should lead with.
- Exists: DB NOW; PH block NEW.

**D1.3 Account activation (A2.v2) by sign-up cohort** [DB]
- Q: Do new accounts reach a first money task in their first week?
- Def: S1; columns `signups, eligible_7d, immature_7d, first_value_7d (v2), lenient, repeat_2days_7d, A2.v1 (dual-run)`.
- Query: `funnel_registered.sql` with `analytics.money_action_candidates` replaced by `V2_TASKS` (new file `activation_v2.sql`).
- Read: counts until ≥ 50 eligible; compare cohorts only when both are mature.
- Caveats: `app_version` is the current build (survivorship), printed as a label only.
- Decision: onboarding and first-week changes; the target for any activation improvement brief.
- Exists: NOW.

**D1.4 Value retention: week-N matrix, W4, cadence-adjusted** [DB]
- Q: Do activated accounts keep doing money tasks?
- Def: §1.6.6 week-N (N = 0…4), S5a, S5b.
- Query:
  ```sql
  with accts as (
    select user_id, (auth_created_at at time zone tz_effective)::date as d0,
           date_trunc('week', auth_created_at at time zone tz_effective)::date as cohort_week,
           (now() at time zone tz_effective)::date as today_local
    from analytics.real_accounts where auth_created_at >= now() - interval '12 weeks'
  ),
  act as (
    select distinct a.user_id, (s.action_local_date - a.d0) / 7 as wk
    from accts a join strict_v2 s using (user_id) where s.action_local_date >= a.d0
  )
  select a.cohort_week, n as week_n,
         count(*) filter (where a.today_local >= a.d0 + 7 * (n + 1))                       as eligible,
         count(*) filter (where a.today_local >= a.d0 + 7 * (n + 1)
                          and exists (select 1 from act x where x.user_id = a.user_id and x.wk = n)) as retained,
         count(*) filter (where a.today_local <  a.d0 + 7 * (n + 1))                       as immature
  from accts a cross join generate_series(0, 4) as n
  group by 1, 2 order by 1, 2;
  ```
- Read: a cell is read only when `immature = 0`; W4 threshold (≥ 15%) only at ≥ 50 eligible.
- Caveats: deletion survivorship; monthly-cadence users depress weekly cells → read S5b beside it.
- Decision: whether to invest in habit loops (weekly) or monthly rituals (S5b fine, weekly cells low).
- Exists: NOW.

**D1.5 Useful AI completions** [PH]
- Q: Is AI producing value or just conversation?
- Def: §1.6.3; weekly people requested / answered / useful / repeated per surface.
- Query:
  ```sql
  WITH req AS (
    SELECT person_id AS pid, toString(properties.surface) AS surface, timestamp AS ts,
           toString(properties.outcome) = 'ok' AS ok
    FROM events WHERE event = 'ai_request_outcome' AND APP AND REAL AND PROD AND SIGNED_IN
      AND timestamp >= now() - INTERVAL 28 DAY
  ),
  useful AS (
    SELECT person_id AS pid, timestamp AS ts FROM events
    WHERE APP AND REAL AND timestamp >= now() - INTERVAL 28 DAY
      AND ((event = 'money_task_completed' AND toString(properties.surface) LIKE 'atlas%')
           OR (event = 'ai_reply_rated' AND toString(properties.rating) = 'up'))
  )
  SELECT r.surface, uniq(r.pid) AS requested, uniqIf(r.pid, r.ok) AS answered,
         uniqIf(r.pid, r.ok AND u.ts >= r.ts AND u.ts <= r.ts + INTERVAL 30 MINUTE) AS useful
  FROM req AS r LEFT JOIN useful AS u ON u.pid = r.pid
  GROUP BY r.surface
  ```
  (A LEFT JOIN miss yields epoch timestamps, so the time comparison is false and cannot create false positives.)
- Caveats: Solon useful needs `turns ≥ 2` from `solon_call_ended` (lost if the OS kills the app mid-call).
- Decision: AI placement in onboarding/Home; whether quota limits block value (compare `quota` outcomes).
- Exists: NEW.

### 4.2 Dashboard 2: Expense journeys

**D2.1 Expense flows by entry point: completed, queued, failed, abandoned** [PH]
- Q: Which entry points lead to saved expenses, and where do flows die?
- Def: one row per `flow_id` opened in the window; outcome = first of completed(server), completed(queued), failed (no completion), abandoned (no outcome within 30 minutes).
- Query:
  ```sql
  SELECT entry,
         uniqIf(fid, opened)                                         AS flows_opened,
         uniqIf(fid, completed AND persistence = 'server')            AS completed_server,
         uniqIf(fid, completed AND persistence = 'queued')            AS completed_queued,
         uniqIf(fid, failed AND NOT completed)                        AS failed_unrecovered,
         uniqIf(fid, opened AND NOT completed AND NOT failed)          AS abandoned,
         uniqIf(pid, opened)                                          AS people
  FROM (
    SELECT toString(properties.flow_id) AS fid, any(person_id) AS pid,
           argMinIf(toString(properties.entry), timestamp, event = 'log_sheet_opened') AS entry,
           countIf(event = 'log_sheet_opened' AND coalesce(toString(properties.visible), 'true') = 'true') > 0 AS opened,
           countIf(event = 'money_task_completed') > 0 AS completed,
           argMaxIf(toString(properties.persistence), timestamp, event = 'money_task_completed') AS persistence,
           countIf(event = 'money_task_failed' AND toString(properties.failure_class) != 'validation') > 0 AS failed,
           minIf(timestamp, event = 'log_sheet_opened') AS opened_at
    FROM events
    WHERE event IN ('log_sheet_opened', 'money_task_completed', 'money_task_failed')
      AND notEmpty(toString(properties.flow_id)) AND APP AND REAL AND PROD
      AND timestamp >= now() - INTERVAL 29 DAY
    GROUP BY fid
  )
  WHERE opened_at >= now() - INTERVAL 28 DAY AND opened_at < now() - INTERVAL 1 HOUR
  GROUP BY entry ORDER BY flows_opened DESC LIMIT 50
  ```
- Scope: Quick Expense sheet flows (typed and receipt-prefilled). Voice/Siri, scans and imports have their own flows in D2.2/D2.3.
- Read: completion per opened flow by entry; `abandoned` high with `failed` low = UX, not reliability.
- Caveats: `entry='home'` today also covers the tour/What's-New CTA and the voice-screen fallback is mislabelled `siri_widget` (EXP-05) until the catalogue fixes entries; `unknown` entry after 15 s expiry.
- Decision: which entry points to promote on Home, which to fix.
- Exists: NEW (today: `log_sheet_opened` home 30 opens / 7 people → 18 `transaction_logged` / 4 people in 30 d, `live.md` §D, unjoined).

**D2.2 How expenses are captured: method mix** [DB NOW] + [PH NEW]
- Q: Typed, voice/Siri, screenshot scan, statement import, Atlas: which methods carry the habit?
- Def: expense-family tasks and accounts per method per week.
- Query:
  ```sql
  -- [DB] provenance from source + external_id prefix (typed, Atlas and offline cannot be told apart in the DB)
  select week_start,
         case when txn_source = 'statement_scan'   then 'screenshot_scan'
              when txn_source = 'statement_import' then 'statement_import'
              when external_id like 'siri:%'       then 'voice_or_siri'
              when external_id like 'local:%'      then 'typed_atlas_or_offline'
              else 'other_manual' end              as method_db,
         count(distinct user_id) as users, count(distinct task_key) as tasks
  from strict_v2 where task in ('expense', 'expense_import') group by 1, 2 order by 1, 2;
  ```
  PostHog v2 splits `typed_atlas_or_offline` with `method` and `persistence`.
- Read: method share by users (adoption) and by tasks (load); method by habit segment (D3.5) shows which method repeat loggers use.
- Caveats: voice is iOS-only and new-binary-only (`unavailable` elsewhere); `receipt_prefill` is a typed save with a prefill flag.
- Decision: which capture method to make the default path (the scan-bank-app fast path stays).
- Exists: DB NOW; PH NEW.

**D2.3 Scan and import stages** [PH]
- Q: Where do screenshot scans and statement imports fail?
- Def: flows started → extracted with rows → saved (task completed) ; `empty`, `error` by class, `gate` (free-scan 402) separate; for statement import also `apply` completed.
- Query: same flow fold as D2.1 over the catalogue's capture stage events (`capture_started`, `capture_result{outcome, rows_band, failure_class}`) and `money_task_completed{method in ('screenshot_scan','statement_import')}`; existing `statement_scan_started/completed/failed` are shown for the legacy series.
- Caveats: Path A has no stage events today (EC-01); `statement_scan_failed` mixes the 402 wall with real failures (EC-06).
- Decision: extraction quality vs UX work on review; whether the free-scan gate placement costs first value.
- Exists: NEW (legacy statement events NOW).

**D2.4 Offline saves: do they survive?** [PH]
- Q: How many offline expenses sync, get parked, or are destroyed?
- Def: S3b; plus `offline_queue_discarded` events by `count_band` and `reason` (measurement only; behaviour unchanged).
- Query:
  ```sql
  SELECT toString(properties.outcome) AS outcome, toString(properties.queue_age_band) AS age,
         count() AS saves, uniq(person_id) AS people
  FROM events WHERE event = 'money_task_synced' AND APP AND REAL AND PROD AND timestamp >= now() - INTERVAL 56 DAY
  GROUP BY outcome, age ORDER BY outcome, age
  ```
  Denominator: `money_task_completed{persistence:'queued'}` flows opened ≥ 7 days ago; flows with neither outcome after 7 days = `still queued / unknown`.
- Read: any `discarded_signout` is a data-loss incident count for backlog B1.
- Decision: prioritise the sign-out queue fix and foreground flush.
- Exists: NEW.

**D2.5 Time to log** [PH]
- Q: How long does a save take, by method?
- Def: seconds from flow open to `money_task_completed`, per method: n, median, p75, bands `<10s`, `10–30s`, `30–60s`, `60s+`; flows over 30 min excluded as abandoned-then-resumed.
- Query:
  ```sql
  SELECT method, count() AS flows, quantile(0.5)(secs) AS p50_s, quantile(0.75)(secs) AS p75_s
  FROM (
    SELECT toString(properties.flow_id) AS fid,
           argMaxIf(toString(properties.method), timestamp, event = 'money_task_completed') AS method,
           dateDiff('second', minIf(timestamp, event = 'log_sheet_opened'),
                              minIf(timestamp, event = 'money_task_completed')) AS secs
    FROM events
    WHERE event IN ('log_sheet_opened', 'money_task_completed') AND APP AND REAL AND PROD
      AND notEmpty(toString(properties.flow_id)) AND timestamp >= now() - INTERVAL 28 DAY
    GROUP BY fid
    HAVING countIf(event = 'log_sheet_opened') > 0 AND countIf(event = 'money_task_completed') > 0
  ) WHERE secs >= 0 AND secs < 1800
  GROUP BY method ORDER BY flows DESC
  ```
- Decision: speed targets for the fast path; whether prefill/recent chips save time.
- Exists: NEW.

**D2.6 Corrections after saving** [PH]
- Q: How often are saved expenses edited, deleted or undone, and how soon?
- Def: corrections (P18) within 24 h ÷ expense tasks, by method of the original; status `unavailable` until P18 ships (edits and deletes are invisible today in both systems, EXP-01).
- Decision: scan extraction quality; undo placement.
- Exists: NEW.

**D2.7 First-week path** [DB]
- Q: What do new accounts do first, in what order?
- Def: §2.7; plus share of new accounts whose first task is an expense, and share with a second expense on another local day within days 0–6.
- Query:
  ```sql
  with a as (select user_id, (auth_created_at at time zone tz_effective)::date as d0,
                    (now() at time zone tz_effective)::date as today_local
             from analytics.real_accounts where auth_created_at >= now() - interval '12 weeks'),
  firsts as (select s.user_id, s.task, min(s.action_at) as first_at
             from strict_v2 s join a using (user_id)
             where s.action_local_date between a.d0 and a.d0 + 6 group by 1, 2),
  seq as (select user_id, string_agg(task, ' → ' order by first_at) filter (where rn <= 3) as path
          from (select f.*, row_number() over (partition by user_id order by first_at) as rn from firsts f) x
          group by user_id)
  select coalesce(path, '(no task in days 0-6)') as path, count(*) as accounts
  from a left join seq using (user_id) where a.today_local >= a.d0 + 7
  group by 1 order by 2 desc;
  ```
  Paths with < 5 accounts collapse into `other`.
- Decision: which job the first-week experience should lead with.
- Exists: NOW.

### 4.3 Dashboard 3: Timing and habits

**D3.1 When tasks happen: user-weighted, user-normalised and task-weighted heatmap** [PH v2] / [DB NOW]
- Q: At what local time and weekday do people do money tasks?
- Def: §2.3, resolution ladder L1/L2/L3 chosen by users in window; clock-suspect excluded and counted.
- Query (PostHog v2, level L1):
  ```sql
  WITH t AS (
    SELECT person_id AS pid, LT AS lt
    FROM events
    WHERE event = 'money_task_completed' AND properties.utc_offset_min IS NOT NULL AND CLOCK_OK
      AND APP AND REAL AND PROD AND SIGNED_IN
      AND timestamp >= now() - INTERVAL 31 DAY
  ),
  w AS (SELECT * FROM t WHERE toDate(lt) >= today() - 29 AND toDate(lt) <= today() - 2),   -- 28 complete local days
  cell AS (
    SELECT pid,
           if(toDayOfWeek(lt) >= 6, 'weekend', 'weekday') AS daytype,
           multiIf(toHour(lt) < 6, '00-05', toHour(lt) < 12, '06-11', toHour(lt) < 18, '12-17', '18-23') AS daypart,
           count() AS n
    FROM w GROUP BY pid, daytype, daypart
  ),
  per AS (SELECT pid, sum(n) AS n_user FROM cell GROUP BY pid)
  SELECT c.daytype, c.daypart,
         uniq(c.pid)                         AS users_in_cell,           -- user-weighted (reach)
         sum(c.n)                            AS tasks_in_cell,           -- task-weighted
         round(sum(c.n / p.n_user), 2)       AS user_normalised_weight,  -- each user's weights sum to 1
         (SELECT uniq(pid) FROM per)         AS users_total,
         (SELECT sum(n_user) FROM per)       AS tasks_total
  FROM cell AS c INNER JOIN per AS p ON p.pid = c.pid
  GROUP BY c.daytype, c.daypart ORDER BY c.daytype, c.daypart
  ```
  DB variant (NOW, insert time): same buckets from `(s.action_at at time zone r.tz_effective)` over `V2_TASKS` joined to `analytics.real_accounts r`, distinct `task_key` for tasks.
  Pre-v2 PostHog fallback: replace `LT` by the generated `$timezone` `multiIf` (§2.8), `time_basis='launch_zone'`.
- Read: user-normalised is the default reading; task-weighted for load; reach for "how many people".
- Caveats: DB time = insert time (offline rows at sync time); `today()` here is UTC, so the local-date window is trimmed by one day each side to stay complete in every zone.
- Decision: default reminder hour; when to schedule the weekly plan prompt; support hours.
- Exists: DB NOW; PostHog pre-v2 fallback NOW; v2 NEW.

**D3.2 Weekday versus weekend** [DB NOW / PH v2]
- Q: Is logging a weekday routine or a weekend catch-up?
- Def: §2.4; user-normalised weekend share vs 28.6% expectation, per-day task rates, with counts.
- Decision: whether to test a weekend (Sunday) planning prompt.

**D3.3 Logging delay** [PH v2] / [DB approx NOW]
- Q: Do people log as they spend, or catch up later?
- Def: §2.5 bands by method; batch rows summed from per-band counts.
- Query:
  ```sql
  SELECT toString(properties.method) AS method,
         countIf(toString(properties.logging_delay_band) = 'same_day')     + sum(ifNull(toInt(properties.rows_same_day), 0)) AS same_day,
         countIf(toString(properties.logging_delay_band) = 'next_day')     + sum(ifNull(toInt(properties.rows_1d), 0))       AS next_day,
         countIf(toString(properties.logging_delay_band) = '2_6_days')     + sum(ifNull(toInt(properties.rows_2_6d), 0))     AS d2_6,
         countIf(toString(properties.logging_delay_band) = '7_30_days')    + sum(ifNull(toInt(properties.rows_7_30d), 0))    AS d7_30,
         countIf(toString(properties.logging_delay_band) = 'over_30_days') + sum(ifNull(toInt(properties.rows_31d_plus), 0)) AS d31_plus,
         countIf(toString(properties.logging_delay_band) = 'future_dated')                                                  AS future_dated,
         uniq(person_id) AS people
  FROM events
  WHERE event = 'money_task_completed' AND toString(properties.task) = 'expense'
    AND APP AND REAL AND PROD AND timestamp >= now() - INTERVAL 28 DAY
  GROUP BY method
  ```
- Caveats: unit is expense rows (a batch contributes its rows), printed as such; people beside it.
- Decision: whether to push "log now" reminders (same-day) or embrace weekly catch-up via scans.

**D3.4 Repeat intervals and habit segments** [DB]
- Q: How often do people come back to do a task?
- Def: §2.6.
- Query:
  ```sql
  with days as (select distinct user_id, action_local_date as d from strict_v2
                where action_local_date >= current_date - 84),
  g as (select user_id, d - lag(d) over (partition by user_id order by d) as gap from days)
  select case when gap = 1 then '1d' when gap <= 3 then '2-3d' when gap <= 7 then '4-7d'
              when gap <= 14 then '8-14d' when gap <= 35 then '15-35d' else '36d+' end as gap_band,
         count(*) as gaps, count(distinct user_id) as users
  from g where gap is not null group by 1 order by 1;
  -- habit segment: per user percentile_cont(0.5) of gap, users with >= 3 value days
  ```
- Decision: which habit segment to design reminders and the weekly ritual for.
- Exists: NOW.

**D3.5 Time from first open / sign-up to first task** [DB NOW] / [PH NEW]
- Q: How quickly do people reach a first useful outcome?
- Def: S2 bands; account level from `V2_TASKS` min per account vs `auth_created_at`; install level from first `Application Installed` to first `money_task_completed`.
- Decision: onboarding length; whether to ask for the first expense inside onboarding or on Home.

**D3.6 Depth: value days per active week** [DB]
- Q: Among weekly users, how many days do they act?
- Def: per WMTU account-week, distinct `action_local_date`: `1`, `2–3`, `4+`.
- Decision: whether the habit is deepening (shift to 2–3/4+) after reminder or Home changes.
- Exists: NOW.

### 4.4 Dashboard 4: Feature value

**D4.1 Feature ladder table** [PH] (+ [DB] completions where the DB is the truth)
- Q: For each feature, where is the loss: reach, pull, intent, success or repeat?
- Def: §3.1 per feature over 28 days (56 for monthly cadence), generated from registry `kinds`, `featureMeta.availability` and `cadence`.
- Query (generated; one per-person fold, no person LEFT JOIN, so no zero-UUID artefacts):
  ```sql
  WITH ev AS (
    SELECT person_id AS pid, timestamp AS ts, FEATURE AS feature, KIND AS kind,
           toString(properties.platform) AS platform, toString(properties.entitlement_state) AS ent
    FROM events
    WHERE APP AND REAL AND PROD AND SIGNED_IN AND NOT_RESUME AND timestamp >= now() - INTERVAL 112 DAY
  ),
  active AS (SELECT pid, argMax(platform, ts) AS platform, argMax(ent, ts) AS ent
             FROM ev WHERE ts >= now() - INTERVAL 28 DAY GROUP BY pid),
  per AS (
    SELECT feature, pid,
           countIf(kind = 'exposure' AND ts >= now() - INTERVAL 28 DAY) > 0 AS exposed,
           countIf(kind = 'open'     AND ts >= now() - INTERVAL 28 DAY) > 0 AS opened,
           countIf(kind = 'start'    AND ts >= now() - INTERVAL 28 DAY) > 0 AS started,
           countIf(kind = 'complete' AND ts >= now() - INTERVAL 28 DAY) > 0 AS completed,
           uniqIf(toStartOfWeek(ts, 1), kind = 'complete' AND ts >= now() - INTERVAL 28 DAY) AS complete_weeks_4,
           uniqIf(toStartOfMonth(ts), kind = 'complete' AND ts >= now() - INTERVAL 92 DAY)  AS complete_months_3
    FROM ev GROUP BY feature, pid
  )
  SELECT f.feature,
         ELIGIBLE_COUNT(f.feature)                         AS eligible,   -- countIf(<availability predicate>) over active
         uniqIf(p.pid, p.exposed) AS exposed, uniqIf(p.pid, p.opened) AS opened,
         uniqIf(p.pid, p.started) AS started, uniqIf(p.pid, p.completed) AS completed,
         uniqIf(p.pid, p.completed AND REPEAT_RULE(f.feature)) AS repeated
  FROM (SELECT arrayJoin(FEATURE_LIST) AS feature) AS f
  LEFT JOIN per AS p ON p.feature = f.feature
  GROUP BY f.feature
  ```
  `FEATURE`, `KIND`, `ELIGIBLE_COUNT`, `REPEAT_RULE` and `FEATURE_LIST` are generated by `lib.cjs` from the registry (as
  `featureExpr` is today). `REPEAT_RULE` is `p.complete_weeks_4 >= 2` for weekly/daily/adhoc cadence and
  `p.complete_months_3 >= 2` for monthly cadence (the monthly row then reads `completed` over 92 days too).
  `uniqIf` over a missed LEFT JOIN row cannot count a phantom person because the flags are false.
- Filters: availability `off` features print `unavailable`; features below floors print `insufficient sample`.
- Read: each step with counts and status; the verdict column comes from D4.6.
- Caveats: exposure that is not focus-guarded is reported separately; Home card impressions on a retained tab can fire while hidden (EXPO-1).
- Decision: the feature decision matrix (§3.5).
- Exists: NEW for kinds/eligibility; a v1 approximation (screens + events) is possible NOW but labelled exposure-contaminated.

**D4.2 Repeat value for whom** [DB] + [PH]
- Q: Which segments get repeat value from which features?
- Def: adopted (§1.6.5) rate per feature × segment: market (`uk/ng/other/unknown`), platform, `entitlement_state`, acquisition source (mostly `unknown` on iOS by design), sign-up month, habit segment, `[SELF]` intent code (only for people who answered; response rate printed).
- Rules: cells < 5 users `<5`; rates need ≥ 20 completers; self-reported segments shown in a separate block.
- Decision: which segment a feature should be designed for; market-specific copy.
- Exists: DB features NOW (market/platform labels exist); PH NEW.

**D4.3 Value linkage** [DB] (+ [PH] for DB-invisible features)
- Q: Do people who complete feature F keep doing money tasks more than similar people who do not?
- Def: §3.4, stratified, block B → B+1.
- Read: `[OBS] correlation`, ranks investigation candidates only.
- Exists: NOW for DB-visible tasks.

**D4.4 Notifications that lead to tasks** [PH] + [DB]
- Q: Which notifications bring people to do a money task?
- Def: per `kind`/`touch_key`: opens (persons), opens followed by a qualifying task within 60 minutes (attributed) and 24 h (assisted); sends from `lifecycle_messages` / `push_tickets` (only from 11 Oct 2026) as the per-send denominator where available; Android `unavailable`.
- Query (PostHog, per open, not per person):
  ```sql
  WITH o AS (
    SELECT person_id AS pid, timestamp AS ts,
           coalesce(nullIf(toString(properties.touch_key), ''), nullIf(toString(properties.kind), ''), 'unknown') AS touch
    FROM events WHERE event = 'notification_opened' AND APP AND REAL AND PROD AND timestamp >= now() - INTERVAL 29 DAY
  ),
  t AS (SELECT person_id AS pid, groupArray(toUnixTimestamp(timestamp)) AS tss
        FROM events WHERE event = 'money_task_completed' AND APP AND REAL AND timestamp >= now() - INTERVAL 30 DAY
        GROUP BY pid)
  SELECT o.touch, count() AS opens, uniq(o.pid) AS people,
         countIf(arrayExists(x -> x > toUnixTimestamp(o.ts) AND x <= toUnixTimestamp(o.ts) + 3600,  t.tss)) AS opens_task_60m,
         countIf(arrayExists(x -> x > toUnixTimestamp(o.ts) AND x <= toUnixTimestamp(o.ts) + 86400, t.tss)) AS opens_task_24h
  FROM o LEFT JOIN t ON t.pid = o.pid
  WHERE o.ts < now() - INTERVAL 1 DAY
  GROUP BY o.touch ORDER BY opens DESC LIMIT 40
  ```
  Pre-v2: replace `money_task_completed` by the legacy completion set, labelled.
- Caveats: `kind=unknown` on 4/10 and `destination='typed'` on 7/10 opens in 90 d (`live.md` §G); many push types route nowhere (GM-13).
- Decision: which reminders to keep, re-time or route to the right screen.
- Exists: opens NOW; task attribution NEW.

**D4.5 AI ladder and cost** [PH] + [DB]
- Q: Are Atlas and Solon requests answered, useful and repeated, at what latency and model cost?
- Def: D1.5 per surface plus `latency_band` distribution; DB cross-check `ai_calls` (per model attempt: ok rate, `latency_ms`, tokens) per action and week, counting attempts and distinct users.
- Caveats: `ai_calls.latency_ms` is model time, not user wait; CSV and cache paths write no rows (EC-12); no request id joins the two systems.
- Decision: AI reliability fixes; cost guardrails vs value.

**D4.6 Decision matrix output** [digest]
- Q: What does the evidence say to do with each feature this block?
- Def: §3.5, printed by `digest.mjs` v2 with counts, blocks and evidence classes.
- Exists: NEW (replaces the Fix/Remove/Improve rules, §5).

### 4.5 Dashboard 5: Friction and reliability

**D5.1 Failures by task and class** [PH]
- Q: What fails, how, for how many people?
- Def: `money_task_failed` per `task` × `failure_class`: events, distinct people, ÷ attempts (completed + failed non-validation) per task; validation blocks separate.
- Query:
  ```sql
  SELECT toString(properties.task) AS task, toString(properties.failure_class) AS class,
         count() AS failures, uniq(person_id) AS people
  FROM events WHERE event = 'money_task_failed' AND APP AND REAL AND PROD AND timestamp >= now() - INTERVAL 28 DAY
  GROUP BY task, class ORDER BY people DESC LIMIT 100
  ```
- Decision: reliability backlog order.
- Exists: NEW.

**D5.2 Recovery** [PH]
- Q: When something fails, do people get it done anyway?
- Def: failures followed by `money_task_completed` of the same `task` by the same person within 10 minutes (recovered) or 24 h (late recovery), else unrecovered.
- Query: per-person fold with `arrayExists` over completion timestamps, as D4.4.
- Decision: whether a failure is an annoyance (recovered) or a loss (unrecovered).

**D5.3 Abandonment** [PH]
- Q: Where do people start and give up without an error?
- Def: flows opened with no outcome in 30 minutes, per flow type and entry (D2.1 `abandoned`); onboarding per-step reach (corrected D-query, §5 C10).
- Decision: simplify verdicts.

**D5.4 Rage taps and exit screens** [PH] (existing tiles, corrected)
- Q: Where do taps not respond, and where do sessions end unexpectedly?
- Def: existing `rageTapsSql` and `exitScreensSql` with `APP` and the lifecycle-inclusive session definition fixed (§5 C15). Only 6.9% of taps carry a `ph-label` (`live.md` §B): unlabelled hotspots print `an unlabelled control`.
- Decision: UI fixes (dead buttons, slow responses).
- Exists: NOW.

**D5.5 AI failures and latency** [PH] + [DB]
- Q: How often does AI fail or keep people waiting?
- Def: `ai_request_outcome` outcome mix and latency bands per surface; `ai_calls` error classes per action.
- Exists: PH NEW; DB NOW.

**D5.6 What people say got in the way, and what they were trying to do** [PH, SELF]
- Q: [SELF] reasons behind friction and intent.
- Def: per `prompt_id`: prompts shown (people), answered, dismissed; code distribution among answers. Response rate always printed; never merged with observed counts; read only with ≥ 20 answers per prompt.
- Existing [SELF] sources NOW: `onboarding_swipe_answered` (cards, answers), `pmf_survey_answered` (Sean Ellis bucket), `account_deletion_survey` (reason codes only; free text must not be read from PostHog).
- Decision: evidence for improvement briefs.
- Exists: optional control NEW (disabled by default).

**D5.7 Fix next: users blocked per week** [PH]
- Q: Which friction point costs the most people?
- Def: for each (flow type, step or failure class): distinct people in the week who failed or abandoned there and did not complete the same task within 24 h; split `first-week accounts` vs `established`; ranked by blocked people (counts, not rates), first-week weighted ×2 in the ranking only.
- Read: the top three go to the weekly review; each needs a brief before work starts.
- Exists: NEW.

**D5.8 Failures the app already reports** [PH] (existing scorecard 6c, corrected)
- Def: `push_token_register_failed`, `statement_scan_failed` minus free-scan gate rows, `referral_redeem_failed`, `$exception` (if enabled), plus owner-supplied crash-free and failed money writes. A flat line is not "no failures" (already stated by `render.ts`).
- Exists: NOW.

**D5.9 Where churned users were last seen** [DB] + [PH]
- Q: What were people doing just before they stopped?
- Def: accounts churned in W (M0): last task type [DB]; signed-in persons with v2 tasks in W−1 and none in W: last non-resumed screen and last flow outcome [PH], top 10 with counts.
- Read: `[OBS]` context, not cause.
- Exists: DB NOW; PH NEW.

### 4.6 Dashboard 6: Acquisition and monetisation

**D6.1 First opens and attribution coverage** [PH] + owner export
- Q: How many new installs arrive, from where, and how much of that can we attribute?
- Def: per local week of first open: persons whose earliest `Application Installed` (365 d) falls in the week, by `market_device`, `POP` label; `reinstall/new device` separately; share with a known `acquisition_source` (`attribution_recorded` / person property); store downloads from `store_downloads.json` (owner) printed as a ratio "first opens per download", never a conversion.
- Query:
  ```sql
  SELECT toStartOfWeek(first_open, 1) AS week, market, pop, count() AS first_opens,
         countIf(src NOT IN ('', 'unknown')) AS with_known_source
  FROM (
    SELECT person_id, min(timestamp) AS first_open,
           argMin(toString(properties.market_device), timestamp) AS market,
           any(POP) AS pop,
           any(toString(person.properties.acquisition_source)) AS src
    FROM events WHERE event = 'Application Installed' AND APP AND timestamp >= now() - INTERVAL 365 DAY
    GROUP BY person_id
  ) WHERE first_open >= now() - INTERVAL 84 DAY
  GROUP BY week, market, pop ORDER BY week, market, pop
  ```
- Caveats: iOS store campaigns are invisible to the app by design; anonymous reinstalls cannot be deduplicated; `Application Installed` is personless at first and merges later [I].
- Decision: channel spend; whether attribution work is worth more effort.
- Exists: NOW.

**D6.2 Pre-sign-up funnel (corrected order)** [PH]
- Q: Of new installs, how many start onboarding, see the account step, sign in and save a plan?
- Def: cohort = first-open week; steps within 7 days: `onboarding_started` → `signup_prompt_viewed` → **identified** (person gets `first_seen_at`, i.e. a sign-in or sign-up completed) → `onboarding_completed` (plan save returned). Each step counted per person independently (as `funnel_prelogin.hogql`), printed in the live flow order.
- Caveats: `sign_up` undercounts onboarding e-mail sign-ups (ID-01); "identified" is used instead and labelled "signed in (new or returning)".
- Decision: onboarding changes; where the account wall sits.
- Exists: NOW.

**D6.3 Paywall journey** [PH]
- Q: Who sees the paywall, from which trigger, and what happens next?
- Def: per trigger: people with `paywall_opened` (v2; legacy `paywall_viewed` as a second series) → people with a purchase attempt → client `purchase_outcome` (`success`/`cancelled`/`failed`/`pending`), person-joined within 30 minutes of the open.
- Caveats: legacy `paywall_viewed` drops fast dismissals and has `trigger` on 37% of views; 0 `paywall.purchase` taps in 90 d (`live.md` §F).
- Decision: paywall placement and copy; purchase-flow fixes.
- Exists: NEW (legacy NOW).

**D6.4 Billing truth** [PH server] + [RC]
- Q: How many trials, paid starts, renewals, cancellations, billing issues, expirations?
- Def: weekly distinct persons per server event with `RC_PROD`; trials = `trial_started`; paid starts = `subscription_started` with `period_type in ('NORMAL','INTRO')`; RC export for paying subscriptions, MRR, proceeds.
- Query:
  ```sql
  SELECT toStartOfWeek(toTimeZone(timestamp, 'UTC'), 1) AS week_utc, event,
         toString(properties.period_type) AS period_type, toString(properties.store) AS store,
         uniq(person_id) AS people, count() AS events
  FROM events
  WHERE RC_PROD AND timestamp >= toDateTime('2026-10-10 00:00:00', 'UTC')
    AND event IN ('subscription_started', 'trial_started', 'subscription_renewed', 'trial_converted',
                  'subscription_cancelled', 'subscription_refunded', 'subscription_expired',
                  'subscription_billing_issue', 'subscription_product_changed')
  GROUP BY week_utc, event, period_type, store ORDER BY week_utc, event
  ```
- Caveats: billing weeks are UTC (store time); events before 10 Oct 2026 lack `source`/`environment` and are `unavailable` for this chart; creator gifts still emit `subscription_started` (GM-09); anonymous RevenueCat ids are skipped (SN-04). RC is the revenue truth.
- Decision: monetisation health; paywall experiment read (RC experiment, decide 31 Oct per owner plan).
- Exists: NOW from 10 Oct 2026.

**D6.5 Gate → paywall → trial / paid (person-joined)** [PH]
- Q: Which Pro gates lead people to the paywall and to paying?
- Def: corrected `sellFunnelSql` (§5 C7): per gated feature, people who hit the gate; of them, people who opened the paywall with that trigger within 1 day; of them, people with a production trial / paid start within 7 days.
- Rules: `paid_rate` printed only with ≥ 20 gate people.
- Decision: which gates to keep, soften or move.
- Exists: NOW (paid side from 10 Oct).

**D6.6 Value before paying** [PH] + [DB aggregate]
- Q: Do people pay after getting value, and how much?
- Def: S7c; distribution of money tasks in the 14 days before a production paid or trial start: `0`, `1–2`, `3–9`, `10+`.
- Decision: paywall timing (before or after first value).
- Exists: NEW for PostHog tasks.

**D6.7 Pro access mix** [PH]
- Q: Among weekly active people, who is free, trialling, paying or on promo?
- Def: weekly active signed-in persons by last `entitlement_state`.
- Decision: eligibility denominators; promo-end planning.
- Exists: NEW.

### 4.7 Dashboard 7: Measurement health (read first every week)

**D7.1 Schema coverage and release reach** [PH]
- Q: What share of people run a bundle that emits v2 data, by OTA bundle?
- Def: S8a weekly; persons by `ota_update_id` and native build; cutover gate status (§1.8).
- Query:
  ```sql
  SELECT toStartOfWeek(toTimeZone(timestamp, 'UTC'), 1) AS week_utc,
         uniq(person_id) AS people,
         uniqIf(person_id, ifNull(toInt(properties.schema_v), 0) >= 2) AS people_v2,
         round(100.0 * people_v2 / nullif(people, 0), 1) AS pct_v2
  FROM events WHERE APP AND REAL AND SIGNED_IN AND NOT_RESUME
    AND (event = '$screen' OR NOT startsWith(event, '$')) AND NOT startsWith(event, 'Application ')
    AND timestamp >= now() - INTERVAL 56 DAY
  GROUP BY week_utc ORDER BY week_utc
  ```
- Decision: cutover date; whether an OTA must be published per runtime to lift coverage (owner).
- Exists: NEW (NOW: 0%).

**D7.2 Reconciliation: PostHog vs database** [PH] + [DB]
- Q: Does PostHog see the expense tasks the database stores?
- Def: S8b per week: PostHog signed-in persons with expense-family `money_task_completed{persistence:'server'}` vs DB accounts with expense-family strict-v2 tasks; same for tasks (DB `task_key` vs PostHog events). Healthy 0.9–1.1. Today's legacy comparison (30 d): PostHog 22 events / 6 persons with a surface vs DB 43 rows / 8 accounts (`live.md` §D).
- Decision: whether journey charts are trustworthy this week; investigate drops (identity split, old bundles, broken emitters).
- Exists: legacy NOW; v2 NEW.

**D7.3 Who is in the data** [PH]
- Q: How much of the activity is real signed-in users vs anonymous, internal, dev or web?
- Def: weekly persons and events by `POP` × `env` × `$lib` class (app/web/server); `anonymous_unlabelled` share; US anonymous persons on pre-launch builds printed as a label (`live.md` §C).
- Read: internal traffic was ~50% of app events in 30 d; any unfiltered chart is half owner/QA traffic.
- Decision: mark-internal backfill; App Review account flagging (owner).
- Exists: NOW (env NEW).

**D7.4 Late events** [PH]
- Q: How complete is the last week when we read it?
- Def: share of events with `created_at − timestamp` > 1 h and > 1 d, by kind (custom, `$screen`, lifecycle), last 30 d (method of `live.md` §E).
- Decision: provisional window length; read time.
- Exists: NOW.

**D7.5 Property coverage and unknowns** [PH]
- Q: Are the fields our charts split by actually filled?
- Def: share of v2 value events with `surface`, `entry`, `method`, `utc_offset_min`, `logging_delay_band`/batch counts, `platform`, `entitlement_state` set and not `unknown`; per bundle.
- Decision: instrumentation fixes before trusting a split.
- Exists: NEW.

**D7.6 Clock and time-zone quality** [PH]
- Def: share of v2 events `clock_suspect`; share `time unknown`; persons with > 1 `utc_offset_min` (travellers); share of pre-v2 events timed by `launch_zone`.
- Exists: NEW (launch-zone share NOW).

**D7.7 Registry drift** [PH] + jest
- Def: app events (`APP`) not in the registry; registry events without a `kind`; registered events with zero emitters in 90 d split into `dead builder` (no call site, from the test) vs `no observed use`; server and web events listed in their own table (they are not registry gaps).
- Exists: NOW (kinds NEW).

**D7.8 Volume budget** [PH]
- Def: events per app person per day by class (`$autocapture`, `$screen`, lifecycle, custom, v2 canonical), and v2 events per completed flow (budget ≤ 3 per expense journey, §6.6).
- Decision: autocapture restriction at scale (owner).
- Exists: NOW.

**D7.9 Privacy guard** [PH]
- Def: weekly list of property keys on app events not in the allowlist (generated from the catalogue), numeric properties with non-integer values outside `*_band`/counts (catches `goal_reserve_notice` style leaks, LIVE-07), string properties > 40 characters, and any key matching `merchant|amount|balance|email|code|description|text`. Any row is an incident for the catalogue owner.
- Exists: NOW (allowlist NEW).

---

## 5. Corrections to existing dashboards and scripts

Each item: what misleads, evidence, exact change. All are repository edits for the implementation phase (scripts,
docs, tests); none touches app behaviour. Applying the changed dashboards to PostHog is `setup.mjs --apply` (owner).
Old insights are never deleted: their descriptions are prefixed `LEGACY since <date>: <reason>. See "v2 · …".` and
new insights carry a `v2 · ` name prefix, so the name-matching upsert cannot overwrite a legacy tile.

### 5.1 `scripts/posthog/setup.mjs` and `lib.cjs`

**C1. Any unknown flag writes to PostHog** (`setup.mjs:40-46`, `:884-889`; D15). Move parsing into a pure, tested helper
and remove the default write:

```js
// scripts/posthog/lib.cjs
const SETUP_MODES = ['--dry-run', '--report', '--verify', '--apply'];
function parseSetupArgs(argv) {
  const only = argv.filter((a) => a.startsWith('--only='));
  const flags = argv.filter((a) => !a.startsWith('--only='));
  if (flags.includes('--help') || flags.includes('-h')) return { mode: 'help' };
  const unknown = flags.filter((a) => !SETUP_MODES.includes(a) && a !== '--project-filters');
  if (unknown.length) return { error: `unknown argument(s): ${unknown.join(' ')}` };
  const modes = flags.filter((a) => SETUP_MODES.includes(a));
  if (modes.length !== 1) return { error: 'choose exactly one of --dry-run | --report | --verify | --apply' };
  const mode = modes[0].slice(2);
  if (only.length && mode !== 'verify') return { error: '--only=<name> works with --verify only' };
  if (flags.includes('--project-filters') && mode !== 'apply') return { error: '--project-filters needs --apply' };
  return { mode, only: only.length ? only[0].slice('--only='.length).toLowerCase() : null,
           projectFilters: flags.includes('--project-filters') };
}
```

`setup.mjs`: `const ARGS = H.parseSetupArgs(process.argv.slice(2)); if (ARGS.error) { console.error(ARGS.error);
printUsage(); process.exit(2); }` and dispatch on `ARGS.mode`; `verify()` reads `ARGS.only`. README `:16-19` becomes
`--apply`; `docs/analytics-feature-monitoring.md:60-62` corrected (`--verify` never applies). Tests
(`__tests__/posthogSetupLib.test.ts`): `[]`, `['--verfiy']`, `['--help']`, `['--only=x']`, `['--dry-run','--apply']`
all return no write mode.

**C2. Project-wide default flipped on every apply** (`setup.mjs:764-778`; D16). Only PATCH `test_account_filters` and
`test_account_filters_default_checked` when `ARGS.projectFilters`; otherwise GET and print whether the `is_internal`
filter is present.

**C3. Insight upsert overwrites any same-named insight in the project** (`setup.mjs:800-823`; D16). Match only insights
that are on a managed dashboard or whose description ends with the marker ` [managed: scripts/posthog]` (the length
guard at `:617-627` includes the marker):
`const found = existingInsights.find((x) => x.name === insight.name && ((x.dashboards || []).some((id) => managedIds.has(id)) || (x.description || '').endsWith(MARKER)));`
An unmanaged same-named insight triggers a warning and a new insight.

**C4. "Active users" and "feature use" include lifecycle, server, web and exposure events** (`lib.cjs:133-135`,
`:313-361`; D04, D13, LIVE-05). Add, keep the old function as `legacyBaseEventFilterSql` for legacy tiles:

```js
function activityEventFilterSql() {
  return "(properties.$lib = 'posthog-react-native' AND ((event = '$screen' AND coalesce(toString(properties.resumed), '') != 'true')"
       + " OR (NOT startsWith(event, '$') AND NOT startsWith(event, 'Application '))))";
}
function kindExpr(registry) {          // from the new registry `kinds` map (P17)
  const names = Object.keys(registry.kinds || {});
  return `transform(event, ${sqlArray(names)}, ${sqlArray(names.map((n) => registry.kinds[n]))}, 'unknown')`;
}
```

`featureReachSql` v2 returns `exposed_users` (kind `exposure`), `opened_users` (non-resumed `$screen` or kind `open`),
`used_users` (kinds `start`/`complete`) and `signed_in_active` / `anonymous_active` denominators; the 30-day
`active_users` CTE uses `activityEventFilterSql()` and `SIGNED_IN`. Tiles: `v2 · Feature reach: exposed, opened, used
(30d)`, `v2 · Feature area reach (30d)`; `Low-reach features` becomes `v2 · Low use among eligible (30d)` and prints
`unavailable` for features whose availability is not `live`. The Trends tile `Feature reach by week`
(`setup.mjs:354-366`, `event: null`) is replaced by a HogQL weekly version over `activityEventFilterSql()` and kinds.

**C5. Population: unlabelled persons silently counted as real** (`lib.cjs:175-177`; D11). Add `populationExpr()` (the
`POP` macro, §4.0). Reach, stickiness, retention and launch tiles default to `signed_in` and print an
`anonymous_unlabelled` row; `notInternalSql()` stays as the hard internal filter.

**C6. Feature → gate → paywall → paid table divides unjoined populations; "paid" includes trials; zero-UUID join
artefacts** (`lib.cjs:249-305`; D03, D01). Replace `sellFunnelSql` with a person-joined version whose missed joins
cannot create counts:

```sql
WITH
g AS (SELECT person_id AS pid, toString(properties.gated_feature) AS feature, min(timestamp) AS gate_ts
      FROM events WHERE event = 'pro_gate_viewed' AND notEmpty(toString(properties.gated_feature))
        AND timestamp >= now() - INTERVAL 30 DAY AND APP AND REAL GROUP BY pid, feature),
p AS (SELECT person_id AS pid, toString(properties.trigger) AS feature, min(timestamp) AS pw_ts
      FROM events WHERE event IN ('paywall_opened', 'paywall_viewed')
        AND timestamp >= now() - INTERVAL 30 DAY AND APP AND REAL GROUP BY pid, feature),
s AS (SELECT person_id AS pid,
             minIf(timestamp, toString(properties.period_type) = 'TRIAL')               AS trial_ts,
             minIf(timestamp, toString(properties.period_type) IN ('NORMAL', 'INTRO'))  AS paid_ts
      FROM events WHERE event = 'subscription_started' AND RC_PROD
        AND timestamp >= now() - INTERVAL 37 DAY GROUP BY pid)
SELECT g.feature AS feature,
       uniq(g.pid)                                                                         AS gate_people,
       uniqIf(g.pid, p.pw_ts >= g.gate_ts AND p.pw_ts <= g.gate_ts + INTERVAL 1 DAY)       AS paywall_people_after_gate,
       uniqIf(g.pid, s.trial_ts >= g.gate_ts AND s.trial_ts <= g.gate_ts + INTERVAL 7 DAY) AS trial_people,
       uniqIf(g.pid, s.paid_ts  >= g.gate_ts AND s.paid_ts  <= g.gate_ts + INTERVAL 7 DAY) AS paid_people,
       if(uniq(g.pid) >= 20, round(uniqIf(g.pid, s.paid_ts >= g.gate_ts AND s.paid_ts <= g.gate_ts + INTERVAL 7 DAY) / uniq(g.pid), 3), NULL) AS paid_rate
FROM g LEFT JOIN p ON p.pid = g.pid AND p.feature = g.feature
       LEFT JOIN s ON s.pid = g.pid
GROUP BY g.feature ORDER BY gate_people DESC
```

A missed LEFT JOIN yields epoch timestamps, so every condition is false; `g.pid` comes from the left table and is never
a default UUID. Gates without a registry `featureKey` (free-text titles, `components/ProGate.tsx:55`) cannot match the
paywall trigger `pro_gate` (`:104`); the tile prints their gate count with `paywall join unavailable`.

**C7. Monetisation tiles read trials as paid and double count** (`setup.mjs:443-447`, `:552-571`, `:579-589`; D01,
D02, SN-01). New tiles; old ones marked LEGACY:
- `v2 · Paid and trial starts by product (RevenueCat, production)`: Trends `subscription_started`, `math: 'dau'`,
  event property filters `source = revenuecat_webhook`, `environment = production`, `period_type in [NORMAL, INTRO]`,
  breakdown `product_id`, weekly, `date_from: 2026-10-10`; second series `trial_started` with
  `environment = production`. Description: "Event level. Payer and MRR truth = RevenueCat export."
- `v2 · Paywall → store purchase or trial (client-reported), by trigger`: funnel `paywall_viewed → subscription_started`
  with step 2 filtered `source is_not_set` (client); the misordered `free_trial_started` middle step is dropped.
  Description says the final step includes free trials and that the client event has not fired in 90 days.
- `Promo-expiry banner → Keep Pro → paid (30d)`: LEGACY (promo ended 1 Oct; last step includes trials).

**C8. Retention by first-week feature counts immature cohorts and exposure** (`lib.cjs:368-429`, HAVING `:384-385`;
D17). Cohort `first_ts BETWEEN now() − 90 DAY AND now() − 30 DAY` (day-30 closed for everyone); `ev` and `ret` use
`activityEventFilterSql()`; week-1 features use kinds `open/start/complete` only; output adds `cohort_closed = 1`.
`Weekly retention (all users)` (`setup.mjs:408-425`) keeps its name with the description prefix `LEGACY: app-open
retention (presence; includes foreground resumes), not value`; a `v2 · Value retention (money tasks)` HogQL tile is added
(`money_task_completed` → `money_task_completed`, local weeks, mature cells only).

**C9. Stickiness divides by 30 days and counts exposure** (`setup.mjs:195-218`). Denominator = days the feature was
live in the window (`least(30, days_since_first_seen)` from `firstSeenByFeatureSql`); kinds `start/complete` only;
renamed `v2 · Feature stickiness (used days / used people)`.

**C10. DAU / WAU / MAU on all events** (`setup.mjs:478-492`; D13). Replace with HogQL `v2 · Presence vs value people
(daily, 30d)`: presence = persons matching `activityEventFilterSql()`; value = persons with `money_task_completed`
(pre-cutover: the legacy completion set `transaction_logged, balance_checkin_saved, goal_savings_added, pot_deposited,
pot_created, goal_created, debt_payment_logged`, labelled legacy); signed-in only, anonymous row beside.

**C11. Unmapped-events tile reads server and web events as registry gaps** (`setup.mjs:234-256`; D13, D23). Add
`AND properties.$lib = 'posthog-react-native'`; add tile `Server and web events (not app; not a registry gap)` grouped
by `$lib`/`source`. README `:15`, `:69-72` corrected: there are no `$app_*` events; SDK lifecycle events are
`Application …` and are excluded by `activityEventFilterSql()`.

**C12. Reminder → check-in labels** (`setup.mjs:263-285`; D22). Steps 4/5 renamed `(other sources)`; step 1 split by
`kind` (`logging_reminder` vs daily check-in) when present, `(kind unknown)` otherwise.

**C13. Dated description** (`setup.mjs:503`). Replace "OTAs only reach 2.3.x" with a neutral description; add an
`ota_update_id` column when present (P3).

**C14. `POSTHOG_HOST` means the ingest host in the app and the API host in scripts** (`setup.mjs:36`, `digest.mjs:28`;
D25). Scripts read `POSTHOG_API_HOST` (default `https://eu.posthog.com`) and exit with an error if the host matches
`/\.i\.posthog\.com/`.

**C15. Registry mis-bookings** (`lib/analyticsFeatures.json`; MAP-1). `/spending` → `pots`; `/two` → `screensIgnored`
(redirect); `/simulator`, `/goal-chat`, `/region-tax-chat`, `/profile/atlas-memory` → AI features; `copy_mode_active`,
`uk_tax_card_hidden` → kind `system`. Because the HogQL coalesce trusts the stamped `properties.feature` first
(`lib.cjs:150-159`), historical `$screen` rows keep the old booking unless the screen map wins for `$screen`: v2
`featureExpr` evaluates the screen map first for `$screen` rows. This is a definition change, documented in
`definitions.md` with its date.

### 5.2 `scripts/posthog/launchQueries.cjs`, `digestRules.cjs`, `digest.mjs`

**C16. Onboarding completion % is unjoined** (`launchQueries.cjs:586-594`; D18). The completed row counts only persons
in `firsts`: `… FROM events WHERE event = 'onboarding_completed' AND person_id IN (SELECT pid FROM firsts) AND timestamp
>= now() − INTERVAL 37 DAY …`, so it cannot exceed 100%. `biggestOnboardingDrop` (`digestRules.cjs:134-145`) and its
caller (`:361-372`) run only over steps listed in a per-flow `LINEAR_STEPS` table; branching flows print per-step reach
without "loss" wording.

**C17. "Remove" verdict ignores availability; small-sample tag uses the wrong n** (`digestRules.cjs:95-100`,
`:171-195`, `:335-354`; D05):

```js
function classifyUnused({ reachPct, daysSinceFirstSeen, availability }) {
  if (availability && availability !== 'live') return 'unavailable';
  if (num(reachPct) >= RULES.LOW_REACH_PCT) return null;
  if (daysSinceFirstSeen === null || daysSinceFirstSeen === undefined) return 'never_seen';
  if (num(daysSinceFirstSeen) < RULES.NEW_FEATURE_DAYS) return 'too_new';
  return 'low_reach';   // was 'remove'; retiring is only ever a decision-matrix verdict (§3.5)
}
```

`unusedFinding` uses `n: num(row.unique_users)` (the feature's own people) and the text "low reach in 30 days; check it
is reachable and visible before any decision". `GROUPS` replaces `['remove','Remove']` with
`['low_reach','Low reach (not a removal signal)']`; `consider_retiring` appears only from the decision matrix (D4.6).
Availability comes from `featureMeta` (P17). Tests in `__tests__/posthogDigest.test.ts`: an `off` feature never gets a
verdict other than `unavailable`; the sample tag follows the feature's own n.

**C18. One-and-done counts exposure and ignores cadence** (`digestRules.cjs:113-118`, `launchQueries.cjs:740-769`).
`oneAndDoneSql` uses kinds `open/start/complete` and non-resumed screens; `classifyOneAndDone` skips features whose
cadence is `monthly`, `adhoc` or `oneoff` (a 30-day one-day pattern is normal for them).

**C19. "Did something within 30 minutes" counts auto-fired events, per person** (`launchQueries.cjs:658-695`; D20).
`acts` = completions only (v2 `money_task_completed`; pre-cutover the legacy completion set from C10); counted per open
(`countIf(arrayExists(…))`) at 60 minutes and 24 hours; columns renamed `opens_task_60m`, `opens_task_24h`;
`digestRules.cjs:424-433` wording follows.

**C20. Sessions and headline count lifecycle events and differ in population** (`launchQueries.cjs:190-198`, `:287-340`;
D21). Add `'Application Opened', 'Application Became Active', 'Application Backgrounded'` to `NON_ACTIVITY_EVENTS`;
`headlineSql` and `sessionsByWeekSql` both use `activityEventFilterSql()` and `SIGNED_IN` with an anonymous row; the
digest headline is renamed "App-open people (presence, not value)"; a value headline (v2 task people) is added once
S8a ≥ 80%.

**C21. Week-1 lift and baseline** (`digestRules.cjs:233-241`, `:409-418`). Read from the corrected C8 SQL; the
baseline line prints its n and "cohorts 30–90 days old"; the lift finding keeps "a pattern, not proof".

### 5.3 `scripts/ops/scorecard/*`

**C22. Event-time labels summed across rows double count** (`consulted_plan.hogql`, `health_internal_flag.hogql`;
D12). Compute one label per person from the current `persons` table, then aggregate, so each person sits in exactly one
row; exclude resumed screens from "consulted":

```sql
SELECT week_start, screen, is_internal, has_market, uniq(pid) AS persons, sum(views) AS views
FROM (
  SELECT toString(toStartOfWeek(timestamp, 1)) AS week_start, person_id AS pid,
         coalesce(toString(properties.$screen_name), '') AS screen, count() AS views,
         multiIf(person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true'), 'true',
                 person_id IN (SELECT id FROM persons WHERE notEmpty(toString(properties.is_internal))), 'false', '') AS is_internal,
         if(person_id IN (SELECT id FROM persons WHERE notEmpty(toString(properties.market))), 1, 0) AS has_market
  FROM events
  WHERE event = '$screen' AND coalesce(toString(properties.resumed), '') != 'true'
    AND timestamp >= toDateTime('{{FROM}} 00:00:00', 'UTC') AND timestamp < toDateTime('{{TO}} 00:00:00', 'UTC')
    AND coalesce(toString(properties.$screen_name), '') IN ('/money-plan', '/runway', '/')
  GROUP BY week_start, pid, screen, is_internal, has_market
)
GROUP BY week_start, screen, is_internal, has_market ORDER BY persons DESC LIMIT 500
```

`health_internal_flag.hogql` gets the same per-person labelling over `Application Opened`.

**C23. All-zero weeks disappear** (`render.ts:407`; D24). Always print the `all` market row (a zero prints `0`);
per-market zero rows are omitted but listed in a note line ("no value users this week in: uk, ng").

**C24. Acquisition ratio printed as a percentage** (`render.ts:255`). Print `"<opens> first opens / <downloads>
downloads = <x.xx> per download (not a conversion)"`; rename the column `internal-flagged (current flag)`.

**C25. `--as-of` value can become the folder** (`render.ts:586`). `const dir = argv.find((a, i) => !a.startsWith('--')
&& argv[i - 1] !== '--as-of');` plus a test in `__tests__/scorecardRender.test.ts`.

**C26. Smoke test silently skips value checks after 1 Dec** (`views-smoke.mjs:215`). When outside the fixture window,
print `SKIPPED <n> value checks` and exit 1 unless `--allow-skip`; follow-up: generate fixture dates relative to the run
date.

**C27. Pre-sign-up funnel order and `sign_up` undercount** (`funnel_prelogin.hogql`, `render.ts:312-337`; D10). Add an
`identified` step (person has `first_seen_at` or a `$identify` within the window); print columns in the live order:
started onboarding → saw sign-up prompt → signed in (new or returning) → finished onboarding (plan save returned);
keep `sign_up` as a labelled column "sign_up event (undercounts onboarding e-mail sign-ups)".

**C28. Build label is the current build** (`funnel_registered.sql:16`, `value_retention_w4.sql:11`; D19). Rename the
output column `current_build`; the renderer labels it "current build (survivorship), not the sign-up build".

**C29. Free-scan wall counted as a failure** (`health_failures.hogql`; EC-06). Split `statement_scan_failed` rows whose
reason indicates the free-scan limit (verify the property value at `components/BankImportScreen.tsx:1002,1075`) into a
`gate` row; only the rest are failures.

**C30. New v2 files and sections.** Read-only files starting with the `V2_TASKS` CTE:
`weekly_money_task_users_v2.sql` (D1.1), `task_mix_v2.sql` (D1.2), `activation_v2.sql` (D1.3),
`value_retention_v2.sql` (D1.4, S5), `first_week_path_v2.sql` (D2.7), `method_mix_v2.sql` (D2.2),
`timing_v2.sql` (D3.1/D3.2), `logging_delay_v2.sql` (D3.3 approx), `repeat_intervals_v2.sql` (D3.4/D3.6).
`render.ts` gains sections "1b. Outcomes (v2, with v1 dual-run)" and "3. Timing and habits". `views-smoke.mjs` runs the
new files against fixtures that include every R1–R8 row shape; `__tests__/scorecardQueries.test.ts` asserts each file
is a single read-only statement.

**C31. `docs/metrics/definitions.md`** corrections: `pot_move` writers (`:77`) add payday auto-save and pot-delete
refunds (now excluded by v2); `money_in` (`:71`) "any non-excluded income"; §3.2 funnel order (sign-up precedes
`onboarding_completed`); new sections: classification v2 (§1.2 here), activation versions and cutover (§1.6.1),
cadence and statuses (§0.3, §3.2), time basis and zones (§2.1).

---

## 6. Analysis rules, workflow, templates, volume

### 6.1 Analysis rules

1. **Cohorts** are fixed at entry (first open, sign-up, first value) in the unit's own local time. A definition change
   recomputes every cohort under the new version; versions are never spliced.
2. **Maturity**: a member counts only when its own window has closed in its own zone; immature cells are shown, never
   read.
3. **Exposure period, then outcome period**: membership is decided in an exposure window E (e.g. days 0–6, or the week a
   bundle was first run); the outcome is measured strictly after E (e.g. days 7–27, or the next 4-week block). The
   exposure action itself can never be the outcome.
4. **Weighting is stated**: user-weighted for "how many people", task-weighted for "how much work", user-normalised for
   "the typical person". Task-weighted views print the top account's share; above 25% a concentration warning is shown.
5. **Correlation is labelled**: feature users self-select. Comparisons are stratified (§3.4) and tagged
   `[OBS] correlation`. Causal language is reserved for randomised tests (RevenueCat experiments; PostHog feature flags
   only if the owner enables them) and still says `directional` below 30 per arm.
6. **Small samples**: proportions with d ≥ 20 get a Wilson 95% interval; below that, counts only. A week-over-week change
   in a count a→b is treated as noise unless |a − b| > 2·√(a + b) (Poisson approximation; e.g. 8 → 14 is noise because
   6 < 2·√22 ≈ 9.4). A trend needs 3 consecutive complete periods in one direction or a pre-registered test.
7. **One source per ratio**: never divide PostHog persons by DB accounts, except the labelled reconciliation S8b.
8. **Legacy and v2 are never chained** into one line; dual-run columns until cutover.
9. **Did it help**: every change that is meant to move a metric gets a brief (§6.4) **before** release with: metric,
   population, exposure definition (persons whose events carry the new `ota_update_id`; or accounts created after the
   release for onboarding changes), outcome window, comparison (concurrent new-bundle vs old-bundle users in the same
   weeks, matched on prior-week value days; or before/after with ≥ 2 complete weeks each side; or difference-in-differences
   against an unaffected platform or market), decision rule and readout date. Early updaters are more engaged, so the
   concurrent comparison is always matched on prior activity.
10. **Self-reported** answers print the response rate, are never extrapolated to non-responders, never merged with
    observed counts, and are read only at ≥ 20 answers per prompt.
11. **Segments**: at current scale at most two dimensions at once; cells < 5 users print `<5`.
12. **Survivorship**: DB retention is printed beside deletion attempts (`account_deletion_survey`, 24 events / 23 persons
    in 90 days vs 52 real sign-ups, `critic.md` §3.3), because deleted accounts leave DB denominators.
13. **Multiple looks**: when scanning many features or segments, the top finding is a hypothesis until it repeats in the
    next block (the two-block rule of §3.5).
14. **Internal, dev and web** are always excluded; anonymous unlabelled is a separate row, never silently included.

### 6.2 Weekly review (Monday, 45–60 minutes)

| Step | Time | What | Output |
|---|---|---|---|
| 0 | before | Monday 12:00 UTC: run the scorecard files (read-only `execute_sql`), the HogQL weekly slices, `digest.mjs --out`; owner drops `revenue.json` and `store_downloads.json`; `render.ts --as-of` | scorecard and digest markdown |
| 1 | 5 min | **D7 gates**: S8a coverage, S8b reconciliation, population shares, late events, privacy guard | list of charts marked untrusted this week |
| 2 | 10 min | **D1**: WMTU decomposition, returning WMTU, L28; mature activation cohorts; mature retention cells; RevenueCat numbers | the week's headline in 3 lines |
| 3 | 10 min | **D5**: fix-next top 3 (users blocked), new failure classes, offline losses | candidates for briefs |
| 4 | 10 min | **D2/D3**: only changes that pass the noise rule (§6.1 rule 6) | notes |
| 5 | 5 min | **D4**: verdict changes from the decision matrix | notes |
| 6 | 10 min | Write ≤ 3 insights (§6.3); choose ≤ 2 improvement briefs (§6.4); record readouts of running briefs; update the decision log | insights, briefs, decisions |
| 7 | 5 min | Fill the founder weekly report (§6.5) | one page |

### 6.3 Insight template

```markdown
### Insight: <one-line finding in plain words>
- Question: <which founder question, §0.2>
- Evidence class: [OBS] / [SELF] / [HYP]    Source: [DB] / [PH] / [RC]
- Metric and definition version: <e.g. WMTU v2, A2.v2>
- Numbers: <n/d (x%)>, window <dates, local weeks>, cohort <…>, population <signed_in / all>, status <ok / insufficient …>
- Compared with: <previous period / segment / baseline>, change passes noise rule: yes / no
- What else could explain it: <selection, release mix, internal traffic, late events, a definition change>
- So what: <the decision it supports>
- Confidence: low / medium / high, because <…>
- Revisit on: <date>
```

### 6.4 Improvement brief template (pre-registered)

```markdown
## Brief: <change name>                     Owner decision: <approve / reject>   Date: <…>
1. Problem: <what people fail to do>, evidence: <insight links>, users affected per week: <count> (first-week: <count>)
2. Hypothesis [HYP]: <if we change X, then Y improves, because Z>
3. Change: <smallest version>; behaviour preserved: <fast scan path, offline entry, Pro CTA …>
4. Success metric (one): <metric + version>, expected direction and size: <…>
5. Guardrails: <WMTU, save success S3a, crash-free, paywall reach, …> must not drop beyond <noise rule>
6. Exposure definition: <ota_update_id / release date / flag>; exposure window: <…>
7. Outcome window: <strictly after exposure>; readout date: <…>; minimum sample: <n per arm>, else "directional"
8. Comparison: <concurrent matched / before-after / diff-in-diff>
9. Instrumentation needed: <none / P-numbers>; coverage check: S8a ≥ 80% for the exposed population
10. Decision rule: keep if <…>; iterate if <…>; revert if <…>
11. Result (filled at readout): <numbers with status>, decision taken: <…>
```

### 6.5 Founder weekly report template

```markdown
# Stash week <ISO week, dates>   (data as of <Mon 12:00 UTC>; measurement health: <green / amber: charts …>)
**Headline:** <WMTU n> money-task users (<new> new, <retained> retained, <reactivated> back), <churned> stopped.
Returning WMTU <n> (last week <n>; change <noise / signal>). L28 money-task users <n>.
**First week:** cohort <dates>: <first_value_7d>/<eligible> reached a first money task (A2.v2; <immature> still open).
**Keeping going:** W4 value retention for mature cohorts <n/d>; cadence-adjusted retention <n/d>.
**Money:** RevenueCat <paying subs>, MRR £<…>, new paid 28 d <n>, trials <n> (as of <date>).
**Expense logging:** <loggers> loggers, depth <share 2+ days>, save success <n/d>, offline losses <n>.
**When:** most tasks <day-part, weekday/weekend> (user-normalised, <users> users).
**Top friction:** 1) <point>: <blocked people> 2) … 3) …
**Feature verdicts that changed:** <feature: old → new, with counts>
**What people told us [SELF]:** <codes with n and response rate, or "control disabled">
**Readouts:** <brief → result → decision>
**Decisions this week:** <…>      **Next week's focus:** <one thing>
```

### 6.6 Event volume, payload, queue and cost scenarios

**Baseline (measured, 30 days, non-internal, `live.md` §A):** 21,713 app events from 203 app persons ≈ **107 events per
app person per 30 days**. Mix: `$autocapture` ≈ 55%, `$screen` ≈ 11%, lifecycle ≈ 11%, custom ≈ 20%, `$set`/`$identify`
≈ 3%. Internal persons are far heavier and are excluded. Only 6.9% of taps carry a `ph-label`.

**Assumptions** (stated, to revisit at each 10× step):
- MAU = app persons with ≥ 1 event in 30 days (including anonymous); legacy event rate per MAU: low 60, base 107, high 200.
- v2 additions per MAU per month, base: 6 money tasks (+0.5 failures, +0.5 sync outcomes) ≈ 7; 3 AI requests + 0.3
  ratings ≈ 3.3; paywall open + purchase outcome ≈ 1; feedback ≈ 0.2 → **≈ 12** (low 5, high 30). `flow_id`, time and
  super properties add bytes, not events. Legacy events keep firing (dual-emit), so nothing is subtracted.
- Average event payload before GeoIP enrichment ≈ 1.0 KB (≈ 30 properties) [I]; v2 adds ≈ 150 B to custom and `$screen`
  events (≈ 31% of events) → ≈ +5% bytes overall.

| MAU | Events / month (base, range) | Ingest bytes / month (base) | Device upload / MAU / month | PostHog plan implication [verify current pricing] |
|---|---|---|---|---|
| 1,000 | ≈ 119k (65k–230k) | ≈ 120 MB | ≈ 120 KB | well inside a 1M-event free allowance (allowance as published at time of writing; verify) |
| 10,000 | ≈ 1.19M (0.65M–2.3M) | ≈ 1.2 GB | ≈ 120 KB | at or just above the allowance; paid usage likely |
| 100,000 | ≈ 11.9M (6.5M–23M) | ≈ 12 GB | ≈ 120 KB | paid; levers below |

Cost levers at scale (owner decisions, not needed at 1k): restrict touch autocapture to labelled controls (≈ 93% of
taps are unlabelled → about −51% of events; rage taps keep working on labelled controls only); drop
`Application Became Active`/`Backgrounded` (≈ −8%, but they feed derived screen time for old bundles); move v2 events
first and keep legacy dual-emit no longer than 8 weeks after cutover.

**Per-journey budgets (custom events, excluding taps):**

| Journey | Today | v2 adds | Budget |
|---|---|---|---|
| Typed expense | `log_sheet_opened`, `transaction_logged`, `activated` (once), `quick_expense_category_suggested` | `money_task_completed` (+`money_task_failed` on failure) | ≤ 4 per save |
| Offline expense | as typed | + `money_task_synced` | ≤ 5 |
| Screenshot scan, N rows | N × `transaction_logged` (legacy, unchanged) | `capture_started`, `capture_result`, 1 × `money_task_completed` | 3 + legacy N |
| Statement import | started / completed / backfill | + apply `money_task_completed` | ≤ 5 |
| Atlas request | `atlas_reply_received`, `atlas_message_sent` | `ai_request_outcome` (+ rating when given) | ≤ 3 |
| Paywall | `paywall_viewed` | `paywall_opened`, `purchase_outcome` | ≤ 4 |
| Every custom / `$screen` event | — | `local_hour`, `local_dow`, `utc_offset_min`, `schema_v`, `platform`, `ota_update_id`, `env`, `entitlement_state`, `home_variant` | ≤ 200 B added |

**Queue storage.** The SDK keeps up to 1,000 events in one file and rewrites the whole file synchronously on every
capture (`core.md` §2.2). At ≈ 1 KB per event a full queue is ≈ 1 MB rewritten per capture on the JS thread. A typical
offline day is ≈ 30–60 events including taps, so 7 offline days ≈ 200–400 events (0.2–0.4 MB); the cap is reached only
after ≈ 3 weeks offline, when the oldest events are silently dropped. v2 adds ≤ 3 events per expense journey and does not
move this materially; no SDK queue change is proposed. D7.4 (late-event share) is the health proxy.

**Database.** v2 scorecard SQL scans the canonical view plus a join to `transactions`: fine to ≈ 10k MAU at weekly runs.
Beyond that, a prepared migration (owner) for a nightly materialised weekly-task table and an index supporting
`(user_id, recorded_at)` (verify existing indexes first).

**PostHog queries.** Per-person HogQL over 28 days at 100k MAU (~10M events/month) risks the query time limit; keep the
scorecard's one-week slices, filter by event name first, and (owner action) materialise the hot v2 properties
(`task`, `surface`, `flow_id`, `utc_offset_min`).

---

## 7. Owner actions, backlog and open checks

### 7.1 Owner actions (prepared only; nothing here was done)

1. Approve WMTU v2 as the primary product metric (returning WMTU headline, L28 guard), A2.v2 activation, and the
   4-week v1/v2 dual-run.
2. Approve classification v2 rules R1–R8.
3. Approve the outcome-event contract (§1.7) and the cutover rule (§1.8); then publish OTAs per runtime so coverage can
   reach 80% (release decision).
4. After the script changes land: run `setup.mjs --dry-run`, then `--apply` (live PostHog write). Decide separately
   whether to run `--apply --project-filters` (project-wide default).
5. Supply `revenue.json` (RevenueCat) and `store_downloads.json` weekly; until then those cells are `pending`.
6. Flag the App Review demo account internal; run `mark-internal.mjs` dry run then `--apply`.
7. Decide whether to enable the optional feedback control (disabled by default) and approve the code lists, including
   the optional "where did you hear about Stash" codes.
8. Accept the payday-timing verdict (no instrumentation; DB analysis at ≥ 50 accounts with ≥ 2 pay cycles).
9. At ≈ 10k MAU: decide on autocapture restriction and the materialised weekly-task migration; ask for PostHog
   materialised columns.
10. Optional: move classification v2 into `analytics` views through a prepared migration (not needed: scorecard SQL does
    it read-only).

### 7.2 Product backlog that these metrics measure (no behaviour changed by analytics)

| # | Defect | Recommended fix | Measured by |
|---|---|---|---|
| B1 | Profile sign-out runs `AsyncStorage.clear()`, destroying unsynced offline expenses after `transaction_logged`/`activated` already fired (`app/(tabs)/profile.tsx:418-433`, `lib/offlineQueue.ts:97-107`) | Flush the queue before sign-out; on failure warn and keep the queue (keyed by user id); clear only non-queue keys; route through `AuthContext.signOut()` so `sign_out` fires | P10, D2.4 |
| B2 | Online Quick Expense shows "Saved" and closes before any server write; kills lose the expense silently (EXP-07) | Write-ahead: enqueue first, then send, dequeue on success | S3a, D2.1, D7.2 |
| B3 | Offline queue read-modify-write has no lock (EXP-10) | Serialise queue mutations | S3b |
| B4 | No flush on foreground; network-fallback saves wait for a connectivity change (EXP-10) | Flush on `AppState` active | `queue_age_band` |
| B5 | Android push impossible (no FCM config, 0 Android tokens) | Add FCM credentials (native build) | D4.4 `unavailable` → measurable |
| B6 | Many push types route nowhere (GM-13) | Route every push type | D4.4 dead-end share |

### 7.3 Open checks (read-only, before implementation)

1. PostHog person-on-events mode (does `person.properties` on events mean event-time or current?).
2. Whether HogQL accepts a non-constant time-zone argument (simplifies the `$timezone` fallback).
3. Whether PostHog applies `$sent_at` clock-skew correction to RN batches (affects `CLOCK_OK`).
4. LEFT JOIN default-value behaviour in this project (C6 is written to be safe either way).
5. Current PostHog pricing tiers for the volume table.
6. Existing indexes on `transactions` for the v2 SQL.
7. The `statement_scan_failed` reason value that marks the free-scan wall (C29).

