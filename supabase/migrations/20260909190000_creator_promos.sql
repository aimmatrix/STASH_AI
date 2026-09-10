-- Creator promo codes: one month of Stash Pro for new users who enter a
-- creator's code (e.g. JSMCC). Two offer modes per code:
--   renewing_trial  native 1-month free trial (App Store offer code / Play
--                   offer) that renews at the store price unless cancelled.
--                   The store owns billing; this schema only attributes and
--                   confirms receipt-backed redemptions.
--   gift            server-owned 1-month Pro window with no store checkout,
--                   no payment method and no renewal.
-- No RPC here starts, cancels or modifies billing. Client-callable RPCs are
-- scoped to the caller's own row; everything else is service_role only.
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

create table public.creator_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  contact text,
  status text not null default 'agreed' check (status in ('prospect','agreed','paused')),
  created_at timestamptz not null default now()
);

create table public.creator_promo_codes (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creator_partners(id),
  code text not null unique check (code ~ '^[A-Z0-9]{4,32}$'),
  status text not null default 'draft' check (status in ('draft','active','paused')),
  offer_mode text not null default 'renewing_trial' check (offer_mode in ('gift','renewing_trial')),
  starts_at timestamptz not null default greatest(now(), public.creator_promos_launch_at()),
  expires_at timestamptz,
  redemption_limit integer not null default 1000 check (redemption_limit between 1 and 1000000),
  -- App Store: the custom offer code created under the 1-MONTH offer in ASC.
  apple_code text unique check (apple_code ~ '^[A-Z0-9]{4,64}$'),
  apple_offer_reference text,
  apple_product_id text,
  -- gift mode: an operator verified the ASC offer is FREE, 1 month, auto-renew DISABLED.
  apple_no_renew_verified boolean not null default false,
  -- renewing_trial mode: an operator verified the ASC offer is a 1-month free trial.
  apple_trial_verified boolean not null default false,
  -- Google Play (renewing_trial only): base plan product, subscription option and offer ids.
  play_product_id text,
  play_option_id text,
  play_offer_id text,
  play_trial_verified boolean not null default false,
  -- gift mode: Android/web server gift enabled.
  gift_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  constraint creator_program_launch check (starts_at >= public.creator_promos_launch_at()),
  check (expires_at is null or expires_at > starts_at),
  constraint creator_gift_apple_config check (not apple_no_renew_verified or
    (offer_mode = 'gift' and apple_code is not null and apple_offer_reference is not null and
     apple_product_id is not null and length(trim(apple_offer_reference)) > 0 and
     length(trim(apple_product_id)) > 0)),
  constraint creator_trial_no_gift check (offer_mode <> 'renewing_trial' or (not gift_enabled and not apple_no_renew_verified)),
  constraint creator_trial_apple_config check (not apple_trial_verified or (offer_mode = 'renewing_trial' and
    apple_code is not null and apple_product_id is not null and length(trim(apple_product_id)) > 0 and
    apple_offer_reference is not null and length(trim(apple_offer_reference)) > 0)),
  constraint creator_trial_play_config check (not play_trial_verified or (offer_mode = 'renewing_trial' and
    play_product_id is not null and length(trim(play_product_id)) > 0 and play_option_id is not null and
    length(trim(play_option_id)) > 0 and play_offer_id is not null and length(trim(play_offer_id)) > 0)),
  constraint creator_code_ready check (status <> 'active' or
    (offer_mode = 'gift' and (gift_enabled or apple_no_renew_verified)) or
    (offer_mode = 'renewing_trial' and (apple_trial_verified or play_trial_verified)))
);

create table public.creator_promo_redemptions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code_id uuid not null references public.creator_promo_codes(id),
  delivery text not null check (delivery in ('gift','app_store','play_store')),
  offer_mode text not null default 'gift' check (offer_mode in ('gift','renewing_trial')),
  claimed_at timestamptz not null default now(),
  confirmed_at timestamptz,
  starts_at timestamptz,
  pro_until timestamptz,
  store_transaction_id text unique,
  original_transaction_id text,
  store_event_id text unique,
  check (confirmed_at is null or (starts_at is not null and pro_until > starts_at))
);
create index creator_promo_redemptions_code_idx on public.creator_promo_redemptions(code_id);

create table public.creator_promo_attempts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_start timestamptz not null default now(),
  attempts integer not null default 1
);

