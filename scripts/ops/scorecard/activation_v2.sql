-- Scorecard v2 S1: ACCOUNT ACTIVATION A2.v2 = a first strict-v2 money task on local days 0-6 after
-- sign-up. READ-ONLY. Needs migration 20261010152821. Save as activation_v2.json.
--
-- Definitions: design/metrics.md §1.5 S1 as amended by final_design §F.1. Day index = local date of the
-- task minus the local date of sign-up in the account's profile time zone (date arithmetic, DST-safe).
-- Two cohort kinds, one row per (cohort, market):
--   month  calendar-month sign-up cohorts: the A2.v2 read (rolling pooled 4-cohort figure in render.ts)
--   week   local ISO-week sign-up cohorts, 11 weeks: counts only
-- Maturity: an account is in eligible_7d only once its own 7 days are over (closed_7d); immature_7d are
-- still inside the window. A cohort with immature_7d > 0 is "immature" and is never read as a failure;
-- render.ts reads a rate only for cohorts whose window has closed for everyone.
-- first_task_7d_lenient also counts onboarding-batch rows and a setup plan save (sensitivity only).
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
  select user_id, market_detail, account_confidence, auth_created_at, tz_effective from analytics.real_accounts
),
accts as (
  select r.user_id, r.market_detail, r.account_confidence, r.tz_effective, r.auth_created_at,
         (r.auth_created_at at time zone r.tz_effective)::date                   as signup_date,
         date_trunc('month', r.auth_created_at at time zone r.tz_effective)::date as cohort_month,
         date_trunc('week', r.auth_created_at at time zone r.tz_effective)::date  as cohort_week,
         (now() at time zone r.tz_effective)::date                               as today_local
  from ra r
  where r.auth_created_at >= date_trunc('month', now() at time zone 'UTC') - interval '6 months'
),
acts as (
  select a.user_id,
         ((x.action_at at time zone a.tz_effective)::date - a.signup_date) as day_index,
         (x.excluded_reason_v2 is null)                                     as strict_task
  from accts a
  join v2 x on x.user_id = a.user_id
  where (x.excluded_reason_v2 is null or x.excluded_reason_v2 in ('onboarding_entry', 'setup_plan_save'))
    and x.action_at >= a.auth_created_at
),
per as (
  select a.*,
         (a.today_local >= a.signup_date + 7) as closed_7d,
         exists (select 1 from acts t where t.user_id = a.user_id and t.strict_task
                                          and t.day_index between 0 and 6) as task_7d,
         exists (select 1 from acts t where t.user_id = a.user_id
                                          and t.day_index between 0 and 6) as task_7d_lenient
  from accts a
),
cohorts as (
  select 'month' as cohort_kind, p.cohort_month as cohort_start,
         (p.cohort_month + interval '1 month' - interval '1 day')::date as cohort_end, p.*
  from per p
  union all
  select 'week' as cohort_kind, p.cohort_week as cohort_start, p.cohort_week + 6 as cohort_end, p.*
  from per p
  where p.cohort_week >= (date_trunc('week', now() at time zone 'UTC') - interval '11 weeks')::date
)
select cohort_kind,
       cohort_start::text                                                  as cohort_start,
       cohort_end::text                                                    as cohort_end,
       market_detail                                                       as market,
       count(*)::int                                                       as signups,
       count(*) filter (where account_confidence = 'uncertain')::int       as uncertain_signups,
       count(*) filter (where closed_7d)::int                              as eligible_7d,
       count(*) filter (where not closed_7d)::int                          as immature_7d,
       count(*) filter (where closed_7d and task_7d)::int                  as first_task_7d,
       count(*) filter (where closed_7d and task_7d_lenient)::int          as first_task_7d_lenient
from cohorts
group by 1, 2, 3, 4
order by 1, 2, 4;
