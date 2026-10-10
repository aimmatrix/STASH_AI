-- Scorecard 1c: anonymous auth sessions (not accounts) by creation week. READ-ONLY.
-- Needs migration 20261011090100. Save as anonymous_sessions.json.
-- They are created by the web money check and the onboarding statement scan, and by test
-- scripts. They are NOT counted as accounts anywhere, but a person who scans before signing up
-- is a real pre-sign-up visitor, so the funnel shows them as their own denominator.
select date_trunc('week', a.auth_created_at)::date::text as week_start,
       a.has_web_audit,
       count(*)::int                                     as sessions
from analytics.anonymous_sessions a
where a.auth_created_at >= date_trunc('week', now()) - interval '11 weeks'
group by 1, 2
order by 1, 2;
