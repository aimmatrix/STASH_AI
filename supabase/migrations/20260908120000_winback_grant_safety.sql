-- Signed, expiring, single-use win-back claims. Apply before both winback functions.
begin;
alter table public.winback_feedback add column if not exists claim_token text;
create unique index if not exists winback_feedback_claim_token on public.winback_feedback(claim_token) where claim_token is not null;

create or replace function public.get_winback_cohort(p_now timestamptz)
returns table(
    user_id       uuid,
    email         text,
    language      text,
    full_name     text,
    nickname      text,
    days_inactive double precision,
    sends_so_far  integer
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
        p.nickname,
        extract(epoch from (p_now - p.last_active_at)) / 86400.0 as days_inactive,
        (
            select count(*)::int
            from public.lifecycle_messages lm
            where lm.user_id = p.id
              and lm.channel = 'email'
              and lm.touch_key like 'winback\_monthly:%'
        ) as sends_so_far
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_notification_prefs np on np.user_id = p.id
    where p.has_completed_onboarding = true
      and u.email is not null
      and coalesce(p.pro_plan, '') <> 'lifetime'
      and not (coalesce(p.is_pro, false) and (p.subscription_current_period_end is null or p.subscription_current_period_end > p_now))
      -- Marketing consent. The email gate re-checks this; checking here too
      -- keeps the payload small and the intent visible in one place.
      and coalesce(np.notify_lifecycle_email, true) = true
      -- Dormancy requires a REAL signal. NULL last_active_at is an unknown,
      -- not an absence, and must never be read as "they left".
      and p.last_active_at is not null
      and p.last_active_at < p_now - interval '30 days'
      -- Never win-back a paying subscriber.
      and not exists (
          select 1 from public.recurring_payments rp
          where rp.user_id = p.id and rp.source = 'stash_pro'
      )
      -- Never mail a suppressed address; the gate would refuse anyway, but
      -- filtering here keeps the run's counters honest.
      and not exists (
          select 1 from public.email_suppressions es
          where es.email = lower(u.email)
      )
      -- Cap: 3 per dormancy episode. Claims are cleared when they return, so a
      -- later lapse re-arms the ladder from send 1.
      and (
          select count(*)
          from public.lifecycle_messages lm
          where lm.user_id = p.id
            and lm.channel = 'email'
            and lm.touch_key like 'winback\_monthly:%'
      ) < 3;
$function$;

revoke all on function public.get_winback_cohort(timestamptz) from public;


-- Remove the old replayable grant entry point, including its service-role grant.
drop function public.submit_winback_feedback(uuid, text, text);
create function public.submit_winback_feedback(
    p_user_id uuid, p_reason text, p_touch_key text, p_token text, p_has_paid_entitlement boolean
) returns timestamptz
language plpgsql security definer set search_path to '' as $function$
declare
    v_profile public.profiles%rowtype;
    v_granted_until timestamptz;
begin
    if p_reason is null or length(btrim(p_reason)) = 0 or length(p_reason) > 2000 then
        raise exception 'invalid reason';
    end if;
    if p_token is null or p_token !~ '^[0-9]{10}\.[a-f0-9]{64}$' or
       p_touch_key is null or p_touch_key !~ '^winback_monthly:[123]$' or
       p_has_paid_entitlement is null then
        raise exception 'invalid claim';
    end if;
    if to_timestamp(split_part(p_token, '.', 1)::double precision) <= now() then
        raise exception 'expired claim';
    end if;
    -- Serializes two simultaneous submissions and the paid-profile check.
    select * into v_profile from public.profiles where id = p_user_id for update;
    if not found then raise exception 'profile not found'; end if;
    if exists (select 1 from public.winback_feedback where claim_token = p_token) then
        return null; -- already consumed, never grant a second time
    end if;
    if not p_has_paid_entitlement
       and coalesce(v_profile.pro_plan, '') <> 'lifetime'
       and not (coalesce(v_profile.is_pro, false) and
           (v_profile.subscription_current_period_end is null or v_profile.subscription_current_period_end > now()))
       and not exists (select 1 from public.recurring_payments where user_id = p_user_id and source = 'stash_pro')
       and not exists (select 1 from public.winback_feedback where user_id = p_user_id
           and granted_until is not null and created_at > now() - interval '90 days') then
        update public.profiles set referral_pro_until = greatest(coalesce(referral_pro_until, now()), now() + interval '30 days')
        where id = p_user_id returning referral_pro_until into v_granted_until;
    end if;
    insert into public.winback_feedback(user_id, reason, touch_key, claim_token, granted_until)
    values(p_user_id, btrim(p_reason), p_touch_key, p_token, v_granted_until);
    return v_granted_until;
end;
$function$;
revoke all on function public.get_winback_cohort(timestamptz) from public, anon, authenticated;
grant execute on function public.get_winback_cohort(timestamptz) to service_role;
revoke all on function public.submit_winback_feedback(uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.submit_winback_feedback(uuid, text, text, text, boolean) to service_role;
commit;
notify pgrst, 'reload schema';
