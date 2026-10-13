-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260910182906; name creator_promos_launch_gate_and_play_matching; statements array length 1, joined with newlines

-- Incremental delta on top of the already-applied creator_promos migration
-- (schema_migrations version 20260910033651). The checked-in file
-- supabase/migrations/20260909190000_creator_promos.sql was hardened after
-- that apply (launch-date gate, Play product-id matching, re-check-own-claim
-- fixes); this delta brings the live DB to match that file exactly, without
-- re-creating objects that already exist. creator_partners/creator_promo_codes
-- have zero rows live, so the new non-overlapping-launch constraint is safe.
begin;

-- Creator offers launch only after the all-Pro promotion ends. Keeping the
-- boundary in one function makes the table default, constraint and issuance
-- RPC agree, so an operator cannot accidentally start JSMCC early.
create function public.creator_promos_launch_at() returns timestamptz
language sql immutable set search_path = '' as $$
  select timestamptz '2026-10-01 00:00:00+00';
$$;
revoke all on function public.creator_promos_launch_at() from public, anon, authenticated;
grant execute on function public.creator_promos_launch_at() to service_role;

alter table public.creator_promo_codes
  alter column starts_at set default greatest(now(), public.creator_promos_launch_at());
alter table public.creator_promo_codes
  add constraint creator_program_launch check (starts_at >= public.creator_promos_launch_at());

-- Google Play product ids reach the webhook as `<subscription_id>:<base_plan_id>`
-- (RevenueCat, products set up after Feb 2023). Operators may store either the
-- bare subscription id or the full form; a receipt matches both. NULL never matches.
create function public.creator_play_product_matches(p_product text, p_configured text)
returns boolean language sql immutable set search_path = '' as $$
  select p_product is not null and p_configured is not null and
    (p_product = p_configured or split_part(p_product, ':', 1) = p_configured);
$$;
revoke all on function public.creator_play_product_matches(text, text) from public, anon, authenticated;

