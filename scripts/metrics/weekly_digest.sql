-- Weekly digest: what students actually did in the app, straight from the
-- database. READ-ONLY, ONE statement, no parameters. Run it as-is through
-- Supabase MCP execute_sql (project inilmwnucqhxdnznlidt) and read every row.
-- PostHog answers "which screens / taps"; this answers "what did they save".
-- PostHog misses most loggers (PLAN 0.2), so trust these counts for logging.
--
-- Output: section | metric | this_week | last_week | note   (one row per
-- metric, in reading order; pct rows are 0-100; NULL = not computable).
-- Weeks are UTC calendar days: THIS WEEK = the 7 full days before today,
-- LAST WEEK = the 7 days before that. Today (partial) is never counted.
-- No user id or email is ever selected: aggregates only.
--
-- Who counts ("real users"): auth.users that are not anonymous and whose
-- profile is not is_internal (owner, QA, demo, App Review style accounts;
-- profiles.is_internal, migration 20260923100200, live). Same rule as
-- uk_activation_week1.sql and lifecycle_message_effect.sql.
--
-- Definitions reused from those two files (change them together):
--   * Real expense = the body of public.is_real_expense(): type = 'expense',
--     category not in ('Initial Setup','Adjustment','Manual Stash','Goal'),
--     not is_sample. That function is NOT live yet (checked 2026-09-29: it
--     ships with migration 20260923100450, still to apply), so the rule is
--     inlined below (`real` CTE). Once the function exists, swap the inline
--     predicate for public.is_real_expense(t.type, t.category, t.is_sample).
--   * Market ('uk' / 'other' / 'unknown') mirrors lib/market.ts marketFor():
--     a known timezone decides (the 5 UK zones -> uk), else region GB -> uk,
--     else non-GBP currency -> other, else unknown.
--   * Logged time = transactions.recorded_at, never created_at (scans
--     backdate created_at). Local days use the profile timezone (only names
--     in pg_timezone_names are used; Europe/London when unknown).
--
-- What it CANNOT tell you (be honest when reading it):
--   * Logging by route: transactions.source only holds manual /
--     statement_scan / statement_import (live CHECK constraint). Quick add,
--     voice and Atlas all write 'manual', so they cannot be split here.
--     Voice / Atlas use shows up under AI usage (whisper_stt, atlas_chat).
--   * Pro / paying / trial: DELIBERATELY OMITTED. Payers come from
--     RevenueCat only. profiles.is_pro / subscription_* and the stash_pro
--     rows in recurring_payments reflect the promo, not payers (project
--     memory: never count payers from the DB). Read RevenueCat instead.
--   * Budgets over time: category_budgets has no created_at, so it is a
--     running total (current people with budgets), not "created this week".
--   * Opens / clicks: lifecycle_messages.provider_message_id is NULL on
--     almost every row (3 of 1155 on 2026-09-29), so email opens/clicks read
--     0 until the email functions are redeployed (the resend-webhook joins
--     on that id). Push "opens" are taps and live in PostHog only
--     (`lifecycle_push_tapped`). Do not read opened = 0 as "nobody opened".
--   * "logged within 48h" is only counted for messages already 48h old (the
--     "eligible" figure in the note); it is not causal.

with b as (select date_trunc('day', now()) as d),
-- Real users, with market and a safe timezone.
u as (
  select au.id, au.created_at, coalesce(z.tz_ok, 'Europe/London') as tz,
    case when g.tz in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk'
         when g.tz is not null then 'other'
         when g.region = 'GB' then 'uk' when g.region is not null then 'other'
         when g.currency is not null and g.currency <> 'GBP' then 'other' else 'unknown' end as market
  from auth.users au
  join public.profiles p on p.id = au.id
  cross join lateral (select nullif(btrim(p.timezone), '') as tz,
                             nullif(upper(btrim(p.region_code)), '') as region,
                             nullif(upper(btrim(p.currency_code)), '') as currency) g
  cross join lateral (select case when exists (select 1 from pg_timezone_names n where n.name = g.tz)
                                  then g.tz end as tz_ok) z
  where not coalesce(au.is_anonymous, false) and not p.is_internal),
