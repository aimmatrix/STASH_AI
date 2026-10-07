-- Creator gift codes with a custom length (first use: HAMZIZI = 7 days).
-- APPLIED to inilmwnucqhxdnznlidt 2026-10-07 as migration "creator_gift_days".
--
-- Until now every gift was hardcoded to one calendar month. gift_days is an
-- optional per-code override: NULL keeps the month, so JSMCC and every existing
-- code are unchanged. lock_claimed_creator_terms already freezes it once a code
-- has a claim (it is not one of the editable columns).
--
-- redeem_creator_promo_unchecked below is the LIVE definition pulled on
-- 2026-10-07 with only the v_until line changed. issue_creator_promo accepts
-- gift_days, and my_creator_promo returns it so the app can say "7 days"
-- instead of "month" once a client reads it.
--
-- Rollback: re-run the live bodies of the three functions with
-- `v_until := v_start + interval '1 month'` and without gift_days, then
-- `alter table public.creator_promo_codes drop column gift_days;`

alter table public.creator_promo_codes
  add column if not exists gift_days integer;

alter table public.creator_promo_codes
  drop constraint if exists creator_gift_days_valid;
alter table public.creator_promo_codes
  add constraint creator_gift_days_valid
  check (gift_days is null or (offer_mode = 'gift' and gift_days between 1 and 366));

CREATE OR REPLACE FUNCTION public.issue_creator_promo(p_name text, p_code text, p_options jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_creator uuid; v_code public.creator_promo_codes%rowtype;
begin
  v_creator := (p_options->>'creator_id')::uuid;
  if v_creator is null then
    insert into public.creator_partners(name, contact) values (trim(p_name), p_options->>'contact') returning id into v_creator;
  elsif not exists (select 1 from public.creator_partners where id = v_creator and status = 'agreed') then
    raise exception 'Creator must have agreed before issuing a code';
  end if;
  insert into public.creator_promo_codes(creator_id, code, status, offer_mode, starts_at, expires_at, redemption_limit,
    apple_code, apple_offer_reference, apple_product_id, apple_no_renew_verified, apple_trial_verified,
    play_product_id, play_option_id, play_offer_id, play_trial_verified, gift_enabled, gift_days)
  values (v_creator, upper(trim(p_code)), coalesce(p_options->>'status', 'draft'),
    coalesce(p_options->>'offer_mode', 'renewing_trial'),
    greatest(coalesce((p_options->>'starts_at')::timestamptz, now()), public.creator_promos_launch_at()),
    (p_options->>'expires_at')::timestamptz,
    coalesce((p_options->>'redemption_limit')::integer, 1000), upper(p_options->>'apple_code'),
    p_options->>'apple_offer_reference', p_options->>'apple_product_id',
    coalesce((p_options->>'apple_no_renew_verified')::boolean, false),
    coalesce((p_options->>'apple_trial_verified')::boolean, false),
    p_options->>'play_product_id', p_options->>'play_option_id', p_options->>'play_offer_id',
    coalesce((p_options->>'play_trial_verified')::boolean, false),
    coalesce((p_options->>'gift_enabled')::boolean, false),
    (p_options->>'gift_days')::integer) returning * into v_code;
  return jsonb_build_object('creator_id', v_creator, 'code_id', v_code.id, 'code', v_code.code,
    'status', v_code.status, 'offer_mode', v_code.offer_mode, 'gift_days', v_code.gift_days);
end $function$;

CREATE OR REPLACE FUNCTION public.my_creator_promo()
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select jsonb_build_object(
    'status', case when r.confirmed_at is null then 'pending' else 'confirmed' end,
    'code', c.code, 'creator', p.name, 'delivery', r.delivery, 'offer_mode', r.offer_mode,
    'pro_until', r.pro_until, 'starts_at', r.starts_at, 'gift_days', c.gift_days)
    from public.creator_promo_redemptions r
    join public.creator_promo_codes c on c.id = r.code_id
    join public.creator_partners p on p.id = c.creator_id
    where r.user_id = auth.uid()), jsonb_build_object('status','none'));
