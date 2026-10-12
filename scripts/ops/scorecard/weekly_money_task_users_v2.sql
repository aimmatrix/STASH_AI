-- Scorecard v2 M0: WEEKLY MONEY-TASK USERS (WMTU, classification v2) by local ISO week and market,
-- decomposed into new / retained / reactivated / churned. READ-ONLY. Needs migration 20261010152821.
-- Save as weekly_money_task_users_v2.json.
--
-- Definitions: design/metrics.md §1.2-§1.4 as amended by final_design §F.1. A money task is a strict-v2
-- row (R1-R7 below; R8, round-up sweeps, only changes task counts, never a user-week, so it is applied in
-- timing_v2.sql only); weeks are LOCAL ISO weeks (Monday start) in the account's profile time zone.
--   new          the week is the account's first-ever task week
--   retained     also had a task in the previous week
--   reactivated  had a task before the previous week but not in it
--   churned      had a task in the previous week and none this week (NULL until the week is complete)
--   WMTU = new + retained + reactivated; returning WMTU = retained + reactivated.
-- The rows come from a (week x market) calendar, so a week with churners and no active account still
-- prints. week_complete = Monday 12:00 UTC after the week (covers UTC-12); the in-progress week is shown,
-- never read as a drop. History is recomputed once under classification v2 (no v1/v2 dual-run);
-- recorded_at exists from 18 Aug 2026, so the calendar starts with the week of 24 Aug 2026.
-- Also per week: expense-family accounts (expense + expense_import: the DB side of S8b), typed-expense
-- loggers and those on 2+ local days (depth), statement-import accounts (their own row, so one import
-- cannot look like a habit), and the lenient count (onboarding batch + setup plan save; sensitivity only).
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
-- ra: tz_effective is analytics.safe_tz() per account; materialized so it runs once per account, not per row.
-- v2l adds the local date and local ISO week with exactly the view's own expressions (the view already
-- inner-joins analytics.real_accounts, so no row is lost); sv2l is its strict-v2 subset.
, ra as materialized (
  select user_id, tz_effective from analytics.real_accounts
),
v2l as (
  select x.*,
         (x.action_at at time zone ra.tz_effective)::date                   as action_local_date,
         date_trunc('week', x.action_at at time zone ra.tz_effective)::date as week_start
  from v2 x
  join ra on ra.user_id = x.user_id
),
sv2l as (select * from v2l where excluded_reason_v2 is null),
uw as (select distinct user_id, week_start, market_detail from sv2l),
lab as (
  select uw.*,
         min(week_start) over (partition by user_id)                      as first_week,
         lag(week_start) over (partition by user_id order by week_start) as prev_week
  from uw
),
cal as (
  select gs::date as week_start
  from generate_series(greatest(timestamp '2026-08-24 00:00:00', date_trunc('week', now() at time zone 'UTC') - interval '11 weeks'),
                       date_trunc('week', now() at time zone 'UTC'), interval '7 days') as gs
),
mk as (select market from (values ('uk'), ('ng'), ('other'), ('unknown')) as v(market)),
fam as (
  select user_id, week_start, market_detail,
         bool_or(task = 'expense')                                          as typed_expense,
         count(distinct action_local_date) filter (where task = 'expense') as expense_days,
         bool_or(task = 'expense_import')                                   as imported
  from sv2l
  where task in ('expense', 'expense_import')
  group by user_id, week_start, market_detail
),
lenient_weeks as (
  select distinct user_id, week_start, market_detail
  from v2l
  where excluded_reason_v2 is null or excluded_reason_v2 in ('onboarding_entry', 'setup_plan_save')
),
uncertain_weeks as (
  select distinct user_id, week_start, market_detail
  from sv2l
  where account_confidence = 'uncertain'
),
grid as (
  select c.week_start, m.market,
         (c.week_start + 7 <= (now() at time zone 'UTC' - interval '12 hours')::date) as week_complete
  from cal c cross join mk m
),
counts as (
  select g.week_start, g.market, g.week_complete,
         (select count(*) from lab l where l.week_start = g.week_start and l.market_detail = g.market) as wmtu,
         (select count(*) from lab l where l.week_start = g.week_start and l.market_detail = g.market
                                          and l.week_start = l.first_week) as new_users,
         (select count(*) from lab l where l.week_start = g.week_start and l.market_detail = g.market
                                          and l.prev_week = g.week_start - 7) as retained_users,
         (select count(*) from lab l where l.week_start = g.week_start and l.market_detail = g.market
                                          and l.week_start > l.first_week and l.prev_week < g.week_start - 7) as reactivated_users,
         (select count(*) from uw a where a.week_start = g.week_start - 7 and a.market_detail = g.market
                                     and not exists (select 1 from uw b where b.user_id = a.user_id
                                                                          and b.week_start = g.week_start)) as churned_any,
         (select count(*) from lab l where l.week_start = g.week_start - 7 and l.market_detail = g.market) as wmtu_prev,
         (select count(*) from lenient_weeks x where x.week_start = g.week_start and x.market_detail = g.market) as wmtu_lenient,
         (select count(*) from uncertain_weeks x where x.week_start = g.week_start and x.market_detail = g.market) as uncertain_users,
         (select count(*) from fam f where f.week_start = g.week_start and f.market_detail = g.market) as expense_family_users,
         (select count(*) from fam f where f.week_start = g.week_start and f.market_detail = g.market
                                      and f.typed_expense) as expense_typed_users,
         (select count(*) from fam f where f.week_start = g.week_start and f.market_detail = g.market
                                      and f.expense_days >= 2) as expense_typed_2plus_days,
         (select count(*) from fam f where f.week_start = g.week_start and f.market_detail = g.market
                                      and f.imported) as expense_import_users
  from grid g
)
select week_start::text                                        as week_start,
       (week_start + 6)::text                                  as week_end,
       week_complete,
       market,
       wmtu::int                                               as wmtu,
       new_users::int                                          as new_users,
       retained_users::int                                     as retained_users,
       reactivated_users::int                                  as reactivated_users,
       case when week_complete then churned_any::int end       as churned_users,
       (retained_users + reactivated_users)::int               as returning_wmtu,
       wmtu_prev::int                                          as wmtu_prev,
       wmtu_lenient::int                                       as wmtu_lenient,
       uncertain_users::int                                    as uncertain_users,
       expense_family_users::int                               as expense_family_users,
       expense_typed_users::int                                as expense_typed_users,
       expense_typed_2plus_days::int                           as expense_typed_2plus_days,
       expense_import_users::int                               as expense_import_users
from counts
order by 1, 4;
