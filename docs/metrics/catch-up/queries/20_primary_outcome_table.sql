-- 20 · PRIMARY OUTCOME from the durable fact table, with splits (Supabase).
-- *** RUNS ONCE public.catchup_checkins EXISTS (migration 20261104120000_catchup_checkins, not yet applied on
-- *** 2026-11-04: `select to_regclass('public.catchup_checkins')` is null today). Written against that shape.
--
-- Question    Of the people who completed a first deliberate catch-up, how many completed another on a different
--             local day within the next 14 days?
-- Source      public.catchup_checkins (one row per check-in fact: user_id, operation_id, kind, local_day, time_zone,
--             captured_at, undone_at, superseded_at) joined to analytics.real_accounts for who and what platform.
-- Completion  a row with undone_at IS NULL. kind in expense_save | reviewed_import | up_to_date | no_spend (all four
--             are deliberate; automatic imports and balance checks never write a row). A SUPERSEDED no_spend row
--             still counts: the day keeps its honest credit (only the zero-spend claim ends). An UNDONE row does not.
-- Day         local_day, the day on the person's own clock captured at the time; several rows on one day = one day.
-- Numerator   first completers with a row on a later local_day inside (first_day, first_day + 14].
-- Denominator first completers whose window is fully observed: first_day <= current_date - 15
--             (a 14-day window must close before today in every time zone, so one extra day is held back).
-- Cohort      first_day between cohort_from and cohort_to. Set both in `params`. Earlier history is not "first" if the
--             table pre-dates the feature flag, so start cohort_from at the flag-on date.
-- Exclusions  real users: not anonymous, not is_internal, not the demo persona, not the internal email rule, not an
--             @stashai.app email, not id prefix 647b28e0 (same rule as 00_population_ids.sql).
-- Splits      overall, platform, app_version (profiles.app_version = the person's LATEST version, not the build they
--             completed on: use the PostHog split in 23_ for that), market, first_kind. Cadence is not stored in the
--             table: see 23_splits_hogql.hogql.  `size_label` = 'tiny' when the group has < 10 first completers.
-- Not here    "first completion / all eligible exposed" and "repeat / all exposed": exposure only exists in PostHog
--             (catchup_shown), so those two come from 22_primary_outcome_hogql.hogql. Reconcile the two sources with
--             25_delivery_health: first_completers here vs there should agree to within unsynced local_queued rows.
with params as (
  select date '2026-11-04' as cohort_from, current_date as cohort_to
),
pop as (
  select a.user_id, coalesce(a.platform, 'unknown') as platform,
         coalesce(a.app_version, 'unknown') as app_version, a.market
  from analytics.real_accounts a
  join auth.users u on u.id = a.user_id
  where not a.is_anonymous and not a.is_internal and not a.is_demo_persona
    and not a.email_matches_internal_rule
    and lower(coalesce(u.email, '')) not like '%@stashai.app'
    and a.user_id::text not like '647b28e0%'
),
checkins as (
  select c.user_id, c.kind, c.local_day
  from public.catchup_checkins c
  join pop on pop.user_id = c.user_id
  where c.undone_at is null
),
firsts as (
  select user_id, min(local_day) as first_day from checkins group by 1
),
first_kind as (
  -- The kind of the first day's earliest-captured row; kinds on the same day are ranked by name for a stable pick.
  select f.user_id, min(c.kind) as first_kind
  from firsts f join checkins c on c.user_id = f.user_id and c.local_day = f.first_day
  group by 1
),
flagged as (
  select f.user_id, f.first_day, fk.first_kind,
         exists (select 1 from checkins c
                 where c.user_id = f.user_id and c.local_day > f.first_day and c.local_day <= f.first_day + 14) as repeated_14d
  from firsts f join first_kind fk using (user_id)
),
cohort as (
  select fl.*, pop.platform, pop.app_version, pop.market
  from flagged fl join pop using (user_id), params
  where fl.first_day between params.cohort_from and params.cohort_to
),
expanded as (
  select 'overall'::text as dimension, 'all'::text as value, first_day, repeated_14d from cohort
  union all
  select d.dimension, d.value, c.first_day, c.repeated_14d
  from cohort c,
  lateral (values ('platform', c.platform), ('app_version', c.app_version), ('market', c.market), ('first_kind', c.first_kind)) as d(dimension, value)
)
select dimension, value,
  count(*)                                                     as first_completers,
  count(*) filter (where first_day <= current_date - 15)       as full_window,
  count(*) filter (where first_day <= current_date - 15 and repeated_14d) as repeated_within_14d,
  count(*) filter (where first_day > current_date - 15)        as immature,
  case when count(*) < 10 then 'tiny' else 'ok' end            as size_label
from expanded
group by dimension, value
order by (dimension <> 'overall'), dimension, value
