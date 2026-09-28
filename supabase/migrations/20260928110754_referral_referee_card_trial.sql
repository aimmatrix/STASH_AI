-- APPLIED to live 2026-09-28 ~11:08 UTC on the owner's go, as migration
-- 20260928110754 referral_referee_card_trial (staged as 20260928230000).
-- Verified afterwards: redeem_referral returns 'linked', writes no is_pro,
-- EXECUTE still authenticated + service_role only. Rollback = the body in
-- 20260917155206. Same session: cron family-pro-reconcile unscheduled and the
-- edge function deleted (0 profiles ever had family_pro_until).
--
-- Referral: the referee no longer gets server-granted Pro (2026-09-28).
--
-- Decision (owner, 2026-09-28): a referred friend starts the normal 7-day
-- App Store / Play free trial, which takes a card, Apple Pay or Google Pay up
-- front and is not charged until day 8. If they don't want it they cancel in
-- the store; if they keep it they become a payer. No more no-card Pro.
--
-- What changes: redeem_referral() still validates the code, links the referee
-- to the referrer (referred_by + referral_reward_granted_at, which
-- claim_referrer_reward() uses as its "redeemed" marker) and logs the
-- redemption, but it writes NO entitlement columns and returns
-- status 'linked' instead of 'granted'.
--
-- Unchanged: claim_referrer_reward() (referrer gets 14/7/7 days, cap 3, on the
-- referee's first activation), the 30-day eligibility window, the
-- notify-referral trigger (fires on the referrer reward only).
--
-- Old clients: 'linked' maps to no failure reason and is not 'granted', so an
-- old build shows nothing instead of a "you got 14 days of Pro" modal. New
-- clients show the free-week invitation that opens the trial paywall.
--
-- Body based on the LIVE definition pulled 2026-09-28 (matched
-- 20260917155206 apart from comments).

create or replace function public.redeem_referral(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_referrer uuid;
  v_caller_created timestamptz;
  v_claimed int;
  v_trial_days constant int := 7;
  v_eligibility_days constant int := 30;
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

  -- Link only. No is_pro / subscription_* / referral_pro_until writes.
  update public.profiles
     set referred_by = v_referrer,
         referral_reward_granted_at = now()
   where id = v_caller
     and referred_by is null
     and referral_reward_granted_at is null;
  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    return jsonb_build_object('ok', true, 'status', 'already_redeemed');
  end if;

  insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days)
  values (v_caller, v_referrer, 0)
  on conflict (referee_id) do nothing;

  return jsonb_build_object(
    'ok', true,
    'status', 'linked',
    'reward_days', 0,
    'trial_days', v_trial_days,
    'referrer_rewarded', false,
    'referrer_pending', true
  );
end;
$$;

revoke all on function public.redeem_referral(text) from public, anon;
grant execute on function public.redeem_referral(text) to authenticated, service_role;
