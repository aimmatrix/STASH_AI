-- Reminder set-up (PLAN Phase 2 done-when: "70% or more of new sign-ups have a
-- reminder scheduled"). READ-ONLY. Run through Supabase MCP execute_sql
-- (project inilmwnucqhxdnznlidt).
--
-- Replace {{SINCE}} with a quoted date, e.g. '2026-09-26' (the OTA date).
--
-- NEEDS two staged migrations to be applied:
--   20260923100100_profiles_notification_state → notification_state,
--                                                 logging_reminder_minutes
--   20260923100200_profiles_is_internal        → profiles.is_internal
--
-- What counts:
--   * Real (non-anonymous), non-internal accounts that finished onboarding,
--     by market (same CASE as uk_activation_week1.sql) and sign-up day (UTC).
--   * with_reminder = profiles.logging_reminder_minutes is set. The app writes
--     it when the reminder is saved (the sign-up default or the reminder
--     screen) and re-sends it on each Home visit, so an account that has not
--     opened the app since the OTA reads as none.
--   * The permission mix is profiles.notification_state as the app last saw
--     it: 'quiet' (iOS provisional, Notification Centre only), 'full',
--     'denied', 'none', and NULL = never reported (an old app, or no launch
--     since the OTA).
--   * The reminder is local, so this says it was scheduled, not that it
--     fired. Taps: PostHog `notification_opened` with kind = logging_reminder.

select coalesce(m.market, 'all') as market,
       coalesce(m.signup_day::text, 'all') as signup_day,
       count(*) as signups,
       count(*) filter (where m.reminder_minutes is not null) as with_reminder,
       round(100.0 * count(*) filter (where m.reminder_minutes is not null) / nullif(count(*), 0), 1) as pct_with_reminder,
       count(*) filter (where m.state = 'full') as state_full,
       count(*) filter (where m.state = 'quiet') as state_quiet,
       count(*) filter (where m.state = 'denied') as state_denied,
       count(*) filter (where m.state = 'none') as state_none,
       count(*) filter (where m.state is null) as state_unreported
from (
  select (u.created_at at time zone 'UTC')::date as signup_day,
    p.logging_reminder_minutes as reminder_minutes,
    p.notification_state as state,
    case when g.tz in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk'
         when g.tz is not null then 'other'
         when g.region = 'GB' then 'uk' when g.region is not null then 'other'
         when g.currency is not null and g.currency <> 'GBP' then 'other' else 'unknown' end as market
  from auth.users u
  join public.profiles p on p.id = u.id
  cross join lateral (select nullif(btrim(p.timezone), '') as tz,
                             nullif(upper(btrim(p.region_code)), '') as region,
                             nullif(upper(btrim(p.currency_code)), '') as currency) g
  where not coalesce(u.is_anonymous, false)
    and not p.is_internal
    and p.has_completed_onboarding = true
    and u.created_at >= {{SINCE}}
) m
group by rollup(m.market, m.signup_day)
order by m.market nulls first, m.signup_day nulls first;
