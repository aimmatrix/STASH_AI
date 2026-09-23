-- UK activation, week 1: of the people who signed up, how many logged a real
-- expense on day 0, and how many logged on 2+ distinct local days in their
-- first 7 days (days 0–6). READ-ONLY. Run through Supabase MCP execute_sql
-- (project inilmwnucqhxdnznlidt), one statement at a time (three statements).
--
-- Replace {{SINCE}} with a quoted date, e.g. '2026-04-15'. Only sign-ups at
-- least 7 days old count, so every row has had its full first week.
--
-- NEEDS two staged migrations to be applied:
--   20260923100200_profiles_is_internal        → profiles.is_internal
--   20260923100450_lifecycle_activation_real_expense → public.is_real_expense()
-- is_internal is seeded by that migration and kept current by its trigger for
-- accounts whose email matches the internal rule. A test account with any other
-- address (or none) counts as a real sign-up until it is flagged by hand (see
-- scripts/posthog/README.md, run order).
-- BASELINE RUN before they are applied: make two swaps in BOTH statements.
--   1. `and not p.is_internal` → the internal-account rule:
--        and not (
--          lower(coalesce(u.email,'')) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
--          or lower(coalesce(u.email,'')) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
--          or lower(coalesce(u.email,'')) ~ '@(stashai|astraai)\.co\.uk$'
--          or u.id in ('73d332d3-fa1c-4d4a-a58a-245857dde35a','9dd6c1e2-a756-40f2-9029-095690f49cf9',
--                      '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd','742ac0fd-0d94-43b5-8c7d-52c95d5515ed',
--                      '8f74438b-8b92-4635-b293-00e6943c8225'))
--   2. `public.is_real_expense(t.type, t.category, t.is_sample)` → the inline predicate:
--        t.type = 'expense' and coalesce(t.category,'') not in ('Initial Setup','Adjustment','Manual Stash','Goal')
--          and not coalesce(t.is_sample,false)
--
-- EXPECTED BASELINE (inline variant, {{SINCE}} = '2026-04-15'):
-- BUILD_SPEC W8 quoted market 'uk' (strict: UK timezone, else region GB) as
-- 27 sign-ups, 1 with 2+ days in week 1 = 3.7%. Re-run live on 2026-09-23
-- through MCP, both statements: 'uk' → 26 sign-ups (16 by UK timezone + 10 by
-- region GB with no timezone), 1 day-0 logger, 1 with 2+ days = 3.8%, all
-- organic. All markets: 251 / 5 / 3 = 1.2%. The one-account gap is in the
-- denominator only (the full internal rule removes 4 UK accounts; 2 of them
-- only by id). Statement 2 returns 96 rows that sum to the same totals; the
-- last full-week sign-up day was 2026-09-06.
-- No rule reproduces 27 (re-checked read-only 2026-09-23, UK sign-ups only):
-- no internal rule 30, the PostHog email rule alone (INTERNAL_EMAIL_REGEX) 28,
-- the full rule above 26. The full rule is what `not p.is_internal` means once
-- the migration's seed has run, so compare later reads (e.g. 13 Oct) against
-- 26 / 1 / 3.8%, not the spec's 27 / 3.7%.
--
-- Definitions (BUILD_SPEC §1):
--   * Market mirrors lib/market.ts marketFor(): a known timezone decides (the 5
--     UK zones → 'uk', any other → 'other'); else region GB → 'uk', any other
--     region → 'other'; else a currency other than GBP → 'other'; else
--     'unknown'. Blank counts as missing; GBP alone never means UK. Change both
--     together.
--   * Source: a creator promo redemption → 'creator'; else a referral
--     (profiles.referred_by or a referral_redemptions row) → 'referral'; else
--     'organic'. Statement 3 splits 'creator' by the code redeemed
--     (creator_promo_codes.code), so a per-university or per-society code
--     (the runbook's D6 fallback, e.g. UCL1) reads on its own.
--   * Day index uses recorded_at, never created_at: scans backdate created_at.
--     Local days use the profile timezone, Europe/London when unknown. Only a
--     name Postgres recognises (pg_timezone_names) is used for the local day:
--     clients can write profiles.timezone (checked only for length), and one
--     unknown name would make `at time zone` fail the whole statement. The
--     market CASE still reads the raw trimmed value, as lib/market.ts does.

-- 1. Headline: by market and source, with rollup totals (NULL = all).
with signups as (
  select u.id, u.created_at, coalesce(z.tz_ok, 'Europe/London') as tz,
    case when g.tz in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk'
         when g.tz is not null then 'other'
         when g.region = 'GB' then 'uk' when g.region is not null then 'other'
         when g.currency is not null and g.currency <> 'GBP' then 'other' else 'unknown' end as market,
    case when exists (select 1 from public.creator_promo_redemptions r where r.user_id = u.id) then 'creator'
         when p.referred_by is not null or exists (select 1 from public.referral_redemptions rr where rr.referee_id = u.id) then 'referral'
         else 'organic' end as source
  from auth.users u
  join public.profiles p on p.id = u.id
  cross join lateral (select nullif(btrim(p.timezone), '') as tz,
                             nullif(upper(btrim(p.region_code)), '') as region,
                             nullif(upper(btrim(p.currency_code)), '') as currency) g
  cross join lateral (select case when exists (select 1 from pg_timezone_names n where n.name = g.tz)
                                  then g.tz end as tz_ok) z
  where not coalesce(u.is_anonymous, false)
    and not p.is_internal
    and u.created_at >= {{SINCE}} and u.created_at < now() - interval '7 days'),
logs as (
  select s.id, (t.recorded_at at time zone s.tz)::date as local_day,
         (t.recorded_at at time zone s.tz)::date - (s.created_at at time zone s.tz)::date as day_index
  from signups s join public.transactions t on t.user_id = s.id
  where public.is_real_expense(t.type, t.category, t.is_sample)),
per_user as (
  select s.id, s.market, s.source, coalesce(bool_or(l.day_index = 0), false) as day0,
         count(distinct l.local_day) filter (where l.day_index between 0 and 6) as w1_days
  from signups s left join logs l on l.id = s.id group by 1, 2, 3)
select market, source, count(*) as signups, count(*) filter (where day0) as day0_loggers,
       count(*) filter (where w1_days >= 2) as w1_2plus,
       round(100.0 * count(*) filter (where w1_days >= 2) / nullif(count(*), 0), 1) as pct_w1_2plus
from per_user group by rollup(market, source) order by 1 nulls first, 2 nulls first;

-- 2. Daily chart: the same measures by sign-up local date and market.
with signups as (
  select u.id, u.created_at, coalesce(z.tz_ok, 'Europe/London') as tz,
    case when g.tz in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk'
         when g.tz is not null then 'other'
         when g.region = 'GB' then 'uk' when g.region is not null then 'other'
         when g.currency is not null and g.currency <> 'GBP' then 'other' else 'unknown' end as market,
    case when exists (select 1 from public.creator_promo_redemptions r where r.user_id = u.id) then 'creator'
         when p.referred_by is not null or exists (select 1 from public.referral_redemptions rr where rr.referee_id = u.id) then 'referral'
         else 'organic' end as source
  from auth.users u
  join public.profiles p on p.id = u.id
  cross join lateral (select nullif(btrim(p.timezone), '') as tz,
                             nullif(upper(btrim(p.region_code)), '') as region,
                             nullif(upper(btrim(p.currency_code)), '') as currency) g
  cross join lateral (select case when exists (select 1 from pg_timezone_names n where n.name = g.tz)
                                  then g.tz end as tz_ok) z
  where not coalesce(u.is_anonymous, false)
    and not p.is_internal
    and u.created_at >= {{SINCE}} and u.created_at < now() - interval '7 days'),
logs as (
  select s.id, (t.recorded_at at time zone s.tz)::date as local_day,
         (t.recorded_at at time zone s.tz)::date - (s.created_at at time zone s.tz)::date as day_index
  from signups s join public.transactions t on t.user_id = s.id
  where public.is_real_expense(t.type, t.category, t.is_sample)),
per_user as (
  select s.id, (s.created_at at time zone s.tz)::date as signup_day, s.market,
         coalesce(bool_or(l.day_index = 0), false) as day0,
         count(distinct l.local_day) filter (where l.day_index between 0 and 6) as w1_days
  from signups s left join logs l on l.id = s.id group by 1, 2, 3)
select signup_day, market, count(*) as signups, count(*) filter (where day0) as day0_loggers,
       count(*) filter (where w1_days >= 2) as w1_2plus,
       round(100.0 * count(*) filter (where w1_days >= 2) / nullif(count(*), 0), 1) as pct_w1_2plus
from per_user group by signup_day, market order by signup_day, market;

-- 3. Creator codes: the same measures per code redeemed (one row per code; a
--    user who redeemed two codes counts under each). PLAN 0.6 "double down on
--    the sources whose students log": a university code is one row here.
with signups as (
  select u.id, u.created_at, coalesce(z.tz_ok, 'Europe/London') as tz,
    case when g.tz in ('Europe/London','Europe/Belfast','Europe/Jersey','Europe/Guernsey','Europe/Isle_of_Man') then 'uk'
         when g.tz is not null then 'other'
         when g.region = 'GB' then 'uk' when g.region is not null then 'other'
         when g.currency is not null and g.currency <> 'GBP' then 'other' else 'unknown' end as market
  from auth.users u
  join public.profiles p on p.id = u.id
  cross join lateral (select nullif(btrim(p.timezone), '') as tz,
                             nullif(upper(btrim(p.region_code)), '') as region,
                             nullif(upper(btrim(p.currency_code)), '') as currency) g
  cross join lateral (select case when exists (select 1 from pg_timezone_names n where n.name = g.tz)
                                  then g.tz end as tz_ok) z
  where not coalesce(u.is_anonymous, false)
    and not p.is_internal
    and u.created_at >= {{SINCE}} and u.created_at < now() - interval '7 days'),
coded as (
  select distinct s.id, s.created_at, s.tz, s.market, c.code as source_ref
  from signups s
  join public.creator_promo_redemptions r on r.user_id = s.id
  join public.creator_promo_codes c on c.id = r.code_id),
logs as (
  select s.id, (t.recorded_at at time zone s.tz)::date as local_day,
         (t.recorded_at at time zone s.tz)::date - (s.created_at at time zone s.tz)::date as day_index
  from (select distinct id, created_at, tz from coded) s join public.transactions t on t.user_id = s.id
  where public.is_real_expense(t.type, t.category, t.is_sample)),
per_user as (
  select c.id, c.source_ref, c.market, coalesce(bool_or(l.day_index = 0), false) as day0,
         count(distinct l.local_day) filter (where l.day_index between 0 and 6) as w1_days
  from coded c left join logs l on l.id = c.id group by 1, 2, 3)
select source_ref, market, count(*) as signups, count(*) filter (where day0) as day0_loggers,
       count(*) filter (where w1_days >= 2) as w1_2plus,
       round(100.0 * count(*) filter (where w1_days >= 2) / nullif(count(*), 0), 1) as pct_w1_2plus
from per_user group by source_ref, market order by signups desc, source_ref, market;
