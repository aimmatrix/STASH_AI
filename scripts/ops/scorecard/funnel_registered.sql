-- Scorecard 2: REGISTERED funnel — sign-up cohort -> first value within 7 days -> first-week
-- repetition (>= 2 local-calendar days with a deliberate action in days 0-6). READ-ONLY.
-- Needs migrations 20261010152745 + 20261010152821. Save as funnel_registered.json.
--
-- Definitions: docs/metrics/definitions.md. Day index = local date of the action minus the local
-- date of sign-up, in the account's profile time zone (UTC when unknown), so day 0 is the day
-- they signed up and days 0-6 are seven calendar days (DST-safe: date arithmetic, no ms).
--   first_value_7d        strict: a deliberate, persisted money action (analytics.money_actions)
--   first_value_7d_lenient strict + rows written inside the onboarding batch (sensitivity view)
--   repeat_2days_7d       >= 2 distinct local days with a strict action in days 0-6
-- Maturity: an account counts in a denominator (eligible_7d) only once its own 7 days are over;
-- immature_7d are accounts still inside the window. A cohort with immature_7d > 0 is "immature":
-- never read it as a failure. Rows are split by market (label, not filter), platform and build so
-- the renderer can roll them up; build = profiles.app_version ('unknown' when never written).
with accts as (
    select r.user_id, r.market_detail, r.platform, coalesce(nullif(r.app_version, ''), 'unknown') as build,
           r.account_confidence, r.tz_effective, r.auth_created_at,
           (r.auth_created_at at time zone r.tz_effective)::date as signup_date,
           date_trunc('week', r.auth_created_at at time zone r.tz_effective)::date as cohort_week,
           (now() at time zone r.tz_effective)::date as today_local
    from analytics.real_accounts r
    where r.auth_created_at >= date_trunc('week', now()) - interval '11 weeks'
),
acts as (
    select a.user_id,
           ((m.action_at at time zone a.tz_effective)::date - a.signup_date) as day_index,
           m.action_local_date, m.counts_strict
    from accts a
    join analytics.money_action_candidates m on m.user_id = a.user_id
    where m.counts_lenient and m.action_at >= a.auth_created_at
),
per as (
    select a.*,
           (a.today_local >= a.signup_date + 7) as closed_7d,
           (select count(distinct x.action_local_date) from acts x
             where x.user_id = a.user_id and x.counts_strict and x.day_index between 0 and 6) as days7_strict,
           (select count(distinct x.action_local_date) from acts x
             where x.user_id = a.user_id and x.day_index between 0 and 6) as days7_lenient
    from accts a
)
select cohort_week::text                                  as cohort_week,
       (cohort_week + 6)::text                            as cohort_end,
       market_detail                                      as market,
       platform,
       build,
       count(*)::int                                      as signups,
       count(*) filter (where account_confidence = 'uncertain')::int as uncertain_signups,
       count(*) filter (where closed_7d)::int             as eligible_7d,
       count(*) filter (where not closed_7d)::int         as immature_7d,
       count(*) filter (where closed_7d and days7_strict >= 1)::int  as first_value_7d,
       count(*) filter (where closed_7d and days7_lenient >= 1)::int as first_value_7d_lenient,
       count(*) filter (where closed_7d and days7_strict >= 2)::int  as repeat_2days_7d,
       count(*) filter (where closed_7d and days7_lenient >= 2)::int as repeat_2days_7d_lenient
from per
group by 1, 2, 3, 4, 5
order by 1, 3, 4, 5;
