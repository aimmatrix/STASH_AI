-- 26 · Primary outcome, BASELINE proxy from the money ledger (Supabase, runs now).
-- Same question as 20_ but before any catch-up fact exists: "a first deliberate spending record, then another on a
-- different local day within 14 days".
--
-- Source      analytics.money_actions (migration 20261010152821) joined to analytics.real_accounts.
-- Completion  money_actions with action_kind 'money_out' (a typed / voice / Atlas expense) or 'scan_import' (a reviewed
--             screenshot or statement). counts_strict already removes: sample rows, setup/starting balance, auto-billed
--             subscriptions, split ledger rows, auto payday income, goal refunds, bank-sync rows and onboarding entries.
--             Balance check-ins, goal moves, pot moves and income are NOT completions. There is no no_spend /
--             up_to_date before the catch-up flow. A proxy: some money_out rows can still be non-deliberate.
-- Day         action_local_date = recorded_at in the account's profile time zone (the insert clock, never the
--             user-facing backdated created_at). recorded_at is reliable only from 2026-08-18; older rows were
--             back-filled from created_at, so `since_2026-08-18` is the cleaner scope and `all_history` the longer one.
-- Numerator   first completers with an action on a later local day inside (first_day, first_day + 14].
-- Denominator first completers with first_day <= current_date - 15.
-- Exclusions  as 00_population_ids.sql. Platform is profiles.platform (null = 'unknown').
-- Window      all rows to date; no cohort restriction beyond `scope`.
-- Small n     every row is tiny (< 10 in all but the overall rows): counts, not rates.
with pop as (
  select a.user_id, coalesce(a.platform, 'unknown') as platform
  from analytics.real_accounts a
  join auth.users u on u.id = a.user_id
  where not a.is_anonymous and not a.is_internal and not a.is_demo_persona
    and not a.email_matches_internal_rule
    and lower(coalesce(u.email, '')) not like '%@stashai.app'
    and a.user_id::text not like '647b28e0%'
),
acts as (
  select m.user_id, m.action_local_date as d
  from analytics.money_actions m join pop p on p.user_id = m.user_id
  where m.action_kind in ('money_out', 'scan_import')
),
firsts as (select user_id, min(d) as first_day from acts group by 1),
flag as (
  select f.user_id, f.first_day,
         exists (select 1 from acts a where a.user_id = f.user_id and a.d > f.first_day and a.d <= f.first_day + 14) as repeated
  from firsts f
),
scoped as (
  select 'all_history'::text as scope, f.user_id, f.first_day, f.repeated, p.platform from flag f join pop p using (user_id)
  union all
  select 'since_2026-08-18', f.user_id, f.first_day, f.repeated, p.platform from flag f join pop p using (user_id)
  where f.first_day >= date '2026-08-18'
)
select scope, coalesce(platform, 'all') as platform,
       count(*)                                                                as first_completers,
       count(*) filter (where first_day <= current_date - 15)                  as full_window,
       count(*) filter (where first_day <= current_date - 15 and repeated)     as repeated_within_14d,
       count(*) filter (where first_day > current_date - 15)                   as immature
from scoped
group by scope, rollup (platform)
order by scope, platform nulls first