$function$;

CREATE OR REPLACE FUNCTION public.redeem_creator_promo_unchecked(p_code text, p_delivery text, p_terms_version text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_code public.creator_promo_codes%rowtype;
  v_existing public.creator_promo_redemptions%rowtype;
  v_attempts integer;
  v_count integer;
  v_start timestamptz;
  v_until timestamptz;
begin
  if v_user is null or not exists (select 1 from auth.users where id = v_user and not coalesce(is_anonymous, false)) then
    return jsonb_build_object('status','unauthenticated');
  end if;
  -- Same-user calls serialize before code locks; cross-user cap checks serialize
  -- on the code. The profile, ledger and grant commit or roll back together.
  select * into v_profile from public.profiles where id = v_user for update;
  if not found then return jsonb_build_object('status','profile_pending'); end if;
  select * into v_existing from public.creator_promo_redemptions where user_id = v_user;
  if found and v_existing.confirmed_at is not null then return public.my_creator_promo(); end if;

  insert into public.creator_promo_attempts(user_id) values (v_user)
  on conflict (user_id) do update set
    attempts = case when creator_promo_attempts.window_start < now() - interval '15 minutes'
      then 1 else creator_promo_attempts.attempts + 1 end,
    window_start = case when creator_promo_attempts.window_start < now() - interval '15 minutes'
      then now() else creator_promo_attempts.window_start end
  returning attempts into v_attempts;
  if v_attempts > 10 then return jsonb_build_object('status','rate_limited'); end if;
  if p_delivery is null or p_delivery not in ('app_store','play_store','gift') or
    p_code is null or upper(trim(p_code)) !~ '^[A-Z0-9]{4,32}$' then
    return jsonb_build_object('status','invalid_code');
  end if;
  -- auth.users is authoritative; profiles.created_at is not trusted. Eligibility
  -- is settled at the FIRST claim: a user who reserved a seat on day 29 and comes
  -- back on day 31 to finish the store hand-off is re-checking their own claim,
  -- not starting a new one, and must not be turned away as not_eligible.
  if v_existing.user_id is null and
    not exists (select 1 from auth.users where id = v_user and created_at >= now() - interval '30 days') then
    return jsonb_build_object('status','not_eligible');
  end if;
  select c.* into v_code from public.creator_promo_codes c where c.code = upper(trim(p_code)) for update;
  if not found then return jsonb_build_object('status','invalid_code'); end if;
  if v_code.status <> 'active' or
    not exists (select 1 from public.creator_partners where id = v_code.creator_id and status = 'agreed') or
    v_code.expires_at <= now() then
    return jsonb_build_object('status','unavailable');
  end if;
  -- HUNK 1. Settle the delivery from the code before anything gates on it, so
  -- the launch stop, the platform check, the already-claimed comparison and the
  -- stored row all mean the same thing.
  p_delivery := public.creator_promo_effective_delivery(v_code.code, p_delivery);
  -- HUNK 2. A store trial cannot be queued, so it still may not start before
  -- launch. A gift can: it is promised now and begins below on the code's start
  -- date. Gated on the CODE's own mode, not just the requested delivery, so a
  -- client asking for a gift on a renewing-trial code is still turned away here
  -- rather than one check later with a different reason.
  if v_code.starts_at > now()
    and not (p_delivery = 'gift' and v_code.offer_mode = 'gift' and v_code.gift_enabled) then
    return jsonb_build_object('status','not_started', 'starts_at', v_code.starts_at);
  end if;
  -- A renewing trial is only offered to clients that display the renewal terms.
  if v_code.offer_mode = 'renewing_trial' and p_terms_version is distinct from 'creator-trial-v1' then
    return jsonb_build_object('status','update_required');
  end if;
  if (p_delivery = 'app_store' and not case when v_code.offer_mode = 'renewing_trial'
      then v_code.apple_trial_verified else v_code.apple_no_renew_verified end) or
    (p_delivery = 'gift' and (not v_code.gift_enabled or v_code.offer_mode <> 'gift')) or
    (p_delivery = 'play_store' and (v_code.offer_mode <> 'renewing_trial' or not v_code.play_trial_verified)) then
    return jsonb_build_object('status','platform_unavailable');
  end if;
  if v_existing.code_id is not null and (v_existing.code_id <> v_code.id or v_existing.delivery <> p_delivery) then
    return jsonb_build_object('status','already_claimed');
  end if;
  -- A pending store hand-off holds a seat. Counting only confirmed rows made the
  -- cap inert for store deliveries: reservations were unlimited and uncounted,
  -- so a code that went viral could confirm far past its limit. Abandoned
  -- hand-offs release their seat after a day so the cap cannot silently rot.
  -- The caller's own reservation is excluded: it already holds a seat, and
  -- counting it turned "Check creator code" into `exhausted` for exactly the
  -- users who filled the last seats and were mid-checkout.
  select count(*) into v_count from public.creator_promo_redemptions
    where code_id = v_code.id and user_id <> v_user
      and (confirmed_at is not null or claimed_at > now() - interval '24 hours');
  if v_count >= v_code.redemption_limit then return jsonb_build_object('status','exhausted'); end if;

  if p_delivery = 'gift' then
    -- A gift never touches a paying customer. `profiles.pro_plan` alone is NOT
    -- that signal: it shipped 2026-09-07 with no backfill, so it is null for
    -- almost every existing Pro account, and during the all-Pro promotion no
    -- other profiles column separates a payer from a comped user. A managed
    -- `recurring_payments` row with source='stash_pro' is what the subscription
    -- sync writes for a genuinely billed plan, so either signal blocks. This
    -- matters because the gift below writes creator_pro_until, which
    -- trg_protect_creator_pro_window then re-asserts against EVERY writer,
    -- including the RevenueCat webhook — so a wrongly granted window survives a
    -- refund or a cancellation for its whole length.
    if v_profile.is_pro and (
      v_profile.subscription_current_period_end is null or
      v_profile.pro_plan is not null or
      exists (select 1 from public.recurring_payments
              where user_id = v_user and source = 'stash_pro')) then
      return jsonb_build_object('status','already_pro');
    end if;
    -- HUNK 3. One calendar month (or the code's gift_days), starting on the later
    -- of: the code's own start date, the end of whatever free access the claimer
    -- already has, and now. The code's date is what lets a gift be claimed before
    -- the program opens without the window draining away during the all-Pro
    -- promotion — which is also what the claimer is told on screen. Including the
    -- promotion's own period end keeps the two aligned if the promotion is ever
    -- extended again.
    v_start := greatest(now(), v_code.starts_at,
      case when v_profile.is_pro then v_profile.subscription_current_period_end end);
    v_until := v_start + coalesce(make_interval(days => v_code.gift_days), interval '1 month');
    insert into public.creator_promo_redemptions(user_id, code_id, delivery, offer_mode, confirmed_at, starts_at, pro_until)
      values (v_user, v_code.id, 'gift', 'gift', now(), v_start, v_until);
    -- greatest() so a stored entitlement further in the future is never shortened
    -- (greatest(x, null) is x, so a null period end still takes the gift window).
    update public.profiles set creator_pro_until = v_until, is_pro = true,
      subscription_tier = 'pro', subscription_status = 'active',
      subscription_current_period_end = greatest(v_until, subscription_current_period_end)
      where id = v_user;
    return public.my_creator_promo();
  end if;

  insert into public.creator_promo_redemptions(user_id, code_id, delivery, offer_mode)
    values (v_user, v_code.id, p_delivery, v_code.offer_mode) on conflict (user_id) do nothing;
  -- This is a reservation/attribution only, NOT a successful redemption.
  return public.my_creator_promo() || jsonb_build_object(
    'apple_code', v_code.apple_code,
    'product_id', case when p_delivery = 'app_store' then v_code.apple_product_id else v_code.play_product_id end,
    'play_option_id', v_code.play_option_id);
end $function$;
