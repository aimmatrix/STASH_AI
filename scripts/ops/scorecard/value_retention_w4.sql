-- Scorecard 4b: week-4 VALUE retention — share of a sign-up cohort with a deliberate action on
-- days 22-28 after sign-up (local calendar days). READ-ONLY. Needs migrations 20261011090000 +
-- 20261011090100. Save as value_retention_w4.json.
--
-- An account counts in the denominator (eligible_w4) only once day 28 is over in its own time zone;
-- immature_w4 are accounts still inside their window. A cohort with immature_w4 > 0 is "immature".
-- The proposed decision threshold (>= 15%) applies only after >= 50 fully observed accounts.
-- retained_w4_lenient counts onboarding-batch rows too (sensitivity view; days 22-28 are far from
-- onboarding so strict and lenient normally agree).
with accts as (
    select r.user_id, r.market_detail, r.platform, coalesce(nullif(r.app_version, ''), 'unknown') as build,
           r.account_confidence, r.tz_effective, r.auth_created_at,
           (r.auth_created_at at time zone r.tz_effective)::date as signup_date,
           date_trunc('week', r.auth_created_at at time zone r.tz_effective)::date as cohort_week,
           (now() at time zone r.tz_effective)::date as today_local
    from analytics.real_accounts r
    where r.auth_created_at >= date_trunc('week', now()) - interval '24 weeks'
),
acts as (
    select a.user_id,
           ((m.action_at at time zone a.tz_effective)::date - a.signup_date) as day_index,
           m.counts_strict
    from accts a
    join analytics.money_action_candidates m on m.user_id = a.user_id
    where m.counts_lenient and m.action_at >= a.auth_created_at
),
per as (
    select a.*,
           (a.today_local > a.signup_date + 28) as closed_w4,
           exists (select 1 from acts x where x.user_id = a.user_id and x.counts_strict
                   and x.day_index between 22 and 28) as retained_strict,
           exists (select 1 from acts x where x.user_id = a.user_id
                   and x.day_index between 22 and 28) as retained_lenient
    from accts a
)
select cohort_week::text                                  as cohort_week,
       (cohort_week + 6)::text                            as cohort_end,
       market_detail                                      as market,
       platform,
       build,
       count(*)::int                                      as signups,
       count(*) filter (where account_confidence = 'uncertain')::int as uncertain_signups,
       count(*) filter (where closed_w4)::int             as eligible_w4,
       count(*) filter (where not closed_w4)::int         as immature_w4,
       count(*) filter (where closed_w4 and retained_strict)::int  as retained_w4,
       count(*) filter (where closed_w4 and retained_lenient)::int as retained_w4_lenient
from per
group by 1, 2, 3, 4, 5
order by 1, 3, 4, 5;
