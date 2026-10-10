-- Which build are real people on? People per app_version x platform, last 30 days.
--
-- READ-ONLY. Run each query separately (Supabase MCP execute_sql, or psql). No emails, names
-- or ids are returned: counts only.
--
-- Counts people, not devices: profiles.app_version / platform hold the LATEST value written by
-- lib/lastActive.ts (once per 6 h per account, only when the version changed or 6 h passed).
-- Accounts that have not opened a build from mid-Sep 2026 on (migration 20260915172139) have
-- NULL there: they show as "(unknown)", never as a guess.
--
-- Excludes anonymous sessions (auth.users.is_anonymous) and internal accounts. Internal uses the
-- SAME rule as public.is_internal_email() in the staged migration 20260923100200 plus its five
-- seed ids, written inline here because profiles.is_internal may not be applied yet. Once it is,
-- replace the whole `internal` CTE with `select id from public.profiles where is_internal`.
--
-- "ota_runtime" is what expo-updates would match for that build: runtimeVersion policy is
-- appVersion, so the runtime IS the version string. Builds below 2.2.4 have no updater at all
-- (docs/ops/build-runtime-map.md). Owner/QA builds that report a version not yet in a store
-- (e.g. 2.3.3 before 9 Oct) are internal-by-behaviour but not by account: check the
-- store-version note in the output before reading a count as customers.

-- ── 1. People per version x platform ─────────────────────────────────────────
with internal as (
    select u.id
    from auth.users u
    where lower(u.email) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
       or lower(u.email) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
       or lower(u.email) ~ '@(stashai|astraai)\.co\.uk$'
       or u.id in ('73d332d3-fa1c-4d4a-a58a-245857dde35a', '9dd6c1e2-a756-40f2-9029-095690f49cf9',
                   '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd', '742ac0fd-0d94-43b5-8c7d-52c95d5515ed',
                   '8f74438b-8b92-4635-b293-00e6943c8225')
),
people as (
    select p.id,
           coalesce(nullif(trim(p.app_version), ''), '(unknown)') as app_version,
           coalesce(nullif(trim(p.platform), ''), '(unknown)')    as platform,
           p.last_active_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where not coalesce(u.is_anonymous, false)
      and p.id not in (select id from internal)
      and p.last_active_at > now() - interval '30 days'
),
total as (select count(*)::numeric as n from people)
select pe.app_version,
       pe.platform,
       count(*)                                                        as people_30d,
       count(*) filter (where pe.last_active_at > now() - interval '7 days') as people_7d,
       round(100 * count(*) / nullif((select n from total), 0), 1)     as pct_of_30d,
       case
           when pe.app_version !~ '^\d+\.\d+\.\d+$' then null
           when string_to_array(pe.app_version, '.')::int[] >= array[2, 2, 4] then pe.app_version
           else 'none (no updater before 2.2.4)'
       end                                                             as ota_runtime
from people pe
group by pe.app_version, pe.platform
order by string_to_array(nullif(regexp_replace(pe.app_version, '[^0-9.]', '', 'g'), ''), '.')::int[] desc nulls last,
         pe.platform;

-- ── 2. Reach: how many active people can a normal OTA still reach? ───────────
-- "Normal OTA" = published from main for the CURRENT line. People on a runtime that is no
-- longer being published to (everything but the live store version and the one before it)
-- are reachable only by a store update or push. Set :live to the live store version first
-- (iTunes lookup with &country=gb; Play console for Android); default is the 2026-10-10 value.
with params as (select '2.3.2'::text as live),
internal as (
    select u.id
    from auth.users u
    where lower(u.email) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
       or lower(u.email) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
       or lower(u.email) ~ '@(stashai|astraai)\.co\.uk$'
       or u.id in ('73d332d3-fa1c-4d4a-a58a-245857dde35a', '9dd6c1e2-a756-40f2-9029-095690f49cf9',
                   '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd', '742ac0fd-0d94-43b5-8c7d-52c95d5515ed',
                   '8f74438b-8b92-4635-b293-00e6943c8225')
),
people as (
    select p.id, p.app_version, p.last_active_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where not coalesce(u.is_anonymous, false)
      and p.id not in (select id from internal)
      and p.last_active_at > now() - interval '30 days'
)
select case
           when app_version is null or trim(app_version) = ''             then '1 unknown version (pre mid-Sep build)'
           when app_version !~ '^\d+\.\d+\.\d+$'                          then '1 unknown version (unparseable)'
           when string_to_array(app_version, '.')::int[] < array[2, 2, 4] then '2 no updater (before 2.2.4): store update only'
           when app_version = (select live from params)                   then '4 on the live store version'
           when string_to_array(app_version, '.')::int[] > string_to_array((select live from params), '.')::int[]
                                                                          then '5 ahead of the store (internal/TestFlight): ignore'
           else '3 has an updater, runtime is behind the live version'
       end                                                       as bucket,
       count(*)                                                  as people_30d,
       count(*) filter (where last_active_at > now() - interval '7 days') as people_7d
from people
group by 1
order by 1;

-- ── 3. Coverage of the version column itself ─────────────────────────────────
-- If "never recorded a version" is large, the reach numbers above describe only the people
-- who opened a recent build. Real accounts, not anonymous.
select count(*)                                                               as real_accounts,
       count(*) filter (where p.app_version is null)                          as never_recorded_a_version,
       count(*) filter (where p.last_active_at > now() - interval '30 days')  as active_30d,
       count(*) filter (where p.last_active_at > now() - interval '30 days' and p.app_version is null) as active_30d_without_version
from public.profiles p
join auth.users u on u.id = p.id
where not coalesce(u.is_anonymous, false);