-- Every real expense ever by a real user; wk = which week it falls in.
real as (
  select t.user_id, t.recorded_at, t.source, u.tz, u.market,
    case when t.recorded_at >= b.d - interval '7 days'  and t.recorded_at < b.d                         then 'this'
         when t.recorded_at >= b.d - interval '14 days' and t.recorded_at < b.d - interval '7 days'     then 'last'
         when t.recorded_at >= b.d - interval '21 days' and t.recorded_at < b.d - interval '14 days'    then 'prev' end as wk
  from public.transactions t join u on u.id = t.user_id cross join b
  where t.type = 'expense'
    and coalesce(t.category, '') not in ('Initial Setup', 'Adjustment', 'Manual Stash', 'Goal')
    and not coalesce(t.is_sample, false)),
-- Per-user first real expense (dormant metric) and per-week presence (retention).
per_user_real as (
  select user_id, min(recorded_at) as first_real,
         bool_or(wk = 'prev') as in_prev, bool_or(wk = 'last') as in_last, bool_or(wk = 'this') as in_this
  from real group by user_id),

-- 1. Sign-ups and activation. sw = sign-up week; cohort = sign-ups whose first
--    7 days are complete (7-14 days ago -> this_week col, 14-21 -> last_week).
su as (
  select u.id, u.market, u.tz, u.created_at,
    case when u.created_at >= b.d - interval '7 days'  and u.created_at < b.d                      then 'this'
         when u.created_at >= b.d - interval '14 days' and u.created_at < b.d - interval '7 days'  then 'last' end as sw,
    case when u.created_at >= b.d - interval '14 days' and u.created_at < b.d - interval '7 days'  then 'this'
         when u.created_at >= b.d - interval '21 days' and u.created_at < b.d - interval '14 days' then 'last' end as cw
  from u cross join b),
su_flags as (
  select s.*,
    exists (select 1 from real r where r.user_id = s.id
            and (r.recorded_at at time zone s.tz)::date = (s.created_at at time zone s.tz)::date) as day0,
    (select count(distinct (r.recorded_at at time zone s.tz)::date) from real r
      where r.user_id = s.id
        and (r.recorded_at at time zone s.tz)::date - (s.created_at at time zone s.tz)::date between 0 and 6) as w1_days
  from su s where s.sw is not null or s.cw is not null),
r1 as (
  select 10 ord, '1 Sign-ups' section, 'signups_all' metric,
    count(*) filter (where sw='this')::numeric a, count(*) filter (where sw='last')::numeric l, null::text note from su_flags
  union all select 11, '1 Sign-ups', 'signups_uk',
    count(*) filter (where sw='this' and market='uk'), count(*) filter (where sw='last' and market='uk'), 'market rule: timezone, else region GB' from su_flags
  union all select 12, '1 Sign-ups', 'day0_logged_real_expense_all',
    count(*) filter (where sw='this' and day0), count(*) filter (where sw='last' and day0), 'people among that week''s sign-ups who logged on their sign-up day' from su_flags
  union all select 13, '1 Sign-ups', 'pct_day0_logged_all',
    round(100.0*count(*) filter (where sw='this' and day0)/nullif(count(*) filter (where sw='this'),0),1),
    round(100.0*count(*) filter (where sw='last' and day0)/nullif(count(*) filter (where sw='last'),0),1), 'percent' from su_flags
  union all select 14, '1 Sign-ups', 'pct_day0_logged_uk',
    round(100.0*count(*) filter (where sw='this' and market='uk' and day0)/nullif(count(*) filter (where sw='this' and market='uk'),0),1),
    round(100.0*count(*) filter (where sw='last' and market='uk' and day0)/nullif(count(*) filter (where sw='last' and market='uk'),0),1), 'percent' from su_flags
  union all select 15, '1 Sign-ups', 'w1_cohort_all',
    count(*) filter (where cw='this'), count(*) filter (where cw='last'),
    'NORTH STAR cohort: sign-ups 7-14 days ago (this_week col) / 14-21 days ago (last_week col), full first week elapsed' from su_flags
  union all select 16, '1 Sign-ups', 'w1_cohort_logged_2plus_days_all',
    count(*) filter (where cw='this' and w1_days>=2), count(*) filter (where cw='last' and w1_days>=2), 'real expenses on 2+ distinct local days in days 0-6' from su_flags
  union all select 17, '1 Sign-ups', 'pct_w1_2plus_all',
    round(100.0*count(*) filter (where cw='this' and w1_days>=2)/nullif(count(*) filter (where cw='this'),0),1),
    round(100.0*count(*) filter (where cw='last' and w1_days>=2)/nullif(count(*) filter (where cw='last'),0),1), 'percent (north star)' from su_flags
  union all select 18, '1 Sign-ups', 'w1_cohort_uk',
    count(*) filter (where cw='this' and market='uk'), count(*) filter (where cw='last' and market='uk'), null from su_flags
  union all select 19, '1 Sign-ups', 'w1_cohort_logged_2plus_days_uk',
    count(*) filter (where cw='this' and market='uk' and w1_days>=2), count(*) filter (where cw='last' and market='uk' and w1_days>=2), null from su_flags
  union all select 20, '1 Sign-ups', 'pct_w1_2plus_uk',
    round(100.0*count(*) filter (where cw='this' and market='uk' and w1_days>=2)/nullif(count(*) filter (where cw='this' and market='uk'),0),1),
    round(100.0*count(*) filter (where cw='last' and market='uk' and w1_days>=2)/nullif(count(*) filter (where cw='last' and market='uk'),0),1), 'percent (north star, UK)' from su_flags),

