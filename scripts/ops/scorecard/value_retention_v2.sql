-- Scorecard v2 S5: VALUE RETENTION under classification v2. READ-ONLY. Needs migration 20261010152821.
-- Save as value_retention_v2.json.
--
-- Definitions: design/metrics.md §1.5 S5 (S5a monthly cohorts per final_design §F.1). One row per metric:
--   w4   per calendar-month sign-up cohort and market: a strict-v2 task on local days 22-28 after
--        sign-up. eligible = accounts whose own day 28 is over (closed_w4); immature = still inside it.
--   l28  S5c: accounts with a strict-v2 task in the last 28 complete local days (achieved), of all real
--        accounts (members). The monthly-cadence guard beside WMTU.
--   s5b  cadence-adjusted retention: of accounts with a task in local days 29-56 ago (eligible), those
--        with a task in the last 28 complete local days (achieved).
-- Local days are each account's own (profile time zone, date arithmetic); a cohort with immature > 0 is
-- never read as a failure. achieved_lenient also counts onboarding-batch rows (sensitivity only).
-- V2_TASKS: analytics.money_action_candidates re-classified (definition v2). Read-only; service role via MCP execute_sql.
with cand as (
  -- Named view columns, never m.*: the view's week_start / action_local_date call analytics.safe_tz
  -- (~55 ms, never inlined) for every candidate row, which ran these files into the 2-minute timeout.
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
-- ra: tz_effective is analytics.safe_tz() per account; materialized so it runs once per account, not per reference.
, ra as materialized (
  select user_id, market_detail, auth_created_at, tz_effective from analytics.real_accounts
),
accts as (
  select r.user_id, r.market_detail, r.tz_effective, r.auth_created_at,
         (r.auth_created_at at time zone r.tz_effective)::date                   as signup_date,
         date_trunc('month', r.auth_created_at at time zone r.tz_effective)::date as cohort_month,
         (now() at time zone r.tz_effective)::date                               as today_local
  from ra r
),
tasks as (
  select a.user_id,
         (x.action_at at time zone a.tz_effective)::date as local_date,
         (x.excluded_reason_v2 is null)                   as strict_task
  from accts a
  join v2 x on x.user_id = a.user_id
  where x.excluded_reason_v2 is null or x.excluded_reason_v2 in ('onboarding_entry', 'setup_plan_save')
),
w4 as (
  select a.*,
         (a.today_local > a.signup_date + 28) as closed_w4,
         exists (select 1 from tasks t where t.user_id = a.user_id and t.strict_task
                                           and t.local_date - a.signup_date between 22 and 28) as retained_w4,
         exists (select 1 from tasks t where t.user_id = a.user_id
                                           and t.local_date - a.signup_date between 22 and 28) as retained_w4_lenient
  from accts a
  where a.auth_created_at >= date_trunc('month', now() at time zone 'UTC') - interval '6 months'
),
blocks as (
  select a.user_id, a.market_detail,
         exists (select 1 from tasks t where t.user_id = a.user_id and t.strict_task
                                           and t.local_date between a.today_local - 28 and a.today_local - 1) as active_b,
         exists (select 1 from tasks t where t.user_id = a.user_id and t.strict_task
                                           and t.local_date between a.today_local - 56 and a.today_local - 29) as active_prev_b,
         exists (select 1 from tasks t where t.user_id = a.user_id
                                           and t.local_date between a.today_local - 28 and a.today_local - 1) as active_b_lenient
  from accts a
)
select metric, period_start, period_end, market, members, eligible, immature, achieved, achieved_lenient
from (
  select 'w4'                                                          as metric,
         cohort_month::text                                            as period_start,
         (cohort_month + interval '1 month' - interval '1 day')::date::text as period_end,
         market_detail                                                 as market,
         count(*)::int                                                 as members,
         count(*) filter (where closed_w4)::int                        as eligible,
         count(*) filter (where not closed_w4)::int                    as immature,
         count(*) filter (where closed_w4 and retained_w4)::int        as achieved,
         count(*) filter (where closed_w4 and retained_w4_lenient)::int as achieved_lenient
  from w4
  group by cohort_month, market_detail
  union all
  select 'l28', ((now() at time zone 'UTC')::date - 28)::text, ((now() at time zone 'UTC')::date - 1)::text,
         market_detail, count(*)::int, count(*)::int, 0,
         count(*) filter (where active_b)::int, count(*) filter (where active_b_lenient)::int
  from blocks
  group by market_detail
  union all
  select 's5b', ((now() at time zone 'UTC')::date - 56)::text, ((now() at time zone 'UTC')::date - 1)::text,
         market_detail, count(*)::int, count(*) filter (where active_prev_b)::int, 0,
         count(*) filter (where active_prev_b and active_b)::int, null::int
  from blocks
  group by market_detail
) rows_out
order by 1, 2, 4;
