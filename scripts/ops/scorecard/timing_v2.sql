-- Scorecard v2 timing: WHEN money tasks happen, in each account's own local time, over the last 28
-- complete local days. READ-ONLY. Needs migrations 20260923100100 + 20261010152821.
-- Save as timing_v2.json.
--
-- Definitions: design/metrics.md §2.1-§2.4 and final_design §F.3. Strict-v2 tasks (scan batches collapsed
-- to one task; R8 round-up sweeps dropped from task counts) by local day-part (00-05, 06-11, 12-17,
-- 18-23) x weekday/weekend (ISO days 6-7), user-normalised: each account's tasks weigh 1 in total, so the
-- share is "when does the typical account do it" and one heavy logger cannot dominate.
--   view = 'expense'    expense-family tasks only (expense + expense_import; balance check-ins excluded)
--   view = 'all_tasks'  every strict-v2 task
-- reminder_split: within 60 minutes (either side, across midnight) of the account's OWN daily reminder
-- time (profiles.logging_reminder_minutes, minutes after local midnight), other times, or no reminder time
-- reported. Both reminders default to 20:30, so reminder-timing decisions read this split, never the raw
-- peak. This file reads public.profiles for that one column only; nothing personal is selected.
-- Resolution is the L1 grid (8 cells) until 100 accounts; cells under 5 accounts are printed as <5.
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
-- ra: tz_effective is analytics.safe_tz() per account; materialized so it runs once per account, not per task row.
, ra as materialized (
  select user_id, tz_effective from analytics.real_accounts
),
zones as (
  select ra.user_id, ra.tz_effective, (now() at time zone ra.tz_effective)::date as today_local
  from ra
),
reminder as (
  select p.id as user_id, p.logging_reminder_minutes as reminder_min
  from public.profiles p
),
r8 as (
  select s.task_key
  from strict_v2 s
  where s.task = 'pot_move' and s.merchant like 'Stashed to%'
    and exists (select 1 from strict_v2 e where e.user_id = s.user_id and e.task in ('expense', 'expense_import')
                                          and e.action_at <= s.action_at
                                          and e.action_at >= s.action_at - interval '2 minutes')
),
tasks as (
  select distinct on (s.task_key) s.task_key, s.user_id, s.task, s.action_at
  from strict_v2 s
  where s.task_key not in (select task_key from r8)
  order by s.task_key, s.action_at
),
local_tasks as (
  select t.user_id, t.task, z.today_local, rm.reminder_min,
         (t.action_at at time zone z.tz_effective)       as local_ts,
         (t.action_at at time zone z.tz_effective)::date as local_date
  from tasks t
  join zones z on z.user_id = t.user_id
  left join reminder rm on rm.user_id = t.user_id
),
win as (
  select l.*,
         extract(isodow from l.local_ts)::int                                         as iso_day,
         extract(hour from l.local_ts)::int                                           as hour_local,
         (extract(hour from l.local_ts)::int * 60 + extract(minute from l.local_ts)::int) as minute_of_day
  from local_tasks l
  where l.local_date between l.today_local - 28 and l.today_local - 1
),
views as (
  select 'expense' as view, w.* from win w where w.task in ('expense', 'expense_import')
  union all
  select 'all_tasks' as view, w.* from win w
),
cells as (
  select view, user_id,
         case when reminder_min is null then 'no reminder time'
              when least(abs(minute_of_day - reminder_min), 1440 - abs(minute_of_day - reminder_min)) <= 60
                   then 'within 60 min of own reminder'
              else 'other times' end                                          as reminder_split,
         case when iso_day >= 6 then 'weekend' else 'weekday' end             as day_type,
         case when hour_local < 6 then '00-05' when hour_local < 12 then '06-11'
              when hour_local < 18 then '12-17' else '18-23' end              as day_part
  from views
),
per_user as (select view, user_id, count(*) as n from cells group by view, user_id),
view_users as (select view, count(*) as users from per_user group by view)
select c.view,
       c.reminder_split,
       c.day_type,
       c.day_part,
       count(*)::int                                                         as tasks,
       count(distinct c.user_id)::int                                        as users,
       round(sum(1.0 / p.n) / max(u.users), 3)::float8                       as user_normalised_share,
       max(u.users)::int                                                     as window_users
from cells c
join per_user p on p.view = c.view and p.user_id = c.user_id
join view_users u on u.view = c.view
group by 1, 2, 3, 4
order by 1, 2, 3, 4;