-- Retain only the fields needed for creator conversion reporting. Events may
-- precede trial confirmation; reports join by the original store transaction.
create table public.creator_subscription_events (
  event_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  store text not null check (store in ('APP_STORE','PLAY_STORE')),
  original_transaction_id text not null,
  product_id text not null,
  event_type text not null,
  event_at timestamptz not null,
  purchased_at timestamptz,
  price numeric,
  cancel_reason text,
  received_at timestamptz not null default now()
);
create index creator_event_subscription on public.creator_subscription_events(store, original_transaction_id, event_at);

alter table public.creator_partners enable row level security;
alter table public.creator_promo_codes enable row level security;
alter table public.creator_promo_redemptions enable row level security;
alter table public.creator_promo_attempts enable row level security;
alter table public.creator_subscription_events enable row level security;
revoke all on public.creator_partners, public.creator_promo_codes, public.creator_promo_redemptions,
  public.creator_promo_attempts, public.creator_subscription_events from public, anon, authenticated;
grant all on public.creator_partners, public.creator_promo_codes,
  public.creator_promo_redemptions, public.creator_promo_attempts to service_role;
grant select, insert on public.creator_subscription_events to service_role;

-- Preserve promised terms/attribution once a code has been claimed.
create function public.lock_claimed_creator_terms() returns trigger language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'status' - 'starts_at' - 'expires_at' - 'redemption_limit') is distinct from
     (to_jsonb(old) - 'status' - 'starts_at' - 'expires_at' - 'redemption_limit') and
     exists (select 1 from public.creator_promo_redemptions where code_id = old.id) then
    raise exception 'Create a new code to change terms after a claim';
  end if;
  return new;
end $$;
create trigger creator_lock_claimed_terms before update on public.creator_promo_codes
  for each row execute function public.lock_claimed_creator_terms();
revoke all on function public.lock_claimed_creator_terms() from public, anon, authenticated;

-- Server gift window on the profile. Additive to the existing entitlement
-- guard: clients can never write it, and it never replaces that guard.
alter table public.profiles add column creator_pro_until timestamptz;
create function public.guard_creator_pro_window() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_op = 'INSERT' then new.creator_pro_until := null;
    else new.creator_pro_until := old.creator_pro_until; end if;
  end if;
  return new;
end $$;
create trigger trg_guard_creator_pro_window before insert or update on public.profiles
  for each row execute function public.guard_creator_pro_window();

-- Compose with the existing gift protectors after the client-write guards.
-- Preserve a real lifetime purchase's NULL expiry.
create function public.protect_creator_pro_window() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.creator_pro_until > now() and coalesce(new.pro_plan, '') <> 'lifetime' then
    new.is_pro := true;
    new.subscription_tier := 'pro';
    new.subscription_current_period_end := greatest(new.subscription_current_period_end, new.creator_pro_until);
    if coalesce(new.subscription_status, '') not in ('active','trialing','past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end $$;
create trigger trg_protect_creator_pro_window before update on public.profiles
  for each row execute function public.protect_creator_pro_window();
revoke all on function public.guard_creator_pro_window(), public.protect_creator_pro_window() from public, anon, authenticated;

create function public.my_creator_promo() returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object(
    'status', case when r.confirmed_at is null then 'pending' else 'confirmed' end,
    'code', c.code, 'creator', p.name, 'delivery', r.delivery, 'offer_mode', r.offer_mode,
    'pro_until', r.pro_until, 'starts_at', r.starts_at)
    from public.creator_promo_redemptions r
    join public.creator_promo_codes c on c.id = r.code_id
    join public.creator_partners p on p.id = c.creator_id
    where r.user_id = auth.uid()), jsonb_build_object('status','none'));
$$;

create function public.redeem_creator_promo(p_code text, p_delivery text, p_terms_version text default null) returns jsonb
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
  -- Do not reserve a seat or open native checkout before launch. App Store and
  -- Play trials begin immediately when redeemed and cannot be safely queued,
  -- so this hard boundary prevents overlap with the all-Pro promotion.
  if v_code.starts_at > now() then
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
    -- One calendar month, added after any current free access.
    v_start := greatest(now(), case when v_profile.is_pro then v_profile.subscription_current_period_end end);
    v_until := v_start + interval '1 month';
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
end $$;

-- Google Play product ids reach the webhook as `<subscription_id>:<base_plan_id>`
-- (RevenueCat, products set up after Feb 2023). Operators may store either the
-- bare subscription id or the full form; a receipt matches both. NULL never matches.
create function public.creator_play_product_matches(p_product text, p_configured text)
returns boolean language sql immutable set search_path = '' as $$
  select p_product is not null and p_configured is not null and
    (p_product = p_configured or split_part(p_product, ':', 1) = p_configured);
$$;
revoke all on function public.creator_play_product_matches(text, text) from public, anon, authenticated;

