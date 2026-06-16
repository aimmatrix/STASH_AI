-- Referral 14-day window hardening (2026-06-16).
--
-- Applied LIVE to prod (project inilmwnucqhxdnznlidt) via Supabase MCP as
-- migrations `referral_pro_window_protection` + `referral_pro_window_protect_search_path`.
-- This file is the consolidated source of record.
--
-- Fixes the audit's HIGH finding: a later RevenueCat/Stripe billing webhook (or
-- the reconcile backfill / stale-pro cron) could overwrite is_pro /
-- subscription_current_period_end and ERASE an active referral reward. We add a
-- dedicated, server-only `referral_pro_until` marker and a single BEFORE UPDATE
-- trigger that preserves the window for EVERY current and future writer — so no
-- money-path edge function needs editing/redeploying. The trigger is NULL-inert:
-- when referral_pro_until is null or already past it does nothing, so all
-- existing rows and every non-referral update behave exactly as before
-- (verified live with a rolled-back cancellation simulation on both a
-- referral-window row and a control row).

-- 1. Server-only marker for the active referral Pro window.
alter table public.profiles
  add column if not exists referral_pro_until timestamptz;

-- 2. Keep the referral entitlement columns server-only: a client must never be
--    able to self-grant Pro by writing a future referral_pro_until (the protect
--    trigger below would otherwise honour it).
create or replace function public.guard_profile_entitlement_columns()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.is_pro                          := old.is_pro;
    new.subscription_status             := old.subscription_status;
    new.subscription_current_period_end := old.subscription_current_period_end;
    new.subscription_tier               := old.subscription_tier;
    new.subscription_expires_at         := old.subscription_expires_at;
    new.solon_free_call_used            := old.solon_free_call_used;
    new.solon_free_call_used_at         := old.solon_free_call_used_at;
    new.referral_pro_until              := old.referral_pro_until;
    new.referred_by                     := old.referred_by;
    new.referral_reward_granted_at      := old.referral_reward_granted_at;
  end if;
  return new;
end;
$$;

-- 3. Preserve an active referral Pro window against any later entitlement write.
--    BEFORE UPDATE, runs after trg_guard_profile_entitlement (alphabetical), so
--    for client writes it reads the guard-restored (real) referral_pro_until.
--    search_path pinned: it only uses now()/greatest()/NEW (all from pg_catalog).
create or replace function public.protect_referral_pro_window()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.referral_pro_until is not null and new.referral_pro_until > now() then
    new.is_pro := true;
    new.subscription_current_period_end :=
      greatest(coalesce(new.subscription_current_period_end, new.referral_pro_until), new.referral_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_referral_pro_window on public.profiles;
create trigger trg_protect_referral_pro_window
  before update on public.profiles
  for each row execute function public.protect_referral_pro_window();

-- 4. redeem_referral now ALSO records referral_pro_until on both users so the
--    trigger above knows the window's end. Everything else is unchanged.
create or replace function public.redeem_referral(p_code text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_caller uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_referrer uuid;
  v_caller_created timestamptz;
  v_claimed int;
  v_referrer_count int;
  v_reward_days constant int := 14;
  v_eligibility_days constant int := 30;
  v_referrer_cap constant int := 50;
  v_pro_until timestamptz := now() + (v_reward_days || ' days')::interval;
  v_referrer_rewarded boolean := false;
begin
  if v_caller is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated');
  end if;
  if v_code = '' then
    return jsonb_build_object('ok', false, 'status', 'invalid_code');
  end if;

  select created_at into v_caller_created from public.profiles where id = v_caller;
  if v_caller_created is null then
    return jsonb_build_object('ok', false, 'status', 'profile_pending');
  end if;
  if v_caller_created < now() - (v_eligibility_days || ' days')::interval then
    return jsonb_build_object('ok', false, 'status', 'not_eligible');
  end if;

  select id into v_referrer from public.profiles where referral_code = v_code limit 1;
  if v_referrer is null then
    return jsonb_build_object('ok', false, 'status', 'invalid_code');
  end if;
  if v_referrer = v_caller then
    return jsonb_build_object('ok', false, 'status', 'self');
  end if;

  update public.profiles
     set referred_by = v_referrer,
         referral_reward_granted_at = now(),
         is_pro = true,
         subscription_status = 'active',
         subscription_tier = 'pro',
         referral_pro_until =
           greatest(coalesce(referral_pro_until, now()), v_pro_until),
         subscription_current_period_end =
           greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
   where id = v_caller
     and referred_by is null
     and referral_reward_granted_at is null;
  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    return jsonb_build_object('ok', true, 'status', 'already_redeemed');
  end if;

  select count(*) into v_referrer_count from public.profiles where referred_by = v_referrer;
  if v_referrer_count <= v_referrer_cap then
    update public.profiles
       set is_pro = true,
           subscription_status = 'active',
           subscription_tier = 'pro',
           referral_pro_until =
             greatest(coalesce(referral_pro_until, now()), v_pro_until),
           subscription_current_period_end =
             greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
     where id = v_referrer;
    v_referrer_rewarded := true;
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', 'granted',
    'reward_days', v_reward_days,
    'pro_until', v_pro_until,
    'referrer_rewarded', v_referrer_rewarded
  );
end;
$function$;
