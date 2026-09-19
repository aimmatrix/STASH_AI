-- Gift creator codes become claimable BEFORE the creator program's launch date,
-- with the free month scheduled to begin when the claimer's current free access
-- ends. Until now a code entered before 2026-10-01 returned `not_started` — a
-- dead end for everyone arriving from a creator's post during the all-Pro
-- promotion, and the people most worth keeping.
--
-- Why gifts only. An App Store offer code or a Play offer starts its free month
-- the instant the store accepts it. A store redemption made today would burn the
-- whole month inside the promotion, while Stash is free for everyone anyway, and
-- neither store can queue one. So the pre-launch stop stays exactly as it was for
-- app_store and play_store. A gift is a server-owned window — a row and two dates
-- — so it can be promised now and begin on the day the code says.
--
-- Nothing has to run on launch day. The gift writes creator_pro_until at claim
-- time, and trg_protect_creator_pro_window re-asserts the entitlement against
-- every writer (including promo-end-reconcile, which sees no RevenueCat
-- subscription for a server gift) for as long as that window is in the future.
begin;

-- Clients send their own platform as the delivery (lib/creatorPromo.ts
-- platformDelivery(): iOS -> app_store, Android -> play_store, web -> gift). A
-- gift code with no verified Apple no-renew offer cannot be served that way, so
-- the code's mode decides, not the caller's platform. The rule lives here, in one
-- place, because two callers apply it: the screened wrapper compares a retry
-- against the delivery already stored on the claim, and the redemption itself
-- gates on delivery three separate times. If they disagreed about what a retry is
-- asking for, an iPhone re-entering its own gift code would be told the offer
-- belongs to someone else.
create function public.creator_promo_effective_delivery(p_code text, p_requested text)
returns text language sql stable set search_path = '' as $$
  select coalesce((
    select case
      when c.offer_mode = 'gift' and c.gift_enabled
        and not (p_requested = 'app_store' and c.apple_no_renew_verified)
      then 'gift' else p_requested end
    from public.creator_promo_codes c
    where c.code = upper(trim(p_code))), p_requested);
$$;
revoke all on function public.creator_promo_effective_delivery(text,text) from public, anon, authenticated;
grant execute on function public.creator_promo_effective_delivery(text,text) to service_role;

