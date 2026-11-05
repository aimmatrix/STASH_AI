-- 00 · The "real user" population, as a list of auth user ids (Supabase, runs now).
--
-- Source      Supabase project inilmwnucqhxdnznlidt, analytics.real_accounts (migration 20261010152821) + auth.users.
-- Definition  A real user is a registered account that is NOT: anonymous (is_anonymous), profiles.is_internal,
--             the Alex Carter demo persona, an email matching the internal rule, an @stashai.app email, or an id
--             beginning 647b28e0 (the scripted-device account). Payers are NEVER read from here: RevenueCat only.
-- Use         Save the ids OUTSIDE the repo (a list of real people) and pass the file to run.mjs --ids-file:
--               supabase db query --linked -f docs/metrics/catch-up/queries/00_population_ids.sql
-- Window      none (current accounts).   Read-only: a single SELECT.
select a.user_id::text as id
from analytics.real_accounts a
join auth.users u on u.id = a.user_id
where not a.is_anonymous
  and not a.is_internal
  and not a.is_demo_persona
  and not a.email_matches_internal_rule
  and lower(coalesce(u.email, '')) not like '%@stashai.app'
  and a.user_id::text not like '647b28e0%'