-- 2. Logging: people, volume, route (source).
r2 as (
  select 30 ord, '2 Logging' section, 'logging_people_all (WAU)' metric,
    count(distinct user_id) filter (where wk='this')::numeric a, count(distinct user_id) filter (where wk='last')::numeric l,
    'people with >=1 real expense recorded in the week' note from real
  union all select 31, '2 Logging', 'logging_people_uk',
    count(distinct user_id) filter (where wk='this' and market='uk'), count(distinct user_id) filter (where wk='last' and market='uk'), null from real
  union all select 32, '2 Logging', 'real_expenses',
    count(*) filter (where wk='this'), count(*) filter (where wk='last'), null from real
  union all select 33, '2 Logging', 'expenses_per_logger',
    round(count(*) filter (where wk='this')::numeric/nullif(count(distinct user_id) filter (where wk='this'),0),2),
    round(count(*) filter (where wk='last')::numeric/nullif(count(distinct user_id) filter (where wk='last'),0),2), null from real
  union all select 34, '2 Logging', 'balance_checkin_people',
    (select count(distinct t.user_id) from public.transactions t join u on u.id=t.user_id cross join b
      where t.merchant='Balance check-in' and not coalesce(t.is_sample,false)
        and t.recorded_at >= b.d - interval '7 days' and t.recorded_at < b.d),
    (select count(distinct t.user_id) from public.transactions t join u on u.id=t.user_id cross join b
      where t.merchant='Balance check-in' and not coalesce(t.is_sample,false)
        and t.recorded_at >= b.d - interval '14 days' and t.recorded_at < b.d - interval '7 days'),
    'the daily balance check-in habit (not a real expense, counted separately)'
  union all select 35 + row_number() over (order by source), '2 Logging', 'expenses_via_source=' || source,
    count(*) filter (where wk='this'), count(*) filter (where wk='last'),
    'people this/last: ' || count(distinct user_id) filter (where wk='this') || '/' || count(distinct user_id) filter (where wk='last')
      || case when source='manual' then ' (quick add + voice + Atlas all write manual)' when source='statement_scan' then ' (screenshot / statement scanner)'
              when source='statement_import' then ' (bank import)' else '' end
  from real where wk in ('this','last') group by source),

-- 3. AI usage by action (real users only).
ai as (
  select a.user_id, a.action, a.ok,
    case when a.created_at >= b.d - interval '7 days'  and a.created_at < b.d                     then 'this'
         when a.created_at >= b.d - interval '14 days' and a.created_at < b.d - interval '7 days' then 'last' end as wk
  from public.ai_calls a join u on u.id = a.user_id cross join b),
ai_by_action as (
  select action, count(*) filter (where wk='this') as tw, count(*) filter (where wk='last') as lw,
         count(distinct user_id) filter (where wk='this') as tp, count(distinct user_id) filter (where wk='last') as lp,
         row_number() over (order by count(*) desc, action) as rn
  from ai where wk is not null group by action),