-- Unchanged from 20260909190000 except for the three marked hunks.
create or replace function public.redeem_creator_promo_unchecked(
  p_code text, p_delivery text, p_terms_version text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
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
    -- HUNK 3. One calendar month, starting on the later of: the code's own start
    -- date, the end of whatever free access the claimer already has, and now. The
    -- code's date is what lets a gift be claimed before the program opens without
    -- the month draining away during the all-Pro promotion — which is also what
    -- the claimer is told on screen. Including the promotion's own period end
    -- keeps the two aligned if the promotion is ever extended again.
    v_start := greatest(now(), v_code.starts_at,
      case when v_profile.is_pro then v_profile.subscription_current_period_end end);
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
revoke all on function public.redeem_creator_promo_unchecked(text,text,text) from public, anon, authenticated;

-- Unchanged from 20260914010000 except for the one marked hunk.
create or replace function public.redeem_creator_promo_screened(
  p_user uuid, p_code text, p_delivery text, p_terms_version text,
  p_email_hash text, p_installation_hash text, p_ip_hash text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb; v_score integer := 0; v_attempts integer; v_ip_count integer; v_device_count integer;
  v_key text; v_existing boolean; v_existing_code text; v_existing_delivery text;
begin
  if not exists(select 1 from auth.users where id = p_user and not coalesce(is_anonymous,false)
      and email_confirmed_at is not null) then return jsonb_build_object('status','verification_required'); end if;
  if p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' or
     p_installation_hash is null or p_installation_hash !~ '^[0-9a-f]{64}$' or
     (p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$') then
    return jsonb_build_object('status','risk_unavailable');
  end if;
  insert into public.creator_promo_risk_requests(user_id) values(p_user)
  on conflict(user_id) do update set
    attempts = case when creator_promo_risk_requests.window_start < now() - interval '15 minutes' then 1 else creator_promo_risk_requests.attempts + 1 end,
    window_start = case when creator_promo_risk_requests.window_start < now() - interval '15 minutes' then now() else creator_promo_risk_requests.window_start end
  returning attempts into v_attempts;
  if v_attempts > 10 then return jsonb_build_object('status','rate_limited'); end if;

  -- Lock all signals in a deterministic order, across codes and accounts.
  -- Scoring and reservation are one transaction: parallel claims cannot both
  -- observe an unused identity and then both award a gift.
  for v_key in select distinct unnest(array['email:' || p_email_hash, 'device:' || p_installation_hash, 'ip:' || p_ip_hash]) order by 1 loop
    if v_key is not null then perform pg_advisory_xact_lock(hashtextextended(v_key, 0)); end if;
  end loop;
  -- HUNK. Settle the delivery the same way the redemption will, before comparing
  -- it with the one already stored. A gift is recorded as delivery='gift' whatever
  -- platform asked for it, so without this an iPhone re-entering its own gift code
  -- sends 'app_store', fails the comparison below, and is told the offer belongs
  -- to another claim.
  p_delivery := public.creator_promo_effective_delivery(p_code, p_delivery);
  -- Eligibility is global across creators and never resets when an offer ends.
  -- The per-user request row above serializes concurrent requests even when
  -- the caller changes device/IP. A same-code retry may recover its original
  -- claim; it must never reserve or award a second offer.
  select c.code, r.delivery into v_existing_code, v_existing_delivery
    from public.creator_promo_redemptions r
    join public.creator_promo_codes c on c.id = r.code_id where r.user_id = p_user;
  v_existing := found;
  if v_existing and (v_existing_code is distinct from upper(trim(p_code))
      or v_existing_delivery is distinct from p_delivery) then
    update public.creator_promo_risk_requests set last_decision = 'already_claimed' where user_id = p_user;
    return jsonb_build_object('status','already_claimed');
  end if;
  if not v_existing then
    -- Use Auth's immutable signup date, never the editable profile timestamp.
    -- Previously reserved store checkouts may still finish after day 30.
    if not exists(select 1 from auth.users where id = p_user
        and created_at >= now() - interval '30 days') then
      update public.creator_promo_risk_requests set last_decision = 'not_eligible' where user_id = p_user;
      return jsonb_build_object('status','not_eligible');
    end if;
    if exists(select 1 from public.creator_promo_risk_claims where email_hash = p_email_hash
        and expires_at > now() and (confirmed or claimed_at > now() - interval '24 hours')) then v_score := 100; end if;
    select count(*) into v_device_count from public.creator_promo_risk_claims where installation_hash = p_installation_hash
        and user_id <> p_user and expires_at > now() and (confirmed or claimed_at > now() - interval '24 hours');
    -- A store trial has a second line of defence: Apple and Google each allow
    -- one introductory offer per store account, whoever asks. A gift has none —
    -- no store account, no payment method, no receipt — so the install is the
    -- only thing tying two claims to one person, and one reuse is already the
    -- whole attack. Sign up, claim, sign up again on the same phone under a
    -- second address and the softer ladder scored 60, granting a second free
    -- month; only the third account was stopped.
    v_score := v_score + case
      when p_delivery = 'gift' and v_device_count >= 1 then 80
      when v_device_count >= 2 then 80 when v_device_count = 1 then 60 else 0 end;
    select count(*) into v_ip_count from public.creator_promo_risk_claims
      where ip_hash = p_ip_hash and claimed_at > now() - interval '24 hours' and user_id <> p_user;
    v_score := least(100, v_score + case when v_ip_count >= 10 then 40 when v_ip_count >= 3 then 20 else 0 end);
  end if;
  update public.creator_promo_risk_requests set last_score = v_score,
    last_decision = case when v_score >= 80 then 'trial_not_eligible' else 'screened' end where user_id = p_user;
  if v_score >= 80 then return jsonb_build_object('status','trial_not_eligible'); end if;

  -- Only this service-role-only function supplies identity to the original
  -- auth.uid()-scoped implementation. The handler obtains it via auth.getUser.
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  v_result := public.redeem_creator_promo_unchecked(p_code, p_delivery, p_terms_version);
  if v_result->>'status' in ('pending','confirmed') then
    insert into public.creator_promo_risk_claims(user_id,email_hash,installation_hash,ip_hash,score,confirmed)
    values(p_user,p_email_hash,p_installation_hash,p_ip_hash,v_score,v_result->>'status' = 'confirmed')
    on conflict(user_id) do nothing;
  end if;
  return v_result;
end $$;
revoke all on function public.redeem_creator_promo_screened(uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.redeem_creator_promo_screened(uuid,text,text,text,text,text,text) to service_role;

-- A claim made before the code's start date is redeemed but not yet running, and
-- `pro_until > now()` alone cannot tell the two apart — it counted every gift
-- banked for October as an offer window already burning. Split them, so the one
-- report an operator has says what is actually happening on any given day.
create or replace view public.creator_promo_report with (security_invoker = true) as
select c.id, c.code, p.name as creator, p.status as creator_status, c.status, c.offer_mode,
  c.starts_at, c.expires_at, c.redemption_limit,
  count(r.user_id) filter (where r.confirmed_at is null) as pending,
  count(r.user_id) filter (where r.confirmed_at is not null) as redeemed,
  count(r.user_id) filter (where r.starts_at <= now() and r.pro_until > now()) as offer_windows_active,
  count(r.user_id) filter (where r.starts_at > now()) as offer_windows_scheduled
from public.creator_promo_codes c join public.creator_partners p on p.id = c.creator_id
left join public.creator_promo_redemptions r on r.code_id = c.id
group by c.id, p.id;

commit;
