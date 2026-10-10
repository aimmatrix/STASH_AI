-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260725233641; name referral_three_friend_tiered_cap; statements array length 1, joined with newlines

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
  v_referee_reward_days constant int := 14;
  v_first_reward_days constant int := 14;
  v_extra_reward_days constant int := 7;
  v_eligibility_days constant int := 30;
  v_referrer_cap constant int := 3;
  v_pro_until timestamptz := now() + (v_referee_reward_days || ' days')::interval;
  v_referrer_reward_days int := 0;
  v_referrer_pro_until timestamptz;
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
         subscription_current_period_end = case
           when subscription_current_period_end is null and is_pro then null
           else greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
         end
   where id = v_caller
     and referred_by is null
     and referral_reward_granted_at is null;
  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    return jsonb_build_object('ok', true, 'status', 'already_redeemed');
  end if;

  perform 1 from public.profiles where id = v_referrer for update;

  select count(*) into v_referrer_count from public.profiles where referred_by = v_referrer;
  if v_referrer_count = 1 then
    v_referrer_reward_days := v_first_reward_days;
  elsif v_referrer_count <= v_referrer_cap then
    v_referrer_reward_days := v_extra_reward_days;
  end if;

  if v_referrer_reward_days > 0 then
    select greatest(coalesce(referral_pro_until, now()), now())
             + (v_referrer_reward_days || ' days')::interval
      into v_referrer_pro_until
      from public.profiles
     where id = v_referrer;

    update public.profiles
       set is_pro = true,
           subscription_status = 'active',
           subscription_tier = 'pro',
           referral_pro_until = v_referrer_pro_until,
           subscription_current_period_end = case
             when subscription_current_period_end is null and is_pro then null
             else greatest(coalesce(subscription_current_period_end, now()), v_referrer_pro_until)
           end
     where id = v_referrer;
    v_referrer_rewarded := true;
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', 'granted',
    'reward_days', v_referee_reward_days,
    'pro_until', v_pro_until,
    'referrer_rewarded', v_referrer_rewarded,
    'referrer_reward_days', v_referrer_reward_days,
    'referrer_referral_count', v_referrer_count
  );
end;
$function$;

revoke all on function public.redeem_referral(text) from public, anon;
grant execute on function public.redeem_referral(text) to authenticated;

comment on function public.redeem_referral(text) is
    'Redeems a referral code for auth.uid(). Referred user gets a flat 14-day Pro '
    'window (one-shot). Referrer earns a stacking 14/7/7 window for their first '
    'three referrals only (28 days max); past that the code still works for the '
    'new user but the referrer earns nothing.';
