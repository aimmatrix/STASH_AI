-- STAGED — apply via supabase CLI after review (repo rule: deploy via CLI, not MCP).
--
-- Referral economics change (2026-07-24): cap the REFERRER at 3 rewarded
-- invites on a descending tier, so the most Pro time anyone can earn from the
-- referral loop is one month.
--
--   friend #1 joins  -> referrer earns 14 days
--   friend #2 joins  -> referrer earns  7 days
--   friend #3 joins  -> referrer earns  7 days
--   friend #4+       -> referrer earns  0 days (referrer_rewarded = false)
--                                            ------
--                                            28 days max
--
-- Two behavioural changes vs the previous definition
-- (20260706120000_referral_lifetime_and_avatar_policy.sql):
--
-- 1. v_referrer_cap drops 50 -> 3 and the flat 14-day referrer reward becomes
--    the 14/7/7 tier above.
--
-- 2. The referrer's window now STACKS instead of being clamped. The old code
--    wrote `greatest(coalesce(referral_pro_until, now()), now() + 14d)`, which
--    is idempotent-ish rather than additive: a second referral two days after
--    the first moved the window from now+12d to now+14d, i.e. only +2 days.
--    That was tolerable at a flat 14/50 but makes 14+7+7 unreachable, so the
--    referrer branch now anchors on the later of (existing window, now) and ADDS
--    the tier's days. The referrer row is SELECT ... FOR UPDATE locked before
--    the read-modify-write so two friends redeeming concurrently can't both
--    anchor on the same pre-existing window and lose a stacked reward.
--
-- Unchanged on purpose:
--   * The REFERRED user still gets a flat 14 days — that's the join incentive,
--     and it stays one-shot (`greatest`, claimed atomically) so nothing about
--     the acquisition side moves.
--   * A referrer past the cap does NOT invalidate their code: the new user is
--     still granted their 14 days and the RPC still returns
--     status = 'granted' with referrer_rewarded = false. Blocking the code
--     would cost an install to save nothing.
--   * SECURITY DEFINER, pinned search_path, the 30-day referee eligibility
--     window, the atomic single-claim guard, referral_pro_until bookkeeping (so
--     trg_protect_referral_pro_window keeps defending the window), and the
--     lifetime-Pro CASE that leaves a NULL subscription_current_period_end
--     alone (FIX 1 of 20260706120000).
--
-- Retro note: users who already banked more than 3 referrals under the old cap
-- keep every day they were granted; they simply earn nothing further. The
-- client reads count_my_referrals() and will show them as fully used up.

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

  -- Atomic, idempotent claim: only the first redemption for this user wins, and
  -- it simultaneously grants the referred user's flat 14-day window. The
  -- period_end CASE preserves an existing lifetime grant (NULL) untouched.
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

  -- Serialise the referrer's read-modify-write. Under READ COMMITTED a second
  -- redemption that blocks here re-reads on a fresh snapshot once the first
  -- commits, so both the count below and the window anchor see the earlier
  -- referral.
  perform 1 from public.profiles where id = v_referrer for update;

  -- Count includes the referral just claimed above, so #1 is the 14-day tier.
  select count(*) into v_referrer_count from public.profiles where referred_by = v_referrer;
  if v_referrer_count = 1 then
    v_referrer_reward_days := v_first_reward_days;
  elsif v_referrer_count <= v_referrer_cap then
    v_referrer_reward_days := v_extra_reward_days;
  end if;

  if v_referrer_reward_days > 0 then
    -- Stack onto whatever referral window the referrer already has (or start
    -- from now if it lapsed) rather than clamping to a fixed offset.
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

-- Execute grants unchanged from prod (redeem is auth-only).
revoke all on function public.redeem_referral(text) from public, anon;
grant execute on function public.redeem_referral(text) to authenticated;

comment on function public.redeem_referral(text) is
    'Redeems a referral code for auth.uid(). Referred user gets a flat 14-day Pro '
    'window (one-shot). Referrer earns a stacking 14/7/7 window for their first '
    'three referrals only (28 days max); past that the code still works for the '
    'new user but the referrer earns nothing.';
