-- Scorecard 1b: new REGISTERED accounts by sign-up week, market and source. READ-ONLY.
-- Needs migrations 20261011090000 + 20261011090100. Save as acquisition_accounts.json.
--
-- Source is what the account recorded (profiles.acquisition_*, written by the app through
-- record_acquisition()) or, for older accounts, what can be derived (creator redemption,
-- referral, claimed web money-check). attribution_origin says which: 'recorded' | 'derived' |
-- 'none'. 'unknown' is an honest answer: iOS App Store campaign links are invisible to the app
-- (Apple reports them per campaign in App Store Connect) so most iOS accounts read unknown.
-- Weeks are local ISO weeks (Monday start) in the account's time zone. The last 12 weeks.
select date_trunc('week', r.auth_created_at at time zone r.tz_effective)::date::text as cohort_week,
       r.market_detail                                  as market,
       r.platform,
       r.source_effective                               as source,
       r.method_effective                               as method,
       r.attribution_origin,
       coalesce(r.acquisition_campaign, '')             as campaign,
       count(*)::int                                    as accounts,
       count(*) filter (where r.account_confidence = 'uncertain')::int as uncertain_accounts
from analytics.real_accounts r
where r.auth_created_at >= date_trunc('week', now()) - interval '11 weeks'
group by 1, 2, 3, 4, 5, 6, 7
order by 1, 2, 4;
