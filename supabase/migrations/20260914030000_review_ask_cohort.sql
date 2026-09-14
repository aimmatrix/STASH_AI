-- Recently-active cohort for the "ask for an App Store review" email — the
-- mirror image of get_winback_cohort (20260907150000): instead of finding
-- users who left, find users who are clearly still here and ask them for
-- 15 seconds of their time. One-shot broadcast (not cron'd), fired by a
-- human like promo-announce-email.
--
-- p_days: activity window — 30 for "active in the last 30 days".
-- p_min_account_age_days: skip users who signed up too recently to have
-- formed an opinion yet (default 7). Asking on day 1 reads as needy, not
-- grateful, and inflates "active" with people mid-onboarding.
--
-- Deliberately does NOT exclude payers (unlike winback) — a happy Pro
-- subscriber is exactly who you want a five-star review from.

create or replace function public.get_review_ask_cohort(
    p_now timestamptz,
    p_days integer default 30,
    p_min_account_age_days integer default 7
)
returns table(
    user_id   uuid,
    email     text,
    language  text,
    full_name text,
    nickname  text
)
language sql
stable
security definer
set search_path to ''
as $function$
    select
        p.id as user_id,
        u.email::text as email,
        p.language,
        p.full_name,
        p.nickname
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_notification_prefs np on np.user_id = p.id
    where p.has_completed_onboarding = true
      and u.email is not null
      -- Marketing consent. The email gate re-checks this; checking here too
      -- keeps the payload small and the intent visible in one place.
      and coalesce(np.notify_lifecycle_email, true) = true
      -- Activity requires a REAL signal. NULL last_active_at is an unknown,
      -- not "recently active", and must never be read as such.
      and p.last_active_at is not null
      and p.last_active_at >= p_now - make_interval(days => p_days)
      and p.created_at <= p_now - make_interval(days => p_min_account_age_days)
      -- Never mail a suppressed address; the gate would refuse anyway, but
      -- filtering here keeps the run's counters honest.
      and not exists (
          select 1 from public.email_suppressions es
          where es.email = lower(u.email)
      );
$function$;

revoke all on function public.get_review_ask_cohort(timestamptz, integer, integer) from public;

-- Called through PostgREST (supabase.rpc) by review-ask-email. Without this
-- the schema cache still has no idea it exists and the call fails PGRST202
-- until something else happens to reload it.
notify pgrst, 'reload schema';
