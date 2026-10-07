-- Creator renewing trials with a custom length (first use: QUIET = 7 days, card-backed).
-- APPLIED to inilmwnucqhxdnznlidt on 2026-10-07 (live version 20261007231236) as migration "creator_trial_days", via MCP apply_migration by NAME,
-- never `supabase db push`. It is backward compatible with every client already
-- in the field: an old build ignores the new trial_days field.
--
-- Until now a renewing (store-billed) creator trial was hardwired to one calendar
-- month: confirm_creator_store_promo only accepted a receipt spanning 27d22h-31d2h.
-- trial_days is an optional per-code override for a renewing trial: NULL keeps the
-- month, so every existing code (JSMCC, HAMZIZI, any future month trial) behaves
-- exactly as before. gift_days is the same idea for server gifts and is untouched.
--
-- What changes (all four bodies below are the LIVE definitions pulled 2026-10-07
-- from inilmwnucqhxdnznlidt, with only the trial_days lines added):
--   * creator_promo_codes.trial_days + a CHECK. Renewing trials only; 2-366 (the
--     app words it in plural days, and a one-day offer is not a store option); and
--     never together with a verified Play trial, because the app only knows how
--     to start a one-month Play phase, so a 7-day Play code would strand every
--     Android redeemer as pending. A 7-day offer is iPhone-only until Play is
--     generalised.
--   * confirm_creator_store_promo: the receipt window is now taken from the
--     code. The coarse 22h-31d2h sanity check stays BEFORE the claim row lock
--     (cheap rejects take no lock); the exact window (trial_days +/- 2h, else the
--     old month) is checked once the code is known. Sandbox still skips it.
--   * issue_creator_promo accepts trial_days; my_creator_promo returns it so the
--     app can say "7 days" instead of "month".
--   lock_claimed_creator_terms already freezes trial_days once a code has a claim
--   (it is not one of the editable columns).
--
-- Rollback: re-run the live bodies of the three functions without trial_days
-- (the gift_days versions are in 20261007120000_creator_gift_days.sql and the
-- original confirm body is in 20260909190000_creator_promos.sql), then
--   alter table public.creator_promo_codes drop constraint creator_trial_days_valid;
--   alter table public.creator_promo_codes drop column trial_days;
-- Drop the column only after no code uses it.

alter table public.creator_promo_codes
  add column if not exists trial_days integer;

alter table public.creator_promo_codes
  drop constraint if exists creator_trial_days_valid;
alter table public.creator_promo_codes
  add constraint creator_trial_days_valid
  check (trial_days is null or (
    offer_mode = 'renewing_trial' and trial_days between 2 and 366 and play_trial_verified is not true));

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
    play_product_id, play_option_id, play_offer_id, play_trial_verified, gift_enabled, gift_days, trial_days)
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
    (p_options->>'gift_days')::integer,
    (p_options->>'trial_days')::integer) returning * into v_code;
  return jsonb_build_object('creator_id', v_creator, 'code_id', v_code.id, 'code', v_code.code,
    'status', v_code.status, 'offer_mode', v_code.offer_mode, 'gift_days', v_code.gift_days,
    'trial_days', v_code.trial_days);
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
    'pro_until', r.pro_until, 'starts_at', r.starts_at, 'gift_days', c.gift_days,
    'trial_days', c.trial_days)
    from public.creator_promo_redemptions r
    join public.creator_promo_codes c on c.id = r.code_id
    join public.creator_partners p on p.id = c.creator_id
    where r.user_id = auth.uid()), jsonb_build_object('status','none'));
$function$;

CREATE OR REPLACE FUNCTION public.confirm_creator_store_promo(p_user_id uuid, p_offer text, p_product text, p_event_id text, p_transaction_id text, p_start timestamp with time zone, p_until timestamp with time zone, p_store text DEFAULT 'APP_STORE'::text, p_original_transaction_id text DEFAULT NULL::text, p_sandbox boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_claim public.creator_promo_redemptions%rowtype; v_code public.creator_promo_codes%rowtype;
begin
  if p_event_id is null or p_transaction_id is null or p_start is null or p_until is null or p_until <= p_start then
    return null;
  end if;
  -- Coarse sanity before any row is locked: no creator offer is shorter than a
  -- day or longer than a calendar month. The exact window for THIS code follows.
  if not coalesce(p_sandbox, false) and
    (p_until - p_start < interval '22 hours' or p_until - p_start > interval '31 days 2 hours') then
    return null;
  end if;
  select * into v_claim from public.creator_promo_redemptions where user_id = p_user_id for update;
  if not found or v_claim.delivery not in ('app_store','play_store') then return null; end if;
  if p_start < v_claim.claimed_at - interval '5 minutes' then return null; end if;
  select * into v_code from public.creator_promo_codes where id = v_claim.code_id;
  -- Exact window. A trial with its own length (trial_days, +/- 2h like the
  -- month) is held to that length; everything else keeps the calendar month.
  if not coalesce(p_sandbox, false) then
    if v_claim.offer_mode = 'renewing_trial' and v_code.trial_days is not null then
      if p_until - p_start < make_interval(days => v_code.trial_days) - interval '2 hours' or
         p_until - p_start > make_interval(days => v_code.trial_days) + interval '2 hours' then
        return null;
      end if;
    elsif p_until - p_start < interval '27 days 22 hours' or p_until - p_start > interval '31 days 2 hours' then
      return null;
    end if;
  end if;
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
end $function$;
