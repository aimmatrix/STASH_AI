-- Free-access hardening (2026-10-08). APPLIED to inilmwnucqhxdnznlidt on
-- 2026-10-08 (live version 20261008020237 "free_access_hardening") via MCP
-- apply_migration by NAME, never `supabase db push`, after a staging rehearsal
-- on Supabase branch free-access-staging (acbrafzoiirycpboviud), seeded from a
-- schema-only dump of production. The edge functions that read it were deployed
-- the same day (see docs/reviews/free-access-hardening-2026-10-08.md, "Status").
--
-- Closes the free-Pro routes found in docs/reviews/free-trial-creator-abuse-review-2026-10-08.md
-- and in the follow-up inventory of every server write that can grant Pro:
--
--   R1  grant_retention_extension: needs server-recorded evidence of a current,
--       PAID, production store subscription, a verified identity and a
--       one-per-subscription ledger that survives account deletion.
--   R3  referrals: verified identities, Auth signup date, self-referral
--       screening, and the referrer reward is awarded by the SERVER when it
--       observes the referee's first real expense (the promise the app makes:
--       "Your friend gets their Pro days once you log your first expense").
--       Production-only referral points (200 on LINK) move to the same moment.
--   R5  creator code budgets: durable confirmed-consumption rows that outlive
--       the account; caps, reporting and the terms freeze read them.
--   R6  scheduled gifts: creator_pro_from; nothing unlocks before the start.
--   R7  stale reservations: reserved_at (capacity + risk) is separate from
--       claimed_at (receipt attribution) and is re-acquired, re-scored, on
--       recovery.
--   R2  account farming: program-wide and per-code gift velocity budgets
--       (temporary throttle) and a per-trusted-IP review queue (never a
--       permanent IP denial), plus a decision log for operators.
--   W1  win-back cohort: dormancy also reads server-owned Auth activity, so a
--       client-backdated last_active_at no longer qualifies an active user.
--   P1  points_redeem 'pro_week' (production-only body) needs a verified,
--       non-anonymous identity.
--
-- Not in this file (see the review doc): native App Attest / Play Integrity
-- evidence, RevenueCat's own sandbox-access setting, store offer eligibility.
--
-- ORDER: apply this migration, THEN deploy revenuecat-webhook, sync-entitlement,
-- creator-promo-redeem and every function importing _shared/auth.ts (they write
-- store_subscription_evidence and read creator_pro_from). Until those deploy,
-- retention offers answer not_eligible for everyone (fail closed) and scheduled
-- gifts activate through the 10-minute backstop job only.
--
-- Rollback: the previous bodies are in 20260828120000 (retention),
-- 20260928110754 + 20260917155206 (referral), 20261007120000 (redeem unchecked),
-- 20260919134520 (screened), 20260909190000 (creator triggers/report/terms lock),
-- 20260908120000 (win-back cohort, but re-pull LIVE first) and the live
-- points bodies recorded in the review doc. New tables can stay; drop the
-- referral transactions trigger first if rolling back the referral part.
begin;

-- ── 0. Shared helpers and policy knobs ───────────────────────────────────
create table if not exists public.free_access_policy (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.free_access_policy enable row level security;
revoke all on public.free_access_policy from public, anon, authenticated;
grant all on public.free_access_policy to service_role;
insert into public.free_access_policy(key, value) values
  -- Server gifts (no card, no store account) across ALL codes per rolling day.
  ('creator_gift_daily_budget', '300'),
  -- Server gifts per code per rolling hour; a viral post queues, it is not denied.
  ('creator_gift_hourly_per_code', '60'),
  -- Confirmed gifts sharing one TRUSTED proxy IP per day before human review.
  ('creator_gift_daily_per_ip', '3'),
  -- What earns a referrer their days: 'real_expense' (the advertised promise)
  -- or 'store_subscription' (referee starts a production store trial/plan).
  ('referral_qualifying_event', '"real_expense"')
on conflict (key) do nothing;

create or replace function public.free_access_policy_int(p_key text, p_default integer)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::integer from public.free_access_policy where key = p_key), p_default);
$$;
create or replace function public.free_access_policy_text(p_key text, p_default text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from public.free_access_policy where key = p_key), p_default);
$$;

-- A benefit-granting identity: a real (non-anonymous) Auth user with a
-- confirmed email or phone. Reads Auth, never the SQL role name.
create or replace function public.auth_identity_verified(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = p_user
    and not coalesce(u.is_anonymous, false)
    and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null));
$$;

-- Same rule as _shared/creatorPromoRisk.ts canonicalPromoEmail: only Gmail's
-- documented dot/plus aliasing is collapsed.
create or replace function public.canonical_email(p_email text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_email is null or position('@' in p_email) = 0 then lower(trim(p_email))
    when split_part(lower(trim(p_email)), '@', 2) in ('gmail.com', 'googlemail.com')
      and replace(split_part(split_part(lower(trim(p_email)), '@', 1), '+', 1), '.', '') <> ''
      then replace(split_part(split_part(lower(trim(p_email)), '@', 1), '+', 1), '.', '') || '@gmail.com'
    else lower(trim(p_email)) end;
$$;

revoke all on function public.free_access_policy_int(text, integer), public.free_access_policy_text(text, text),
  public.auth_identity_verified(uuid), public.canonical_email(text) from public, anon, authenticated;
grant execute on function public.free_access_policy_int(text, integer), public.free_access_policy_text(text, text),
  public.auth_identity_verified(uuid), public.canonical_email(text) to service_role;

-- ── 1. Server-recorded store subscription evidence ───────────────────────
-- Written ONLY by service-role edge code after a production-aware RevenueCat
-- resolution (_shared/revenueCatState.ts): sandbox, promotional and
-- family-shared records never land here. Current state, so it cascades with
-- the account; the retention ledger below keeps the durable one-shot.
create table if not exists public.store_subscription_evidence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  store text not null check (store ~ '^[a-z_]{1,32}$'),
  product_id text not null check (length(product_id) between 1 and 200),
  period_type text not null check (period_type in ('trial', 'intro', 'normal', 'unknown')),
  paid boolean not null,
  active_until timestamptz,
  subscription_key_hash text not null check (subscription_key_hash ~ '^[0-9a-f]{64}$'),
  store_started_at timestamptz,
  observed_at timestamptz not null default now()
);
alter table public.store_subscription_evidence enable row level security;
revoke all on public.store_subscription_evidence from public, anon, authenticated;
grant all on public.store_subscription_evidence to service_role;