-- Called by the RevenueCat webhook (service_role) with a receipt-backed, free,
-- offer-tagged store transaction. p_sandbox may only be true for SANDBOX events
-- on a staging project: store sandboxes compress a month into minutes, so the
-- duration window is skipped there and nowhere else.
-- Returns the confirmed offer_mode ('gift' | 'renewing_trial'), or NULL when the
-- event does not confirm anything. The caller needs the mode: a gift is not a
-- purchase and must not trigger a purchase receipt email, whereas a renewing
-- trial genuinely is the start of a subscription.
create function public.confirm_creator_store_promo(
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
  -- One calendar month: 28 to 31 days. Two hours of slack, not one: a February
  -- month spanning a daylight-saving shift is exactly 27d23h, which a 1h
  -- tolerance accepts with zero margin and any store rounding then rejects.
  if not coalesce(p_sandbox, false) and
    (p_until - p_start < interval '27 days 22 hours' or p_until - p_start > interval '31 days 2 hours') then
    return null;
  end if;
  select * into v_claim from public.creator_promo_redemptions where user_id = p_user_id for update;
  if not found or v_claim.delivery not in ('app_store','play_store') then return null; end if;
  if p_start < v_claim.claimed_at - interval '5 minutes' then return null; end if;
  select * into v_code from public.creator_promo_codes where id = v_claim.code_id;
  if v_claim.delivery = 'app_store' then
    -- RevenueCat forwards Apple's offerIdentifier: the offer reference name or
    -- the custom code. Reference names are operator-typed, so compare case-free.
    if p_store <> 'APP_STORE' or not (case when v_claim.offer_mode = 'renewing_trial'
      then v_code.apple_trial_verified else v_code.apple_no_renew_verified end) or
      p_product is distinct from v_code.apple_product_id or p_offer is null or
      upper(p_offer) not in (upper(v_code.apple_offer_reference), v_code.apple_code) then return null; end if;
  else
    -- Google Play: RevenueCat reports the product as `<subscription_id>:<base_plan_id>`
    -- (either form is accepted), and its `offer_code` is a Play PROMOTION code,
    -- not the subscription offer id — so a creator trial bought as a
    -- SubscriptionOption arrives with no offer at all. Requiring one stranded
    -- every Android redeemer as pending. Proof here is the pending play_store
    -- claim this account opened, a free receipt on the verified product, the
    -- one-month window and the claim-time check above; a present code must
    -- still match, so a stray Play promotion code confirms nothing.
    if p_store <> 'PLAY_STORE' or not v_code.play_trial_verified or
      not public.creator_play_product_matches(p_product, v_code.play_product_id) or
      (p_offer is not null and upper(p_offer) is distinct from upper(v_code.play_offer_id)) then return null; end if;
  end if;
  -- A retry of the SAME transaction is idempotent and re-reports its mode; a
  -- DIFFERENT transaction on an already-confirmed claim confirms nothing.
  if v_claim.confirmed_at is not null then
    return case when v_claim.store_transaction_id = p_transaction_id then v_claim.offer_mode end;
  end if;
  -- Accept late confirmations after pause/expiry: the store already accepted
  -- the transaction. Store-side limits are authoritative for native codes.
  begin
    update public.creator_promo_redemptions set confirmed_at = now(), starts_at = p_start, pro_until = p_until,
      original_transaction_id = coalesce(p_original_transaction_id, p_transaction_id),
      store_event_id = p_event_id, store_transaction_id = p_transaction_id
      where user_id = p_user_id;
  exception when unique_violation then
    -- Restoring the same store transaction onto another Stash account must not
    -- double-credit a creator or poison the webhook retry queue forever.
    return null;
  end;
  return v_claim.offer_mode;
end $$;

create function public.record_creator_subscription_event(p_user_id uuid, p_event_id text, p_store text,
  p_original_transaction_id text, p_product text, p_type text, p_at timestamptz,
  p_purchased_at timestamptz, p_price numeric, p_cancel_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_type not in ('INITIAL_PURCHASE','RENEWAL','CANCELLATION','UNCANCELLATION','EXPIRATION','BILLING_ISSUE') or
    p_store not in ('APP_STORE','PLAY_STORE') or p_event_id is null or p_original_transaction_id is null or p_at is null then
    return false;
  end if;
  -- Only subscriptions that started from a creator trial claim are recorded.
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

create function public.issue_creator_promo(p_name text, p_code text, p_options jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_creator uuid; v_code public.creator_promo_codes%rowtype;
begin
  -- Issuance is atomic. A duplicate code or bad configuration leaves no orphan
  -- creator, and service operators may add subsequent codes to the same creator.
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

-- Client RPCs: scoped to auth.uid(). New functions are service_role-only by
-- default in this project, so the authenticated grants below are required.
revoke all on function public.my_creator_promo(), public.redeem_creator_promo(text,text,text) from public, anon;
grant execute on function public.my_creator_promo(), public.redeem_creator_promo(text,text,text) to authenticated;
revoke all on function
  public.confirm_creator_store_promo(uuid,text,text,text,text,timestamptz,timestamptz,text,text,boolean),
  public.record_creator_subscription_event(uuid,text,text,text,text,text,timestamptz,timestamptz,numeric,text),
  public.issue_creator_promo(text,text,jsonb) from public, anon, authenticated;
grant execute on function
  public.confirm_creator_store_promo(uuid,text,text,text,text,timestamptz,timestamptz,text,text,boolean),
  public.record_creator_subscription_event(uuid,text,text,text,text,text,timestamptz,timestamptz,numeric,text),
  public.issue_creator_promo(text,text,jsonb) to service_role;

-- Server-only operational reports; no user identities or contact details exposed.
create view public.creator_promo_report with (security_invoker = true) as
select c.id, c.code, p.name as creator, p.status as creator_status, c.status, c.offer_mode,
  c.starts_at, c.expires_at, c.redemption_limit,
  count(r.user_id) filter (where r.confirmed_at is null) as pending,
  count(r.user_id) filter (where r.confirmed_at is not null) as redeemed,
  count(r.user_id) filter (where r.pro_until > now()) as offer_windows_active
from public.creator_promo_codes c join public.creator_partners p on p.id = c.creator_id
left join public.creator_promo_redemptions r on r.code_id = c.id
group by c.id, p.id;

create view public.creator_trial_outcomes with (security_invoker = true) as
select r.user_id, r.code_id, r.starts_at, r.pro_until,
  exists (select 1 from public.creator_subscription_events e
    where e.store = case r.delivery when 'app_store' then 'APP_STORE' else 'PLAY_STORE' end
    and e.user_id = r.user_id and e.original_transaction_id = r.original_transaction_id and e.event_type = 'CANCELLATION'
    and e.cancel_reason = 'UNSUBSCRIBE' and e.event_at >= r.starts_at and e.event_at < r.pro_until) as cancelled_during_trial,
  exists (select 1 from public.creator_subscription_events e
    where e.store = case r.delivery when 'app_store' then 'APP_STORE' else 'PLAY_STORE' end
    and e.user_id = r.user_id and e.original_transaction_id = r.original_transaction_id and e.event_type = 'RENEWAL' and e.price > 0
    and e.purchased_at >= r.pro_until - interval '1 hour') as converted_to_paid,
  exists (select 1 from public.creator_subscription_events e
    where e.store = case r.delivery when 'app_store' then 'APP_STORE' else 'PLAY_STORE' end
    and e.user_id = r.user_id and e.original_transaction_id = r.original_transaction_id and e.event_type = 'EXPIRATION'
    and e.event_at >= r.pro_until) as expiration_observed
from public.creator_promo_redemptions r where r.offer_mode = 'renewing_trial' and r.confirmed_at is not null;

create view public.creator_trial_report with (security_invoker = true) as
select c.code, p.name as creator, c.status, c.redemption_limit,
  (select count(*) from public.creator_promo_redemptions r where r.code_id = c.id and r.confirmed_at is null) as pending_checkouts,
  count(o.user_id) as trials_started,
  count(o.user_id) filter (where o.cancelled_during_trial) as cancelled_during_trial,
  count(o.user_id) filter (where o.converted_to_paid) as paid_conversions,
  count(o.user_id) filter (where o.pro_until > now() and not o.converted_to_paid) as trials_in_progress,
  count(o.user_id) filter (where o.expiration_observed and not o.converted_to_paid) as expired_without_payment,
  count(o.user_id) filter (where o.pro_until <= now() and not o.expiration_observed and not o.converted_to_paid) as awaiting_store_outcome
from public.creator_promo_codes c join public.creator_partners p on p.id = c.creator_id
left join public.creator_trial_outcomes o on o.code_id = c.id where c.offer_mode = 'renewing_trial'
group by c.id, p.name;

revoke all on public.creator_promo_report, public.creator_trial_outcomes, public.creator_trial_report from public, anon, authenticated;
grant select on public.creator_promo_report, public.creator_trial_outcomes, public.creator_trial_report to service_role;

notify pgrst, 'reload schema';
commit;
