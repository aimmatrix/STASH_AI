-- One-off 7-day-inactive win-back send (no Pro incentive — every profile is
-- comped Pro until the 2026-10-01 promo ends, so that offer is worthless
-- right now; see winback-monthly for the 30-day version that fires after).
--
-- Mirrors get_winback_cohort's shape and consent/suppression handling.
-- Differences are deliberate: 7-day threshold instead of 30, and a single
-- fixed touch_key instead of a 3-rung ladder, because this is a one-time ask,
-- not a recurring monthly job.

create or replace function public.get_adhoc_winback_7d_cohort(p_now timestamptz, p_touch_key text)
returns table(
    user_id   uuid,
    email     text,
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
        p.full_name,
        p.nickname
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_notification_prefs np on np.user_id = p.id
    where p.has_completed_onboarding = true
      and u.email is not null
      and coalesce(np.notify_lifecycle_email, true) = true
      -- Dormancy requires a REAL signal. NULL last_active_at is an unknown,
      -- not an absence, and must never be read as "they left".
      and p.last_active_at is not null
      and p.last_active_at < p_now - interval '7 days'
      -- Never win-back a paying subscriber with a "we miss you" email.
      and not exists (
          select 1 from public.recurring_payments rp
          where rp.user_id = p.id and rp.source = 'stash_pro'
      )
      and not exists (
          select 1 from public.email_suppressions es
          where es.email = lower(u.email)
      )
      and not exists (
          select 1 from public.lifecycle_messages lm
          where lm.user_id = p.id
            and lm.channel = 'email'
            and lm.touch_key = p_touch_key
      );
$function$;

revoke all on function public.get_adhoc_winback_7d_cohort(timestamptz, text) from public;