create or replace function public.redeem_creator_promo(p_code text, p_delivery text, p_terms_version text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
  if v_code.starts_at > now() then
    return jsonb_build_object('status','not_started', 'starts_at', v_code.starts_at);
  end if;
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
  select count(*) into v_count from public.creator_promo_redemptions
    where code_id = v_code.id and user_id <> v_user
      and (confirmed_at is not null or claimed_at > now() - interval '24 hours');
  if v_count >= v_code.redemption_limit then return jsonb_build_object('status','exhausted'); end if;

  if p_delivery = 'gift' then
    if v_profile.is_pro and (
      v_profile.subscription_current_period_end is null or
      v_profile.pro_plan is not null or
      exists (select 1 from public.recurring_payments
              where user_id = v_user and source = 'stash_pro')) then
      return jsonb_build_object('status','already_pro');
    end if;
    v_start := greatest(now(), case when v_profile.is_pro then v_profile.subscription_current_period_end end);
    v_until := v_start + interval '1 month';
    insert into public.creator_promo_redemptions(user_id, code_id, delivery, offer_mode, confirmed_at, starts_at, pro_until)
      values (v_user, v_code.id, 'gift', 'gift', now(), v_start, v_until);
    update public.profiles set creator_pro_until = v_until, is_pro = true,
      subscription_tier = 'pro', subscription_status = 'active',
      subscription_current_period_end = greatest(v_until, subscription_current_period_end)
      where id = v_user;
    return public.my_creator_promo();
  end if;

  insert into public.creator_promo_redemptions(user_id, code_id, delivery, offer_mode)
    values (v_user, v_code.id, p_delivery, v_code.offer_mode) on conflict (user_id) do nothing;
  return public.my_creator_promo() || jsonb_build_object(
    'apple_code', v_code.apple_code,
    'product_id', case when p_delivery = 'app_store' then v_code.apple_product_id else v_code.play_product_id end,
    'play_option_id', v_code.play_option_id);
end $$;

create or replace function public.confirm_creator_store_promo(
  p_user_id uuid, p_offer text, p_product text, p_event_id text,
  p_transaction_id text, p_start timestamptz, p_until timestamptz,
  p_store text default 'APP_STORE', p_original_transaction_id text default null,
  p_sandbox boolean default false
) returns text language plpgsql security definer set search_path = '' as $$
declare v_claim public.creator_promo_redemptions%rowtype; v_code public.creator_promo_codes%rowtype;
begin
  if p_event_id is null or p_transaction_id is null or p_start is null or p_until is null or p_until <= p_start then
    return null;
  end if;
  if not coalesce(p_sandbox, false) and
    (p_until - p_start < interval '27 days 22 hours' or p_until - p_start > interval '31 days 2 hours') then
    return null;
  end if;
  select * into v_claim from public.creator_promo_redemptions where user_id = p_user_id for update;
  if not found or v_claim.delivery not in ('app_store','play_store') then return null; end if;
  if p_start < v_claim.claimed_at - interval '5 minutes' then return null; end if;
  select * into v_code from public.creator_promo_codes where id = v_claim.code_id;
  if v_claim.delivery = 'app_store' then
    if p_store <> 'APP_STORE' or not (case when v_claim.offer_mode = 'renewing_trial'
      then v_code.apple_trial_verified else v_code.apple_no_renew_verified end) or
      p_product is distinct from v_code.apple_product_id or p_offer is null or
      upper(p_offer) not in (upper(v_code.apple_offer_reference), v_code.apple_code) then return null; end if;
  else
    if p_store <> 'PLAY_STORE' or not v_code.play_trial_verified or
      not public.creator_play_product_matches(p_product, v_code.play_product_id) or
      (p_offer is not null and upper(p_offer) is distinct from upper(v_code.play_offer_id)) then return null; end if;
  end if;
  if v_claim.confirmed_at is not null then
    return case when v_claim.store_transaction_id = p_transaction_id then v_claim.offer_mode end;
  end if;
  begin
    update public.creator_promo_redemptions set confirmed_at = now(), starts_at = p_start, pro_until = p_until,
      original_transaction_id = coalesce(p_original_transaction_id, p_transaction_id),
      store_event_id = p_event_id, store_transaction_id = p_transaction_id
      where user_id = p_user_id;
  exception when unique_violation then
    return null;
  end;
  return v_claim.offer_mode;
end $$;

create or replace function public.record_creator_subscription_event(p_user_id uuid, p_event_id text, p_store text,
  p_original_transaction_id text, p_product text, p_type text, p_at timestamptz,
  p_purchased_at timestamptz, p_price numeric, p_cancel_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_type not in ('INITIAL_PURCHASE','RENEWAL','CANCELLATION','UNCANCELLATION','EXPIRATION','BILLING_ISSUE') or
    p_store not in ('APP_STORE','PLAY_STORE') or p_event_id is null or p_original_transaction_id is null or p_at is null then
    return false;
  end if;
  if not exists (select 1 from public.creator_promo_redemptions r join public.creator_promo_codes c on c.id = r.code_id
    where r.user_id = p_user_id and r.offer_mode = 'renewing_trial' and p_at >= r.claimed_at - interval '5 minutes' and
    ((r.delivery = 'app_store' and p_store = 'APP_STORE' and c.apple_product_id = p_product) or
     (r.delivery = 'play_store' and p_store = 'PLAY_STORE' and public.creator_play_product_matches(p_product, c.play_product_id)))) then
    return false;
  end if;
  insert into public.creator_subscription_events(event_id, user_id, store, original_transaction_id, product_id,
    event_type, event_at, purchased_at, price, cancel_reason)
  values (p_event_id, p_user_id, p_store, p_original_transaction_id, p_product, p_type, p_at, p_purchased_at, p_price, p_cancel_reason)
  on conflict (event_id) do nothing;
  return true;
end $$;

create or replace function public.issue_creator_promo(p_name text, p_code text, p_options jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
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
    play_product_id, play_option_id, play_offer_id, play_trial_verified, gift_enabled)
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
    coalesce((p_options->>'gift_enabled')::boolean, false)) returning * into v_code;
  return jsonb_build_object('creator_id', v_creator, 'code_id', v_code.id, 'code', v_code.code,
    'status', v_code.status, 'offer_mode', v_code.offer_mode);
end $$;

notify pgrst, 'reload schema';
commit;