-- ── 2. Referral: durable screening columns ───────────────────────────────
alter table public.referral_redemptions add column if not exists screen_reason text;
alter table public.referral_redemptions add column if not exists screened_at timestamptz;

-- The referrer reward, awarded only from server-observed state. Internal:
-- callers are claim_referrer_reward (scoped to auth.uid()), the transactions
-- trigger, the evidence recorder and the operator sweep.
create or replace function public.try_award_referrer_reward(p_referee uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_referrer uuid;
  v_linked timestamptz;
  v_already timestamptz;
  v_screened timestamptz;
  v_policy text := public.free_access_policy_text('referral_qualifying_event', 'real_expense');
  v_qualified boolean;
  v_screen text;
  v_count integer;
  v_days integer := 0;
  v_until timestamptz;
  v_first_days constant integer := 14;
  v_extra_days constant integer := 7;
  v_cap constant integer := 3;
begin
  if p_referee is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated');
  end if;
  select referred_by, referral_reward_granted_at, referrer_rewarded_at
    into v_referrer, v_linked, v_already
    from public.profiles
   where id = p_referee and referral_reward_granted_at is not null
     for update;
  if v_referrer is null then
    return jsonb_build_object('ok', true, 'status', 'nothing_to_claim');
  end if;
  if v_already is not null then
    return jsonb_build_object('ok', true, 'status', 'already_claimed');
  end if;
  select screened_at into v_screened from public.referral_redemptions where referee_id = p_referee;
  if v_screened is not null then
    return jsonb_build_object('ok', true, 'status', 'screened');
  end if;
  if not public.auth_identity_verified(p_referee) then
    return jsonb_build_object('ok', false, 'status', 'verification_required');
  end if;

  -- The qualifying event is server-observed state, never a client assertion.
  if v_policy = 'store_subscription' then
    v_qualified := exists (select 1 from public.store_subscription_evidence e
      where e.user_id = p_referee and coalesce(e.store_started_at, e.observed_at) >= v_linked - interval '1 day');
  else
    v_qualified := exists (select 1 from public.transactions t
      where t.user_id = p_referee and public.is_real_expense(t.type, t.category, t.is_sample));
  end if;
  if not v_qualified then
    return jsonb_build_object('ok', true, 'status', 'not_qualified', 'qualifying_event', v_policy);
  end if;

  -- Self-controlled pairs are recorded and never rewarded. Weak shared signals
  -- (a household IP) are deliberately NOT used here.
  v_screen := case
    when not public.auth_identity_verified(v_referrer) then 'referrer_unverified'
    when public.canonical_email((select email from auth.users where id = v_referrer))
       = public.canonical_email((select email from auth.users where id = p_referee)) then 'same_email'
    when exists (select 1 from public.profiles r where r.id = v_referrer and r.referred_by = p_referee) then 'mutual_referral'
    when exists (select 1 from public.creator_promo_risk_claims a
                   join public.creator_promo_risk_claims b on b.installation_hash = a.installation_hash
                  where a.user_id = p_referee and b.user_id = v_referrer) then 'shared_installation'
  end;
  if v_screen is not null then
    insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days, screen_reason, screened_at)
    values (p_referee, v_referrer, 0, v_screen, now())
    on conflict (referee_id) do update set screen_reason = excluded.screen_reason, screened_at = excluded.screened_at;
    return jsonb_build_object('ok', true, 'status', 'screened');
  end if;

  perform 1 from public.profiles where id = v_referrer for update;
  -- Tier position = rewarded redemptions for this referrer, including this one.
  -- Counted from the append-only log, so deleting referees never resets it.
  select count(*) + 1 into v_count
    from public.referral_redemptions
   where referrer_id = v_referrer and referrer_rewarded_at is not null and referee_id <> p_referee;
  if v_count = 1 then v_days := v_first_days;
  elsif v_count <= v_cap then v_days := v_extra_days;
  end if;

  if v_days > 0 then
    select greatest(coalesce(referral_pro_until, now()), now()) + make_interval(days => v_days)
      into v_until from public.profiles where id = v_referrer;
    update public.profiles
       set is_pro = true,
           subscription_status = 'active',
           subscription_tier = 'pro',
           referral_pro_until = v_until,
           subscription_current_period_end = case
             when subscription_current_period_end is null and is_pro then null
             else greatest(coalesce(subscription_current_period_end, now()), v_until)
           end
     where id = v_referrer;
  end if;

  -- Log first so the notify trigger (fired by the referee update below) can
  -- read the exact days awarded.
  insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days, referrer_rewarded_at, referrer_reward_days)
  values (p_referee, v_referrer, 0, now(), v_days)
  on conflict (referee_id) do update
    set referrer_rewarded_at = excluded.referrer_rewarded_at,
        referrer_reward_days = excluded.referrer_reward_days;
  update public.profiles set referrer_rewarded_at = now() where id = p_referee;

  -- Referral points (production-only schema) now follow a QUALIFIED referral,
  -- not a bare link. Same 200 points and dedupe key as before.
  if to_regprocedure('public.points_award(uuid,text,integer,text,jsonb)') is not null then
    begin
      execute 'select public.points_award($1, $2, $3, $4, $5)'
        using v_referrer, 'referral', 200, 'referral:' || p_referee::text,
              jsonb_build_object('referred_user', p_referee);
    exception when others then
      raise warning 'referral points skipped for referee %: %', p_referee, sqlerrm;
    end;
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', case when v_days > 0 then 'referrer_rewarded' else 'referrer_capped' end,
    'referrer_reward_days', v_days,
    'referrer_referral_count', v_count,
    'referrer_pro_until', v_until);
end $$;
revoke all on function public.try_award_referrer_reward(uuid) from public, anon, authenticated;
grant execute on function public.try_award_referrer_reward(uuid) to service_role;