r3 as (
  select 50 ord, '3 AI usage' section, 'ai_calls_total' metric,
    count(*) filter (where wk='this')::numeric a, count(*) filter (where wk='last')::numeric l, null::text note from ai
  union all select 51, '3 AI usage', 'ai_people_total',
    count(distinct user_id) filter (where wk='this'), count(distinct user_id) filter (where wk='last'), null from ai
  union all select 52, '3 AI usage', 'ai_calls_failed',
    count(*) filter (where wk='this' and not coalesce(ok,true)), count(*) filter (where wk='last' and not coalesce(ok,true)), 'ok = false' from ai
  union all select 60 + rn, '3 AI usage', 'ai:' || action, tw, lw, 'people this/last: ' || tp || '/' || lp
  from ai_by_action where rn <= 10),

-- 4. Things people saved (rows created in the week).
saved as (
  select 'goals' kind, user_id, created_at from public.goals
  union all select 'pots', user_id, created_at from public.pots
  union all select 'shopping_lists', user_id, created_at from public.shopping_lists
  union all select 'split_bills', creator_id, created_at from public.split_bills
  -- source 'stash_pro' rows are the Pro plan mirror, not something the user saved.
  union all select 'recurring_payments', user_id, created_at from public.recurring_payments where coalesce(source,'') <> 'stash_pro'),
saved_w as (
  select s.kind, s.user_id,
    case when s.created_at >= b.d - interval '7 days'  and s.created_at < b.d                     then 'this'
         when s.created_at >= b.d - interval '14 days' and s.created_at < b.d - interval '7 days' then 'last' end as wk
  from saved s join u on u.id = s.user_id cross join b),
r4 as (
  select 80 + row_number() over (order by kind) ord, '4 Saved things' section, kind || '_created' metric,
    count(*) filter (where wk='this')::numeric a, count(*) filter (where wk='last')::numeric l,
    'people this/last: ' || count(distinct user_id) filter (where wk='this') || '/' || count(distinct user_id) filter (where wk='last') note
  from saved_w where wk is not null group by kind
  union all select 90, '4 Saved things', 'people_with_a_category_budget_now',
    (select count(distinct cb.user_id) from public.category_budgets cb join u on u.id = cb.user_id), null,
    'running total, no created_at to say when; last_week not available'),

-- 5. Retention proxy: of last week's loggers, how many logged again this week.
r5 as (
  select 100 ord, '5 Retention' section, 'prior_week_loggers' metric,
    count(*) filter (where in_last)::numeric a, count(*) filter (where in_prev)::numeric l,
    'this_week col = people who logged last week; last_week col = people who logged the week before' note from per_user_real
  union all select 101, '5 Retention', 'logged_again_next_week',
    count(*) filter (where in_last and in_this), count(*) filter (where in_prev and in_last), null from per_user_real
  union all select 102, '5 Retention', 'pct_logged_again',
    round(100.0*count(*) filter (where in_last and in_this)/nullif(count(*) filter (where in_last),0),1),
    round(100.0*count(*) filter (where in_prev and in_last)/nullif(count(*) filter (where in_prev),0),1), 'percent (small numbers: treat as a signal, not a rate)' from per_user_real),

-- 6. Email + push sent in the week (lifecycle_messages), with 48h effect.
msgs as (
  select m.user_id, m.touch_key, m.channel, m.sent_at, m.opened_at, m.clicked_at,
    case when m.sent_at >= b.d - interval '7 days'  and m.sent_at < b.d                     then 'this'
         when m.sent_at >= b.d - interval '14 days' and m.sent_at < b.d - interval '7 days' then 'last' end as wk,
    (m.sent_at <= now() - interval '48 hours') as eligible,
    exists (select 1 from real r where r.user_id = m.user_id
            and r.recorded_at >= m.sent_at and r.recorded_at < m.sent_at + interval '48 hours') as logged_48h
  from public.lifecycle_messages m join u on u.id = m.user_id cross join b
  -- Friend requests are one row per request, not a lifecycle touch; an email
  -- row with email_class NULL was claimed but never sent (see the effect file).
  where m.touch_key not like 'friend_request:%' and (m.channel = 'push' or m.email_class is not null)),
