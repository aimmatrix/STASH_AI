-- Who would receive the draft "update" push for the 2.2.6 cohort? READ-ONLY, counts only.
-- See docs/ops/update-push-2-2-6.md. Run each query separately.
--
-- Eligibility mirrors what notify-app-update / adhoc-push already enforce: iOS, a push token on
-- file, not anonymous, not internal. Opt-out (user_notification_prefs.notify_app_update = false)
-- is respected. "Internal" uses the same inline rule as scripts/ops/sql/version-report.sql.

-- 1. Token holders by recorded version on iOS (the 2.2.6 row is the target cohort)
with internal as (
    select u.id from auth.users u
    where lower(u.email) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
       or lower(u.email) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
       or lower(u.email) ~ '@(stashai|astraai)\.co\.uk$'
       or u.id in ('73d332d3-fa1c-4d4a-a58a-245857dde35a', '9dd6c1e2-a756-40f2-9029-095690f49cf9',
                   '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd', '742ac0fd-0d94-43b5-8c7d-52c95d5515ed',
                   '8f74438b-8b92-4635-b293-00e6943c8225')
), holders as (
    select p.id,
           coalesce(p.app_version, '(unknown)') as app_version,
           p.last_active_at,
           coalesce(n.notify_app_update, true)  as wants_update_push
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_notification_prefs n on n.user_id = p.id
    where not coalesce(u.is_anonymous, false)
      and p.id not in (select id from internal)
      and coalesce(p.platform, 'ios') = 'ios'
      and exists (select 1 from public.push_tokens t where t.user_id = p.id)
)
select app_version,
       count(*)                                                    as people_with_token,
       count(*) filter (where wants_update_push)                   as not_opted_out,
       count(*) filter (where last_active_at > now() - interval '30 days') as active_30d,
       min(last_active_at)::date                                   as oldest_last_active,
       max(last_active_at)::date                                   as newest_last_active
from holders
group by app_version
order by string_to_array(nullif(regexp_replace(app_version, '[^0-9.]', '', 'g'), ''), '.')::int[] desc nulls last;

-- 2. How many of them were already nudged by the daily notify-app-update job, per store version
--    (a repeat of the same "Update available" copy is what this draft is trying NOT to be)
select l.store_version, count(*) as people_nudged
from public.app_update_nudge_log l
join public.profiles p on p.id = l.user_id
where p.app_version = '2.2.6'
group by 1
order by 1;