create or replace function public.record_store_subscription_evidence(p_user uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or not exists (select 1 from auth.users where id = p_user) then return; end if;
  -- null = an AUTHORITATIVE absence of a production store subscription.
  -- Callers never send null for an unknown (failed) lookup.
  if p is null or jsonb_typeof(p) <> 'object' then
    delete from public.store_subscription_evidence where user_id = p_user;
    return;
  end if;
  if coalesce(p->>'subscription_key', '') = '' or coalesce(p->>'product_id', '') = '' then
    raise exception 'store evidence needs subscription_key and product_id';
  end if;
  insert into public.store_subscription_evidence as e
    (user_id, store, product_id, period_type, paid, active_until, subscription_key_hash, store_started_at, observed_at)
  values (p_user, coalesce(nullif(lower(p->>'store'), ''), 'unknown'), left(p->>'product_id', 200),
    case when p->>'period_type' in ('trial', 'intro', 'normal') then p->>'period_type' else 'unknown' end,
    coalesce((p->>'paid')::boolean, false), (p->>'active_until')::timestamptz,
    encode(sha256(convert_to(p->>'subscription_key', 'UTF8')), 'hex'),
    (p->>'store_started_at')::timestamptz, now())
  on conflict (user_id) do update set
    store = excluded.store, product_id = excluded.product_id, period_type = excluded.period_type,
    paid = excluded.paid, active_until = excluded.active_until,
    subscription_key_hash = excluded.subscription_key_hash,
    store_started_at = excluded.store_started_at, observed_at = now();
  -- A store start can complete a referral under the 'store_subscription' policy.
  if public.free_access_policy_text('referral_qualifying_event', 'real_expense') = 'store_subscription' then
    perform public.try_award_referrer_reward(p_user);
  end if;
end $$;
revoke all on function public.record_store_subscription_evidence(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.record_store_subscription_evidence(uuid, jsonb) to service_role;

-- ── 3. Retention: server-owned eligibility, durable one-shot ─────────────
create table if not exists public.retention_grant_ledger (
  subscription_key_hash text primary key check (subscription_key_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  days integer not null
);
alter table public.retention_grant_ledger enable row level security;
revoke all on public.retention_grant_ledger from public, anon, authenticated;
grant all on public.retention_grant_ledger to service_role;

-- 'eligible' only for a verified identity with a CURRENT, PAID, production
-- store subscription (not a free trial, not lifetime, not family-shared, not
-- sandbox or promotional) whose subscription never had a retention grant.
create or replace function public.retention_offer_eligibility(p_user uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_ev public.store_subscription_evidence%rowtype; v_plan text; v_granted timestamptz;
begin
  if p_user is null then return 'unauthenticated'; end if;
  if not public.auth_identity_verified(p_user) then return 'verification_required'; end if;
  select pro_plan, retention_granted_at into v_plan, v_granted from public.profiles where id = p_user;
  if not found then return 'profile_pending'; end if;
  if v_granted is not null then return 'already_granted'; end if;
  if coalesce(v_plan, '') = 'lifetime' then return 'not_eligible'; end if;
  select * into v_ev from public.store_subscription_evidence where user_id = p_user;
  if not found or not v_ev.paid or v_ev.active_until is null or v_ev.active_until <= now() then
    return 'not_eligible';
  end if;
  if exists (select 1 from public.retention_grant_ledger where subscription_key_hash = v_ev.subscription_key_hash) then
    return 'already_granted';
  end if;
  return 'eligible';
end $$;
revoke all on function public.retention_offer_eligibility(uuid) from public, anon, authenticated;
grant execute on function public.retention_offer_eligibility(uuid) to service_role;

-- Read-only: lets the cancel screen show the offer only when it can be honoured.
create or replace function public.my_retention_offer()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', public.retention_offer_eligibility(auth.uid()), 'days', 30);
$$;
revoke all on function public.my_retention_offer() from public, anon;
grant execute on function public.my_retention_offer() to authenticated, service_role;

-- Same signature and status vocabulary as 20260828120000, plus
-- not_eligible / verification_required. Never raises for a normal refusal, so
-- the cancellation flow always continues.
create or replace function public.grant_retention_extension(p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := auth.uid();
  v_days constant integer := 30; -- keep in sync with RETENTION_EXTENSION_DAYS
  v_until timestamptz := now() + make_interval(days => 30);
  v_is_pro boolean;
  v_period_end timestamptz;
  v_effective_end timestamptz;
  v_status text;
  v_key text;
  v_claimed integer;
begin
  if v_caller is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated');
  end if;
  -- Per-user serialization before any eligibility read.
  select is_pro, subscription_current_period_end into v_is_pro, v_period_end
    from public.profiles where id = v_caller for update;
  if not found then
    return jsonb_build_object('ok', false, 'status', 'profile_pending');
  end if;
  v_status := public.retention_offer_eligibility(v_caller);
  if v_status <> 'eligible' then
    return jsonb_build_object('ok', false, 'status', v_status);
  end if;
  if coalesce(v_is_pro, false) and v_period_end is null then
    return jsonb_build_object('ok', false, 'status', 'already_covered', 'until', null);
  end if;
  v_effective_end := greatest(coalesce(v_period_end, '-infinity'::timestamptz), now());
  if v_effective_end >= v_until then
    return jsonb_build_object('ok', false, 'status', 'already_covered', 'until', v_effective_end);
  end if;

  -- One grant per store subscription EVER, across accounts and deletion. A
  -- concurrent claim on the same subscription blocks on this key and then
  -- inserts nothing.
  select subscription_key_hash into v_key from public.store_subscription_evidence where user_id = v_caller;
  insert into public.retention_grant_ledger (subscription_key_hash, user_id, days)
  values (v_key, v_caller, v_days) on conflict do nothing;
  get diagnostics v_claimed = row_count;
  if v_claimed = 0 then
    return jsonb_build_object('ok', false, 'status', 'already_granted');
  end if;

  update public.profiles
     set retention_pro_until = v_until,
         retention_granted_at = now(),
         retention_reason = left(coalesce(p_reason, 'skipped'), 64),
         is_pro = true,
         subscription_status = 'active',
         subscription_tier = 'pro',
         subscription_current_period_end = greatest(coalesce(subscription_current_period_end, now()), v_until)
   where id = v_caller and retention_granted_at is null;
  get diagnostics v_claimed = row_count;
  if v_claimed = 0 then
    raise exception 'retention grant raced its own profile lock';
  end if;
  return jsonb_build_object('ok', true, 'status', 'granted', 'days', v_days, 'until', v_until);
end $$;
revoke all on function public.grant_retention_extension(text) from public, anon;
grant execute on function public.grant_retention_extension(text) to authenticated, service_role;

-- ── 4. Referral RPCs ──────────────────────────────────────────────────────
-- Linking only (no Pro since 20260928110754). Verified identity, Auth signup
-- date, and a referrer that is not the same mailbox.
create or replace function public.redeem_referral(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_referrer uuid;
  v_caller_created timestamptz;
  v_claimed integer;
  v_trial_days constant integer := 7;
  v_eligibility_days constant integer := 30;
begin
  if v_caller is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated');
  end if;
  if v_code = '' then
    return jsonb_build_object('ok', false, 'status', 'invalid_code');
  end if;
  if not exists (select 1 from public.profiles where id = v_caller) then
    return jsonb_build_object('ok', false, 'status', 'profile_pending');
  end if;
  if not public.auth_identity_verified(v_caller) then
    return jsonb_build_object('ok', false, 'status', 'verification_required');
  end if;
  -- Auth's signup date, never the profile row's.
  select created_at into v_caller_created from auth.users where id = v_caller;
  if v_caller_created < now() - make_interval(days => v_eligibility_days) then
    return jsonb_build_object('ok', false, 'status', 'not_eligible');
  end if;

  select id into v_referrer from public.profiles where referral_code = v_code limit 1;
  if v_referrer is null then
    return jsonb_build_object('ok', false, 'status', 'invalid_code');
  end if;
  -- Same account, same mailbox, or a referrer the caller already referred
  -- (a pair rewarding each other).
  if v_referrer = v_caller or
     public.canonical_email((select email from auth.users where id = v_referrer))
       = public.canonical_email((select email from auth.users where id = v_caller)) or
     exists (select 1 from public.profiles where id = v_referrer and referred_by = v_caller) then
    return jsonb_build_object('ok', false, 'status', 'self');
  end if;

  update public.profiles
     set referred_by = v_referrer,
         referral_reward_granted_at = now()
   where id = v_caller and referred_by is null and referral_reward_granted_at is null;
  get diagnostics v_claimed = row_count;
  if v_claimed = 0 then
    return jsonb_build_object('ok', true, 'status', 'already_redeemed');
  end if;
  insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days)
  values (v_caller, v_referrer, 0) on conflict (referee_id) do nothing;

  return jsonb_build_object('ok', true, 'status', 'linked', 'reward_days', 0,
    'trial_days', v_trial_days, 'referrer_rewarded', false, 'referrer_pending', true);
end $$;
revoke all on function public.redeem_referral(text) from public, anon;
grant execute on function public.redeem_referral(text) to authenticated, service_role;

-- Client-callable, scoped to the caller, but it only ever CHECKS server state.
-- Old builds stop calling after any answer; the expense trigger below then
-- awards the referrer when the qualifying expense lands.
create or replace function public.claim_referrer_reward()
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated');
  end if;
  return public.try_award_referrer_reward(auth.uid());
end $$;
revoke all on function public.claim_referrer_reward() from public, anon;
grant execute on function public.claim_referrer_reward() to authenticated, service_role;

-- Statement-level, so a 500-row statement import costs one join, and it can
-- never fail the user's insert.
create or replace function public.referral_reward_on_expense()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select distinct n.user_id
      from new_rows n
      join public.profiles p on p.id = n.user_id
     where p.referred_by is not null and p.referral_reward_granted_at is not null
       and p.referrer_rewarded_at is null
       and public.is_real_expense(n.type, n.category, n.is_sample)
  loop
    begin
      perform public.try_award_referrer_reward(r.user_id);
    exception when others then
      raise warning 'referrer reward deferred for referee %: %', r.user_id, sqlerrm;
    end;
  end loop;
  return null;
end $$;
revoke all on function public.referral_reward_on_expense() from public, anon, authenticated;
drop trigger if exists trg_referral_reward_on_expense on public.transactions;
create trigger trg_referral_reward_on_expense
  after insert on public.transactions
  referencing new table as new_rows
  for each statement execute function public.referral_reward_on_expense();

-- Operator catch-up for referees who already qualified (old clients stop
-- calling once they get any answer). Returns how many referrers it rewarded.
create or replace function public.sweep_pending_referrer_rewards(p_limit integer default 200)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0; v_res jsonb;
begin
  -- Only referees with qualifying evidence, so referees who never qualify
  -- cannot starve the ones who did.
  for r in select p.id from public.profiles p
            where p.referred_by is not null and p.referral_reward_granted_at is not null
              and p.referrer_rewarded_at is null
              and not exists (select 1 from public.referral_redemptions x where x.referee_id = p.id and x.screened_at is not null)
              and case when public.free_access_policy_text('referral_qualifying_event', 'real_expense') = 'store_subscription'
                then exists (select 1 from public.store_subscription_evidence e where e.user_id = p.id)
                else exists (select 1 from public.transactions t
                  where t.user_id = p.id and public.is_real_expense(t.type, t.category, t.is_sample)) end
            order by p.referral_reward_granted_at limit greatest(p_limit, 0)
  loop
    v_res := public.try_award_referrer_reward(r.id);
    if v_res->>'status' in ('referrer_rewarded', 'referrer_capped') then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;
revoke all on function public.sweep_pending_referrer_rewards(integer) from public, anon, authenticated;
grant execute on function public.sweep_pending_referrer_rewards(integer) to service_role;

-- Production-only: points on a bare link let throwaway referees farm Pro weeks.
drop trigger if exists trg_points_on_referral_granted on public.profiles;

-- ── 5. Points: Pro weeks need a verified identity (production-only body) ──
-- The body below is the LIVE definition pulled read-only on 2026-10-08 with
-- one added check. Created only where the points schema exists.
do $points$
begin
  if to_regclass('public.user_points') is null or to_regclass('public.point_redemptions') is null
     or to_regprocedure('public.points_award(uuid,text,integer,text,jsonb)') is null then
    raise notice 'points schema absent; points_redeem left unchanged';
    return;
  end if;
  execute $fn$
create or replace function public.points_redeem(p_reward text)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $body$
declare
    v_user uuid := auth.uid();
    v_cost integer;
    v_row public.user_points;
    v_is_pro boolean;
    v_pro_until timestamptz;
    v_redemption_id uuid;
begin
    if v_user is null then
        return jsonb_build_object('ok', false, 'status', 'unauthenticated');
    end if;
    v_cost := case p_reward when 'pro_week' then 1000 when 'amazon_5' then 2500 else null end;
    if v_cost is null then
        return jsonb_build_object('ok', false, 'status', 'invalid_reward');
    end if;
    -- ADDED 2026-10-08: rewards with value need a verified, non-anonymous identity.
    if not public.auth_identity_verified(v_user) then
        return jsonb_build_object('ok', false, 'status', 'verification_required');
    end if;
    select * into v_row from public.user_points where user_id = v_user for update;
    if v_row.user_id is null or v_row.balance < v_cost then
        return jsonb_build_object('ok', false, 'status', 'insufficient_points',
            'balance', coalesce(v_row.balance, 0), 'cost', v_cost);
    end if;
    if p_reward = 'pro_week' then
        select coalesce(is_pro, false)
               and coalesce(subscription_current_period_end, now() - interval '1 second') > now()
          into v_is_pro from public.profiles where id = v_user;
        if coalesce(v_is_pro, false) then
            return jsonb_build_object('ok', false, 'status', 'already_pro');
        end if;
    end if;
    if p_reward = 'amazon_5' then
        if exists (select 1 from public.point_redemptions
                    where user_id = v_user and reward_type = 'amazon_5'
                      and created_at > now() - interval '30 days') then
            return jsonb_build_object('ok', false, 'status', 'cooldown');
        end if;
    end if;
    v_redemption_id := gen_random_uuid();
    perform public.points_award(v_user, 'redemption', -v_cost,
        'redemption:' || v_redemption_id::text, jsonb_build_object('reward', p_reward));
    insert into public.point_redemptions (id, user_id, reward_type, points_spent, status, fulfilled_at)
    values (v_redemption_id, v_user, p_reward, v_cost,
        case when p_reward = 'pro_week' then 'fulfilled' else 'pending' end,
        case when p_reward = 'pro_week' then now() else null end);
    if p_reward = 'pro_week' then
        v_pro_until := now() + interval '7 days';
        update public.profiles
           set is_pro = true, subscription_status = 'active', subscription_tier = 'pro',
               points_pro_until = greatest(coalesce(points_pro_until, now()), v_pro_until),
               subscription_current_period_end = greatest(coalesce(subscription_current_period_end, now()), v_pro_until)
         where id = v_user;
        return jsonb_build_object('ok', true, 'status', 'granted', 'reward', p_reward,
            'pro_until', v_pro_until, 'balance', v_row.balance - v_cost);
    end if;
    return jsonb_build_object('ok', true, 'status', 'pending_fulfilment', 'reward', p_reward,
        'redemption_id', v_redemption_id, 'balance', v_row.balance - v_cost);
end;
$body$;
  $fn$;
  execute 'revoke all on function public.points_redeem(text) from public, anon';
  execute 'grant execute on function public.points_redeem(text) to authenticated, service_role';
end $points$;

-- ── 6. Win-back: dormancy needs server-owned evidence too ────────────────
-- LIVE body pulled 2026-10-08 (identical to 20260908120000) with the dormancy
-- signal changed from the client-writable last_active_at alone to the latest
-- of it, the last Auth sign-in and the last session refresh.
create or replace function public.get_winback_cohort(p_now timestamptz)
returns table(user_id uuid, email text, language text, full_name text, nickname text,
              days_inactive double precision, sends_so_far integer)
language sql stable security definer set search_path to '' as $function$
    select
        p.id as user_id,
        u.email::text as email,
        p.language,
        p.full_name,
        p.nickname,
        extract(epoch from (p_now - a.last_seen)) / 86400.0 as days_inactive,
        (
            select count(*)::int
            from public.lifecycle_messages lm
            where lm.user_id = p.id
              and lm.channel = 'email'
              and lm.touch_key like 'winback\_monthly:%'
        ) as sends_so_far
    from public.profiles p
    join auth.users u on u.id = p.id
    cross join lateral (
        select greatest(
            p.last_active_at,
            u.last_sign_in_at,
            (select max(greatest(s.updated_at, s.refreshed_at at time zone 'UTC'))
               from auth.sessions s where s.user_id = p.id)
        ) as last_seen
    ) a
    left join public.user_notification_prefs np on np.user_id = p.id
    where p.has_completed_onboarding = true
      and u.email is not null
      and coalesce(p.pro_plan, '') <> 'lifetime'
      and not (coalesce(p.is_pro, false) and (p.subscription_current_period_end is null or p.subscription_current_period_end > p_now))
      and coalesce(np.notify_lifecycle_email, true) = true
      -- Dormancy requires a REAL signal (NULL last_active_at is unknown), and a
      -- client cannot backdate the server-owned Auth activity in last_seen.
      and p.last_active_at is not null
      and a.last_seen < p_now - interval '30 days'
      and not exists (
          select 1 from public.recurring_payments rp
          where rp.user_id = p.id and rp.source = 'stash_pro'
      )
      and not exists (
          select 1 from public.email_suppressions es
          where es.email = lower(u.email)
      )
      and (
          select count(*)
          from public.lifecycle_messages lm
          where lm.user_id = p.id
            and lm.channel = 'email'
            and lm.touch_key like 'winback\_monthly:%'
      ) < 3;
$function$;
revoke all on function public.get_winback_cohort(timestamptz) from public, anon, authenticated;
grant execute on function public.get_winback_cohort(timestamptz) to service_role;

-- ── 7. Creator gifts: start date, durable consumption, reservations ──────
alter table public.profiles add column if not exists creator_pro_from timestamptz;
update public.profiles p set creator_pro_from = r.starts_at
  from public.creator_promo_redemptions r
 where r.user_id = p.id and r.delivery = 'gift' and r.confirmed_at is not null
   and p.creator_pro_until is not null and p.creator_pro_from is null;

create or replace function public.guard_creator_pro_window() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.creator_pro_until := null;
      new.creator_pro_from := null;
    else
      new.creator_pro_until := old.creator_pro_until;
      new.creator_pro_from := old.creator_pro_from;
    end if;
  end if;
  return new;
end $$;

-- Re-asserts the gift only INSIDE [creator_pro_from, creator_pro_until).
create or replace function public.protect_creator_pro_window() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.creator_pro_until > now()
     and coalesce(new.creator_pro_from, '-infinity'::timestamptz) <= now()
     and coalesce(new.pro_plan, '') <> 'lifetime' then
    new.is_pro := true;
    new.subscription_tier := 'pro';
    new.subscription_current_period_end := greatest(new.subscription_current_period_end, new.creator_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_creator_pro_window(), public.protect_creator_pro_window() from public, anon, authenticated;

-- Backstop for SQL gates that read is_pro directly. Edge and app readers
-- compute the window themselves, so access starts on time without this job.
create or replace function public.activate_due_creator_gifts()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  update public.profiles set creator_pro_until = creator_pro_until
   where creator_pro_from <= now() and creator_pro_until > now()
     and coalesce(pro_plan, '') <> 'lifetime'
     and not (coalesce(is_pro, false) and subscription_current_period_end >= creator_pro_until);
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.activate_due_creator_gifts() from public, anon, authenticated;
grant execute on function public.activate_due_creator_gifts() to service_role;

-- Reservation time (capacity + risk) is separate from claim time (receipt
-- attribution, which a late store confirmation still needs).
alter table public.creator_promo_redemptions add column if not exists reserved_at timestamptz;
update public.creator_promo_redemptions set reserved_at = claimed_at where reserved_at is null;
alter table public.creator_promo_redemptions alter column reserved_at set default now();
alter table public.creator_promo_redemptions alter column reserved_at set not null;
alter table public.creator_promo_risk_claims add column if not exists reserved_at timestamptz;
update public.creator_promo_risk_claims set reserved_at = claimed_at where reserved_at is null;
alter table public.creator_promo_risk_claims alter column reserved_at set default now();
alter table public.creator_promo_risk_claims alter column reserved_at set not null;
create index if not exists creator_promo_risk_claims_ip_reserved on public.creator_promo_risk_claims(ip_hash, reserved_at);

-- Durable confirmed consumption: code budgets, reports and the terms freeze
-- outlive the account. Keeps only code, delivery and dates; the account link is
-- cleared when the Auth user is deleted.
create table if not exists public.creator_promo_consumptions (
  id bigint generated always as identity primary key,
  code_id uuid not null references public.creator_promo_codes(id),
  user_id uuid references auth.users(id) on delete set null,
  delivery text not null check (delivery in ('gift', 'app_store', 'play_store')),
  offer_mode text not null check (offer_mode in ('gift', 'renewing_trial')),
  confirmed_at timestamptz not null,
  starts_at timestamptz,
  pro_until timestamptz
);
create unique index if not exists creator_promo_consumptions_user_once
  on public.creator_promo_consumptions(user_id) where user_id is not null;
create index if not exists creator_promo_consumptions_code_time
  on public.creator_promo_consumptions(code_id, confirmed_at);
create index if not exists creator_promo_consumptions_gift_time
  on public.creator_promo_consumptions(confirmed_at) where delivery = 'gift';
alter table public.creator_promo_consumptions enable row level security;
revoke all on public.creator_promo_consumptions from public, anon, authenticated;
grant select, insert on public.creator_promo_consumptions to service_role;

insert into public.creator_promo_consumptions (code_id, user_id, delivery, offer_mode, confirmed_at, starts_at, pro_until)
select r.code_id, r.user_id, r.delivery, r.offer_mode, r.confirmed_at, r.starts_at, r.pro_until
  from public.creator_promo_redemptions r
 where r.confirmed_at is not null
   and not exists (select 1 from public.creator_promo_consumptions c where c.user_id = r.user_id);

create or replace function public.record_creator_consumption() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.confirmed_at is not null and (tg_op = 'INSERT' or old.confirmed_at is null) then
    insert into public.creator_promo_consumptions (code_id, user_id, delivery, offer_mode, confirmed_at, starts_at, pro_until)
    values (new.code_id, new.user_id, new.delivery, new.offer_mode, new.confirmed_at, new.starts_at, new.pro_until)
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.record_creator_consumption() from public, anon, authenticated;
drop trigger if exists record_creator_consumption on public.creator_promo_redemptions;
create trigger record_creator_consumption after insert or update of confirmed_at on public.creator_promo_redemptions
  for each row execute function public.record_creator_consumption();

create or replace function public.lock_claimed_creator_terms() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'status' - 'starts_at' - 'expires_at' - 'redemption_limit') is distinct from
     (to_jsonb(old) - 'status' - 'starts_at' - 'expires_at' - 'redemption_limit') and
     (exists (select 1 from public.creator_promo_redemptions where code_id = old.id) or
      exists (select 1 from public.creator_promo_consumptions where code_id = old.id)) then
    raise exception 'Create a new code to change terms after a claim';
  end if;
  return new;
end $$;
revoke all on function public.lock_claimed_creator_terms() from public, anon, authenticated;

-- Seats in use for a code, excluding one account (its own seat is not a rival).
create or replace function public.creator_code_seats_used(p_code_id uuid, p_except uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.creator_promo_consumptions c
           where c.code_id = p_code_id and c.user_id is distinct from p_except)::integer
       + (select count(*) from public.creator_promo_redemptions r
           where r.code_id = p_code_id and r.user_id <> p_except and r.confirmed_at is null
             and r.reserved_at > now() - interval '24 hours')::integer;
$$;
revoke all on function public.creator_code_seats_used(uuid, uuid) from public, anon, authenticated;
grant execute on function public.creator_code_seats_used(uuid, uuid) to service_role;

-- Review queue and decision log (no raw identifiers; operator-only).
create table if not exists public.creator_promo_reviews (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null,
  reason text not null,
  requested_at timestamptz not null default now(),
  decision text check (decision in ('approved', 'denied')),
  decided_at timestamptz
);
create table if not exists public.creator_promo_decision_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  code text,
  delivery text,
  decision text not null,
  score integer
);
create index if not exists creator_promo_decision_log_at on public.creator_promo_decision_log(at);
alter table public.creator_promo_reviews enable row level security;
alter table public.creator_promo_decision_log enable row level security;
revoke all on public.creator_promo_reviews, public.creator_promo_decision_log from public, anon, authenticated;
grant all on public.creator_promo_reviews, public.creator_promo_decision_log to service_role;

create or replace function public.decide_creator_promo_review(p_user uuid, p_approve boolean)
returns boolean language sql security definer set search_path = '' as $$
  update public.creator_promo_reviews
     set decision = case when p_approve then 'approved' else 'denied' end, decided_at = now()
   where user_id = p_user
  returning true;
$$;
revoke all on function public.decide_creator_promo_review(uuid, boolean) from public, anon, authenticated;
grant execute on function public.decide_creator_promo_review(uuid, boolean) to service_role;

-- LIVE body (20261007120000 gift_days) with three marked changes.
create or replace function public.redeem_creator_promo_unchecked(
  p_code text, p_delivery text, p_terms_version text default null
) returns jsonb language plpgsql security definer set search_path = '' as $function$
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
  p_delivery := public.creator_promo_effective_delivery(v_code.code, p_delivery);
  if v_code.starts_at > now()
    and not (p_delivery = 'gift' and v_code.offer_mode = 'gift' and v_code.gift_enabled) then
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
  -- CHANGE 1 (R5/R7). Seats = durable confirmed consumptions (they survive
  -- account deletion) + other accounts' live reservations. The caller's own
  -- live reservation already holds a seat; an EXPIRED one must win a seat
  -- again under this same code lock.
  v_count := public.creator_code_seats_used(v_code.id, v_user);
  if v_count >= v_code.redemption_limit then return jsonb_build_object('status','exhausted'); end if;
  if v_existing.user_id is not null and v_existing.reserved_at <= now() - interval '24 hours' then
    update public.creator_promo_redemptions set reserved_at = now() where user_id = v_user;
  end if;

  if p_delivery = 'gift' then
    if v_profile.is_pro and (
      v_profile.subscription_current_period_end is null or
      v_profile.pro_plan is not null or
      exists (select 1 from public.recurring_payments
              where user_id = v_user and source = 'stash_pro')) then
      return jsonb_build_object('status','already_pro');
    end if;
    v_start := greatest(now(), v_code.starts_at,
      case when v_profile.is_pro then v_profile.subscription_current_period_end end);
    v_until := v_start + coalesce(make_interval(days => v_code.gift_days), interval '1 month');
    insert into public.creator_promo_redemptions(user_id, code_id, delivery, offer_mode, confirmed_at, starts_at, pro_until)
      values (v_user, v_code.id, 'gift', 'gift', now(), v_start, v_until);
    -- CHANGE 2 (R6). Record the whole interval. Only a gift that starts NOW
    -- writes the entitlement; a scheduled one unlocks nothing until its start
    -- (readers compute the window; the backstop job flips is_pro for SQL gates).
    update public.profiles set creator_pro_from = v_start, creator_pro_until = v_until where id = v_user;
    if v_start <= now() then
      update public.profiles set is_pro = true, subscription_tier = 'pro', subscription_status = 'active',
        subscription_current_period_end = greatest(v_until, subscription_current_period_end)
        where id = v_user;
    end if;
    return public.my_creator_promo();
  end if;

  -- CHANGE 3. A new reservation stamps reserved_at (column default).
  insert into public.creator_promo_redemptions(user_id, code_id, delivery, offer_mode)
    values (v_user, v_code.id, p_delivery, v_code.offer_mode) on conflict (user_id) do nothing;
  return public.my_creator_promo() || jsonb_build_object(
    'apple_code', v_code.apple_code,
    'product_id', case when p_delivery = 'app_store' then v_code.apple_product_id else v_code.play_product_id end,
    'play_option_id', v_code.play_option_id);
end $function$;
revoke all on function public.redeem_creator_promo_unchecked(text,text,text) from public, anon, authenticated;

-- Every screened outcome is logged (no identities) and returned through here,
-- so the operator monitor also sees probing that never reaches scoring.
create or replace function public.creator_decision(p_code text, p_delivery text, p_decision text,
  p_score integer default null, p_extra jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  insert into public.creator_promo_decision_log(code, delivery, decision, score)
  values (left(upper(trim(coalesce(p_code, ''))), 32), left(p_delivery, 16), p_decision, p_score);
  return jsonb_build_object('status', p_decision) || coalesce(p_extra, '{}'::jsonb);
end $$;
revoke all on function public.creator_decision(text, text, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.creator_decision(text, text, text, integer, jsonb) to service_role;

-- 20260919134520 body, with reservation-aware scoring (R7), velocity budgets
-- and a review queue for gifts (R2), and a decision log.
create or replace function public.redeem_creator_promo_screened(
  p_user uuid, p_code text, p_delivery text, p_terms_version text,
  p_email_hash text, p_installation_hash text, p_ip_hash text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb; v_score integer := 0; v_attempts integer; v_ip_count integer; v_device_count integer;
  v_key text; v_existing boolean; v_existing_code text; v_existing_delivery text;
  v_existing_confirmed timestamptz; v_existing_reserved timestamptz; v_reacquire boolean := false;
  v_code_id uuid; v_review public.creator_promo_reviews%rowtype; v_status text;
begin
  if not exists(select 1 from auth.users where id = p_user and not coalesce(is_anonymous,false)
      and email_confirmed_at is not null) then
    return public.creator_decision(p_code, p_delivery, 'verification_required');
  end if;
  if p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' or
     p_installation_hash is null or p_installation_hash !~ '^[0-9a-f]{64}$' or
     (p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$') then
    return public.creator_decision(p_code, p_delivery, 'risk_unavailable');
  end if;
  insert into public.creator_promo_risk_requests(user_id) values(p_user)
  on conflict(user_id) do update set
    attempts = case when creator_promo_risk_requests.window_start < now() - interval '15 minutes' then 1 else creator_promo_risk_requests.attempts + 1 end,
    window_start = case when creator_promo_risk_requests.window_start < now() - interval '15 minutes' then now() else creator_promo_risk_requests.window_start end
  returning attempts into v_attempts;
  if v_attempts > 10 then return public.creator_decision(p_code, p_delivery, 'rate_limited'); end if;

  for v_key in select distinct unnest(array['email:' || p_email_hash, 'device:' || p_installation_hash, 'ip:' || p_ip_hash]) order by 1 loop
    if v_key is not null then perform pg_advisory_xact_lock(hashtextextended(v_key, 0)); end if;
  end loop;
  p_delivery := public.creator_promo_effective_delivery(p_code, p_delivery);
  select c.code, r.delivery, r.confirmed_at, r.reserved_at
    into v_existing_code, v_existing_delivery, v_existing_confirmed, v_existing_reserved
    from public.creator_promo_redemptions r
    join public.creator_promo_codes c on c.id = r.code_id where r.user_id = p_user;
  v_existing := found;
  if v_existing and (v_existing_code is distinct from upper(trim(p_code))
      or v_existing_delivery is distinct from p_delivery) then
    update public.creator_promo_risk_requests set last_decision = 'already_claimed' where user_id = p_user;
    return public.creator_decision(p_code, p_delivery, 'already_claimed');
  end if;
  -- An unconfirmed reservation older than a day has lapsed: recovering it is a
  -- NEW reservation for risk purposes (the original claim time still governs
  -- receipt attribution). A confirmed claim is never re-scored or extended.
  v_reacquire := v_existing and v_existing_confirmed is null and v_existing_reserved <= now() - interval '24 hours';
  if not v_existing and not exists(select 1 from auth.users where id = p_user
      and created_at >= now() - interval '30 days') then
    update public.creator_promo_risk_requests set last_decision = 'not_eligible' where user_id = p_user;
    return public.creator_decision(p_code, p_delivery, 'not_eligible');
  end if;
  if not v_existing or v_reacquire then
    -- Live evidence = confirmed, or reserved within the last day; never the
    -- caller's own row.
    if exists(select 1 from public.creator_promo_risk_claims where email_hash = p_email_hash
        and user_id <> p_user and expires_at > now()
        and (confirmed or reserved_at > now() - interval '24 hours')) then v_score := 100; end if;
    select count(*) into v_device_count from public.creator_promo_risk_claims where installation_hash = p_installation_hash
        and user_id <> p_user and expires_at > now() and (confirmed or reserved_at > now() - interval '24 hours');
    v_score := v_score + case
      when p_delivery = 'gift' and v_device_count >= 1 then 80
      when v_device_count >= 2 then 80 when v_device_count = 1 then 60 else 0 end;
    select count(*) into v_ip_count from public.creator_promo_risk_claims
      where ip_hash = p_ip_hash and reserved_at > now() - interval '24 hours' and user_id <> p_user;
    v_score := least(100, v_score + case when v_ip_count >= 10 then 40 when v_ip_count >= 3 then 20 else 0 end);
  end if;
  update public.creator_promo_risk_requests set last_score = v_score,
    last_decision = case when v_score >= 80 then 'trial_not_eligible' else 'screened' end where user_id = p_user;
  if v_score >= 80 then
    return public.creator_decision(p_code, p_delivery, 'trial_not_eligible', v_score);
  end if;

  -- Cross-account budgets for server gifts: the one path with no card, store
  -- account or receipt. A budget is a TEMPORARY throttle; a crowded trusted IP
  -- goes to human review. Neither is a permanent denial.
  if p_delivery = 'gift' and not v_existing then
    select * into v_review from public.creator_promo_reviews where user_id = p_user;
    if v_review.decision = 'denied' then
      perform public.creator_decision(p_code, p_delivery, 'review_denied', v_score);
      return jsonb_build_object('status','trial_not_eligible');
    end if;
    -- An undecided review lapses after a day: the claim is then re-evaluated
    -- (the per-IP window has moved on too), so no one waits on an operator
    -- forever. A decided review stays.
    if v_review.user_id is not null and v_review.decision is null then
      if v_review.requested_at > now() - interval '24 hours' then
        return public.creator_decision(p_code, p_delivery, 'review_required', v_score);
      end if;
      delete from public.creator_promo_reviews where user_id = p_user and decision is null;
      v_review := null;
    end if;
    perform pg_advisory_xact_lock(hashtextextended('creator-gift-velocity', 0));
    select id into v_code_id from public.creator_promo_codes where code = upper(trim(p_code));
    v_status := case
      when (select count(*) from public.creator_promo_consumptions
             where delivery = 'gift' and confirmed_at > now() - interval '24 hours')
           >= public.free_access_policy_int('creator_gift_daily_budget', 300) then 'throttled'
      when v_code_id is not null and (select count(*) from public.creator_promo_consumptions
             where code_id = v_code_id and confirmed_at > now() - interval '1 hour')
           >= public.free_access_policy_int('creator_gift_hourly_per_code', 60) then 'throttled'
      when p_ip_hash is not null and coalesce(v_review.decision, '') <> 'approved' and
           (select count(*) from public.creator_promo_risk_claims
             where ip_hash = p_ip_hash and confirmed and reserved_at > now() - interval '24 hours'
               and user_id <> p_user)
           >= public.free_access_policy_int('creator_gift_daily_per_ip', 3) then 'review_required'
    end;
    if v_status = 'review_required' then
      insert into public.creator_promo_reviews(user_id, code, reason) values (p_user, upper(trim(p_code)), 'shared_ip_volume')
      on conflict (user_id) do nothing;
      return public.creator_decision(p_code, p_delivery, 'review_required', v_score);
    elsif v_status = 'throttled' then
      return public.creator_decision(p_code, p_delivery, 'throttled', v_score, jsonb_build_object('retry_after_seconds', 3600));
    end if;
  end if;

  perform set_config('request.jwt.claim.sub', p_user::text, true);
  v_result := public.redeem_creator_promo_unchecked(p_code, p_delivery, p_terms_version);
  if v_result->>'status' in ('pending','confirmed') then
    insert into public.creator_promo_risk_claims(user_id,email_hash,installation_hash,ip_hash,score,confirmed,reserved_at)
    values(p_user,p_email_hash,p_installation_hash,p_ip_hash,v_score,v_result->>'status' = 'confirmed',now())
    on conflict(user_id) do update set
      email_hash = excluded.email_hash, installation_hash = excluded.installation_hash,
      ip_hash = excluded.ip_hash, score = excluded.score, reserved_at = excluded.reserved_at,
      claimed_at = now(), expires_at = now() + interval '2 years'
    where not public.creator_promo_risk_claims.confirmed and v_reacquire;
  end if;
  perform public.creator_decision(p_code, p_delivery, coalesce(v_result->>'status', 'unknown'), v_score);
  return v_result;
end $$;
revoke all on function public.redeem_creator_promo_screened(uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.redeem_creator_promo_screened(uuid,text,text,text,text,text,text) to service_role;

-- Reports: "redeemed" now counts durable consumption, so deleted accounts
-- still count against the code. Same columns as 20260919134520.
create or replace view public.creator_promo_report with (security_invoker = true) as
select c.id, c.code, p.name as creator, p.status as creator_status, c.status, c.offer_mode,
  c.starts_at, c.expires_at, c.redemption_limit,
  (select count(*) from public.creator_promo_redemptions r where r.code_id = c.id and r.confirmed_at is null) as pending,
  (select count(*) from public.creator_promo_consumptions k where k.code_id = c.id) as redeemed,
  (select count(*) from public.creator_promo_consumptions k where k.code_id = c.id
     and k.starts_at <= now() and k.pro_until > now()) as offer_windows_active,
  (select count(*) from public.creator_promo_consumptions k where k.code_id = c.id
     and k.starts_at > now()) as offer_windows_scheduled
from public.creator_promo_codes c join public.creator_partners p on p.id = c.creator_id;

-- Operator observability: last 24h of decisions per code. No identities.
create or replace view public.creator_promo_abuse_monitor with (security_invoker = true) as
select code, decision, count(*) as decisions, max(at) as last_at
  from public.creator_promo_decision_log
 where at > now() - interval '24 hours'
 group by code, decision;
revoke all on public.creator_promo_report, public.creator_promo_abuse_monitor from public, anon, authenticated;
grant select on public.creator_promo_report, public.creator_promo_abuse_monitor to service_role;

create or replace function public.prune_free_access_evidence()
returns void language sql security definer set search_path = '' as $$
  delete from public.creator_promo_decision_log where at < now() - interval '90 days';
  delete from public.creator_promo_reviews where decided_at < now() - interval '180 days';
$$;
revoke all on function public.prune_free_access_evidence() from public, anon, authenticated;
grant execute on function public.prune_free_access_evidence() to service_role;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    execute $cron$select cron.schedule('activate-due-creator-gifts', '*/10 * * * *', 'select public.activate_due_creator_gifts()')$cron$;
    execute $cron$select cron.schedule('prune-free-access-evidence', '29 3 * * *', 'select public.prune_free_access_evidence()')$cron$;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
