-- Scorecard 6a: how much of the scorecard can be trusted — coverage of the fields it splits by.
-- READ-ONLY. Needs migrations 20261011090000 + 20261011090100. Save as measurement_coverage.json.
-- On 10 Oct 213 of 263 accounts had no platform / app_version (written on app open only since
-- 15 Sep) and none had a source. This shows that improving, by sign-up month.
select date_trunc('month', r.auth_created_at)::date::text   as signup_month,
       count(*)::int                                        as real_accounts,
       count(*) filter (where r.platform is not null)::int  as with_platform,
       count(*) filter (where r.app_version is not null)::int as with_app_version,
       count(*) filter (where r.acquisition_source is not null)::int as with_recorded_source,
       count(*) filter (where r.attribution_origin = 'derived')::int as with_derived_source,
       count(*) filter (where r.attribution_origin = 'none')::int    as with_no_source,
       count(*) filter (where r.source_effective not in ('unknown'))::int as with_known_source,
       count(*) filter (where r.market_basis = 'none')::int as market_unknown,
       count(*) filter (where r.account_confidence = 'uncertain')::int as uncertain
from analytics.real_accounts r
group by 1
order by 1;
