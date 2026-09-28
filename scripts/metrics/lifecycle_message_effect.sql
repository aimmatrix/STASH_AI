-- Lifecycle message effect (PLAN Phase 3 / Phase 0.4): for each message, how
-- many went out, how many were opened or clicked, and how many recipients
-- logged a real expense within 48 hours of it. READ-ONLY. Run through Supabase
-- MCP execute_sql (project inilmwnucqhxdnznlidt).
--
-- Replace {{SINCE}} with a quoted date, e.g. '2026-09-27' (the lifecycle-push
-- deploy). Only messages at least 48 hours old count, so every row has had its
-- full window.
--
-- NEEDS three staged migrations to be applied:
--   20260923100200_profiles_is_internal                → profiles.is_internal
--   20260923100400_lifecycle_messages_email_class      → email_class, opened_at, clicked_at
--   20260923100450_lifecycle_activation_real_expense   → public.is_real_expense()
--
-- What counts:
--   * One row per (user, touch_key, channel) in public.lifecycle_messages:
--     lifecycle-push pushes and emails, the adhoc campaigns (e.g. the 9 Oct
--     adhoc:no_expense_backlog:2026-10), and the other email senders.
--   * A push row is kept only when Expo accepted at least one ticket, so it is
--     a send. An email row with email_class NULL is a lifecycle claim kept
--     although nothing went out (suppressed, opted out, unconfirmed): left out.
--   * opened needs Resend open tracking (the pixel, D9: clicks only is the
--     recommendation), so expect 0 there unless it was turned on. It is
--     email-only: a push "open" is a tap, and taps are only in PostHog. Read
--     PostHog `lifecycle_push_tapped` broken down by `touch` (Trends, unique
--     users, the same dates) next to the push rows here (PLAN Phase 3's
--     "opened" for pushes).
--   * logged_48h = a real expense with recorded_at in [sent_at, sent_at + 48h).
--     recorded_at, never created_at: scans backdate created_at. Not causal:
--     read each touch against its own audience. The no_expense touches (d1_log,
--     email_d3_no_log, the backlog email) go to people who had logged nothing,
--     so any log after them is a first log.
--   * Market mirrors lib/market.ts (same CASE as uk_activation_week1.sql).
--   * The local 8:30pm reminder is scheduled on the device and is not in this
--     table. Its only signal is PostHog `notification_opened` with
--     kind = 'logging_reminder' (destination 'scanner' or 'quick_add', see
--     lib/notificationTap.ts); PostHog misses most loggers (PLAN 0.2), so read
--     it as taps, not logs.

with msgs as (
  select m.user_id, m.touch_key, m.channel, m.sent_at, m.opened_at, m.clicked_at,
    case when g.tz in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk'
         when g.tz is not null then 'other'
         when g.region = 'GB' then 'uk' when g.region is not null then 'other'
         when g.currency is not null and g.currency <> 'GBP' then 'other' else 'unknown' end as market
  from public.lifecycle_messages m
  join public.profiles p on p.id = m.user_id
  cross join lateral (select nullif(btrim(p.timezone), '') as tz,
                             nullif(upper(btrim(p.region_code)), '') as region,
                             nullif(upper(btrim(p.currency_code)), '') as currency) g
  where m.sent_at >= {{SINCE}}
    and m.sent_at < now() - interval '48 hours'
    and not p.is_internal
    -- Friend requests and their reminders (friend_request:<id>[:reminder]) are
    -- one row per request, not a lifecycle touch; "logged in 48h" means
    -- nothing for them. scripts/metrics/friend_request_home_card.sql reads them.
    and m.touch_key not like 'friend_request:%'
    and (m.channel = 'push' or m.email_class is not null)),
effect as (
  select msgs.*,
    exists (
      select 1 from public.transactions t
      where t.user_id = msgs.user_id
        and public.is_real_expense(t.type, t.category, t.is_sample)
        and t.recorded_at >= msgs.sent_at
        and t.recorded_at < msgs.sent_at + interval '48 hours'
    ) as logged_48h
  from msgs)
select touch_key, channel, market,
       count(*) as sent,
       count(opened_at) as opened,
       count(clicked_at) as clicked,
       count(*) filter (where logged_48h) as logged_48h,
       round(100.0 * count(clicked_at) / nullif(count(*), 0), 1) as pct_clicked,
       round(100.0 * count(*) filter (where logged_48h) / nullif(count(*), 0), 1) as pct_logged_48h
from effect
group by rollup(touch_key, channel, market)
having touch_key is not null
order by touch_key, channel nulls first, market nulls first;
