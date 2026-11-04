-- 01 · How many people each exclusion removes (Supabase, runs now). Aggregates only.
-- Source      analytics.account_labels + auth.users.     Window  current accounts.
-- Numerator   catchup_real_users = registered, none of the exclusions.   Denominator  auth_users.
-- Re-run it on the day of any readout and quote the date: the population moves.
with u as (
  select a.*, lower(coalesce(x.email, '')) as email
  from analytics.account_labels a
  join auth.users x on x.id = a.user_id
)
select
  count(*)                                                                                   as auth_users,
  count(*) filter (where is_anonymous)                                                       as anonymous,
  count(*) filter (where not is_anonymous and is_internal)                                   as internal_flag,
  count(*) filter (where not is_anonymous and not is_internal and is_demo_persona)           as demo_persona_unflagged,
  count(*) filter (where not is_anonymous and not is_internal and email like '%@stashai.app') as stashai_app_unflagged,
  count(*) filter (where not is_anonymous and not is_internal and email_matches_internal_rule) as internal_email_rule_unflagged,
  count(*) filter (where user_id::text like '647b28e0%')                                     as prefix_647b28e0,
  count(*) filter (where population in ('registered', 'registered_no_profile')
                     and not is_demo_persona and not email_matches_internal_rule
                     and email not like '%@stashai.app' and user_id::text not like '647b28e0%') as catchup_real_users
from u