msgs_w as (select * from msgs where wk is not null),
by_touch as (
  select touch_key, channel,
    count(*) filter (where wk='this') tw, count(*) filter (where wk='last') lw,
    count(clicked_at) filter (where wk='this') tc, count(clicked_at) filter (where wk='last') lc,
    count(opened_at) filter (where wk='this') topen, count(opened_at) filter (where wk='last') lopen,
    count(*) filter (where wk='this' and logged_48h and eligible) tlog, count(*) filter (where wk='this' and eligible) telig,
    count(*) filter (where wk='last' and logged_48h and eligible) llog, count(*) filter (where wk='last' and eligible) lelig,
    row_number() over (order by count(*) desc, touch_key, channel) rn
  from msgs_w group by touch_key, channel),
r6 as (
  select 110 + row_number() over (order by channel) ord, '6 Email/push' section, channel || '_sent_total' metric,
    count(*) filter (where wk='this')::numeric a, count(*) filter (where wk='last')::numeric l,
    'clicked ' || count(clicked_at) filter (where wk='this') || '/' || count(clicked_at) filter (where wk='last')
      || ', opened ' || count(opened_at) filter (where wk='this') || '/' || count(opened_at) filter (where wk='last')
      || ' (this/last; provider_message_id mostly NULL, so 0 is not real). logged<=48h: '
      || count(*) filter (where wk='this' and logged_48h and eligible) || ' of ' || count(*) filter (where wk='this' and eligible)
      || ' eligible (this), ' || count(*) filter (where wk='last' and logged_48h and eligible) || ' of ' || count(*) filter (where wk='last' and eligible) || ' (last)' note
  from msgs_w group by channel
  union all select 120 + rn, '6 Email/push', 'touch:' || touch_key || ' (' || channel || ')', tw, lw,
    'clicked ' || tc || '/' || lc || ', opened ' || topen || '/' || lopen || ', logged<=48h ' || tlog || ' of ' || telig
      || ' eligible (this), ' || llog || ' of ' || lelig || ' (last)'
  from by_touch where rn <= 10),

-- 8. Dormant pool: created 14-60 days ago, never logged a real expense.
--    last_week col repeats the same test as of a week earlier.
dorm as (
  select u.market,
    (u.created_at >= b.d - interval '60 days' and u.created_at <= b.d - interval '14 days') as in_this_win,
    (u.created_at >= b.d - interval '67 days' and u.created_at <= b.d - interval '21 days') as in_last_win,
    (p.first_real is null or p.first_real >= b.d) as never_now,
    (p.first_real is null or p.first_real >= b.d - interval '7 days') as never_prev
  from u cross join b left join per_user_real p on p.user_id = u.id),
r8 as (
  select 140 ord, '8 Dormant' section, 'accounts_14_60_days_old' metric,
    count(*) filter (where in_this_win)::numeric a, count(*) filter (where in_last_win)::numeric l,
    'this_week col = created 14-60 days ago; last_week col = same window shifted 7 days back' note from dorm
  union all select 141, '8 Dormant', 'never_logged_a_real_expense',
    count(*) filter (where in_this_win and never_now), count(*) filter (where in_last_win and never_prev), 'the never-activated pool' from dorm
  union all select 142, '8 Dormant', 'pct_never_activated',
    round(100.0*count(*) filter (where in_this_win and never_now)/nullif(count(*) filter (where in_this_win),0),1),
    round(100.0*count(*) filter (where in_last_win and never_prev)/nullif(count(*) filter (where in_last_win),0),1), 'percent' from dorm
  union all select 143, '8 Dormant', 'never_logged_uk',
    count(*) filter (where in_this_win and never_now and market='uk'), count(*) filter (where in_last_win and never_prev and market='uk'), null from dorm),

r0 as (
  select 0 ord, '0 Window' section, 'weeks_utc' metric, null::numeric a, null::numeric l,
    'this week = ' || to_char(b.d - interval '7 days', 'YYYY-MM-DD') || ' to ' || to_char(b.d - interval '1 day', 'YYYY-MM-DD')
      || '; last week = ' || to_char(b.d - interval '14 days', 'YYYY-MM-DD') || ' to ' || to_char(b.d - interval '8 days', 'YYYY-MM-DD')
      || '; real users counted = ' || (select count(*) from u) note
  from b),
allrows as (
  select * from r0 union all select * from r1 union all select * from r2 union all select * from r3
  union all select * from r4 union all select * from r5 union all select * from r6 union all select * from r8)
select section, metric, a as this_week, l as last_week, note from allrows order by ord;
