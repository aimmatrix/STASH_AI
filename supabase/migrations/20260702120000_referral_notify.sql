-- ============================================================================
-- Migration: Referral reward push notification (referral loop revival)
-- ============================================================================
--
-- When a referred user's profile gets referral_reward_granted_at set (NULL→NOT
-- NULL), POST to the notify-referral edge function so the REFERRER gets an
-- Expo push: "Your invite worked! 🎉". Also adds count_my_referrals() RPC for
-- the profile ReferralStatusCard (profiles RLS is own-row only) and grants
-- SELECT on referral_pro_until so the client can show the active Pro window.
--
-- Safe to re-run.
-- ============================================================================

-- Client-readable referral Pro window end (server-written only).
grant select (referral_pro_until) on public.profiles to authenticated;

-- Dedicated low-privilege bearer secret for the notify-referral trigger →
-- edge-function hop (table + getter created by 20260610120000).
insert into system_config_secrets (name, value)
values ('referral_notify_secret', encode(gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

-- Lightweight referral count for the signed-in referrer.
create or replace function public.count_my_referrals()
returns int
language sql
stable
security definer
set search_path to 'public'
as $$
  select count(*)::int from public.profiles where referred_by = auth.uid();
$$;

revoke all on function public.count_my_referrals() from public, anon;
grant execute on function public.count_my_referrals() to authenticated;

comment on function public.count_my_referrals() is
    'Returns how many users were referred by auth.uid(). SECURITY DEFINER because '
    'profiles SELECT RLS is own-row only. Used by ReferralStatusCard.';

-- AFTER UPDATE trigger: fan out referrer push when a referee's reward lands.
create or replace function public.trigger_notify_referral_reward()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
    -- Same pattern as 20260610120000_chat_notify_secret_wiring.sql: the
    -- app.settings.* GUCs were never configured in prod (that's what silently
    -- killed chat pushes), so read from system_config_secrets with a dedicated
    -- low-privilege secret; GUC fallback kept.
    v_base text := coalesce(
        (select value from system_config_secrets where name = 'supabase_url'),
        current_setting('app.settings.supabase_url', true)
    );
    v_key  text := coalesce(
        (select value from system_config_secrets where name = 'referral_notify_secret'),
        current_setting('app.settings.service_role_key', true)
    );
    v_name text;
begin
    if old.referral_reward_granted_at is not null
       or new.referral_reward_granted_at is null
       or new.referred_by is null then
        return new;
    end if;

    if v_base is null or v_key is null then
        raise warning 'notify-referral: url or referral_notify_secret not configured; skipping push for referee %', new.id;
        return new;
    end if;

    v_name := coalesce(
        nullif(trim(new.nickname), ''),
        nullif(trim(new.username), ''),
        nullif(split_part(coalesce(new.full_name, ''), ' ', 1), ''),
        'A friend'
    );

    perform net.http_post(
        url := v_base || '/functions/v1/notify-referral',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_key
        ),
        body := jsonb_build_object(
            'referrer_id', new.referred_by,
            'referee_display_name', v_name
        )
    );

    return new;
end;
$$;

drop trigger if exists trg_notify_referral_reward on public.profiles;
create trigger trg_notify_referral_reward
    after update on public.profiles
    for each row
    execute function public.trigger_notify_referral_reward();

comment on function public.trigger_notify_referral_reward() is
    'AFTER UPDATE on profiles when referral_reward_granted_at transitions NULL→NOT NULL. '
    'POSTs to notify-referral edge function via pg_net so the referrer gets a push.';
