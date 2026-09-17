-- Referral loop, option A (2026-09-17): the referee's 14 days land at SIGN-UP,
-- the referrer's reward waits for the referee's first activation.
--
-- Why: since launch (14 Jun) only 1 of 274 accounts ever completed a referral.
-- Five people typed a valid code on 3 Sep; four never hit an "activation"
-- moment (first expense / Atlas / Solon), so their codes sat pending until the
-- 30-day eligibility window would have killed them. Gating the REFEREE's own
-- free days on activation bought no fraud protection (their 14 days cost us
-- nothing) and lost 80% of real invites. The referrer's reward is the only
-- thing worth gating, and it still is.
--
-- This file also consolidates what was only ever applied live or lived in the
-- unversioned `referral_pro_window_protection.sql` (column + protect trigger)
-- and the never-committed tiered-cap migration (14/7/7 over three referrals,
-- see notify-referral). After this, a fresh `supabase db reset` reproduces
-- prod's referral schema. Idempotent throughout.
--
-- Changes:
--  1. profiles.referral_pro_until  (was unversioned) + profiles.referrer_rewarded_at (new)
--  2. referral_redemptions — append-only log; the referrer's tier is counted
--     from here, so deleting referred accounts no longer resets the cap.
--  3. redeem_referral(p_code): referee-only grant, ADDITIVE (+14d on top of any
--     existing referral window — during the all-Pro promo `greatest()` gave
--     the referee exactly 0 extra days while the app celebrated 14). Returns
--     the pro_until it actually wrote.
--  4. claim_referrer_reward(): called by the client on the referee's first
--     activation; rewards the referrer 14/7/7 (cap 3) and stamps
--     referrer_rewarded_at. Idempotent per referee.
--  5. Referrer push trigger now fires on referrer_rewarded_at (not on the
--     referee's grant), and tells notify-referral the exact days awarded.
--  6. Guards: the two client-write guards learn the new column.

-- ── 1. Columns ─────────────────────────────────────────────────────────────
alter table public.profiles add column if not exists referral_pro_until timestamptz;
alter table public.profiles add column if not exists referrer_rewarded_at timestamptz;

comment on column public.profiles.referrer_rewarded_at is
  'When this (referee) row''s referrer was rewarded for it — set by claim_referrer_reward() on the referee''s first activation. Server-only.';

-- ── 2. Append-only redemption log ──────────────────────────────────────────
create table if not exists public.referral_redemptions (
  referee_id           uuid primary key,
  referrer_id          uuid not null,
  redeemed_at          timestamptz not null default now(),
  referee_reward_days  int not null,
  referrer_rewarded_at timestamptz,
  referrer_reward_days int
);
-- No FK to auth.users on purpose: a deleted referee must still count toward
-- the referrer's cap.
create index if not exists referral_redemptions_referrer_idx
  on public.referral_redemptions (referrer_id);
alter table public.referral_redemptions enable row level security;
revoke all on public.referral_redemptions from anon, authenticated;

-- Backfill from profiles. Every pre-existing redemption already rewarded the
-- referrer immediately (old RPC), so mark it claimed to avoid a double reward.
insert into public.referral_redemptions
  (referee_id, referrer_id, redeemed_at, referee_reward_days, referrer_rewarded_at, referrer_reward_days)
select id, referred_by, referral_reward_granted_at, 14, referral_reward_granted_at, 14
  from public.profiles
 where referred_by is not null and referral_reward_granted_at is not null
on conflict (referee_id) do nothing;

update public.profiles
   set referrer_rewarded_at = referral_reward_granted_at
 where referred_by is not null
   and referral_reward_granted_at is not null
   and referrer_rewarded_at is null;

-- ── 3. Client-write guards (mirror live + new column) ──────────────────────
create or replace function public.guard_profile_entitlement_columns()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.is_pro := old.is_pro;
    new.subscription_status := old.subscription_status;
    new.subscription_current_period_end := old.subscription_current_period_end;
    new.subscription_tier := old.subscription_tier;
    new.subscription_expires_at := old.subscription_expires_at;
    new.solon_free_call_used := old.solon_free_call_used;
    new.solon_free_call_used_at := old.solon_free_call_used_at;
    new.referral_pro_until := old.referral_pro_until;
    new.referred_by := old.referred_by;
    new.referral_reward_granted_at := old.referral_reward_granted_at;
    new.referrer_rewarded_at := old.referrer_rewarded_at;
    new.referral_code := old.referral_code;
    new.complaint_free_used := old.complaint_free_used;
    new.complaint_free_used_at := old.complaint_free_used_at;
    new.points_pro_until := old.points_pro_until;
    new.family_pro_until := old.family_pro_until;
    new.retention_pro_until := old.retention_pro_until;
    new.retention_granted_at := old.retention_granted_at;
    new.retention_reason := old.retention_reason;
    new.pro_plan := old.pro_plan;
  end if;
  return new;
end;
$$;

create or replace function public.guard_profile_insert_columns()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.is_pro := false;
    new.subscription_status := 'inactive';
    new.subscription_current_period_end := null;
    new.subscription_tier := 'free';
    new.subscription_expires_at := null;
    new.solon_free_call_used := false;
    new.solon_free_call_used_at := null;
    new.referral_pro_until := null;
    new.referred_by := null;
    new.referral_reward_granted_at := null;
    new.referrer_rewarded_at := null;
    new.referral_code := public.gen_referral_code();
    new.complaint_free_used := false;
    new.complaint_free_used_at := null;
    new.points_pro_until := null;
    new.family_pro_until := null;
    new.retention_pro_until := null;
    new.retention_granted_at := null;
    new.retention_reason := null;
    new.pro_plan := null;
  end if;
  return new;
end;
$$;

-- ── 4. Protect an active referral window (was unversioned) ─────────────────
create or replace function public.protect_referral_pro_window()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if new.pro_plan = 'lifetime' then return new; end if;
  if new.referral_pro_until is not null and new.referral_pro_until > now() then
    new.is_pro := true;
    new.subscription_current_period_end := greatest(
      coalesce(new.subscription_current_period_end, new.referral_pro_until),
      new.referral_pro_until
    );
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

-- ── 5. redeem_referral: referee grant at sign-up ───────────────────────────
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
  v_reward_days constant int := 14;
  v_eligibility_days constant int := 30;
  v_pro_until timestamptz;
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

  -- Additive: 14 days on top of whatever referral window is already running,
  -- never a max() that quietly awards nothing.
  select greatest(coalesce(referral_pro_until, now()), now()) + (v_reward_days || ' days')::interval
    into v_pro_until
    from public.profiles
   where id = v_caller
     for update;

  update public.profiles
     set referred_by = v_referrer,
         referral_reward_granted_at = now(),
         is_pro = true,
         subscription_status = 'active',
         subscription_tier = 'pro',
         referral_pro_until = v_pro_until,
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

  insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days)
  values (v_caller, v_referrer, v_reward_days)
  on conflict (referee_id) do nothing;

  return jsonb_build_object(
    'ok', true,
    'status', 'granted',
    'reward_days', v_reward_days,
    'pro_until', v_pro_until,
    'referrer_rewarded', false,
    'referrer_pending', true
  );
end;
$$;

revoke all on function public.redeem_referral(text) from public, anon;
grant execute on function public.redeem_referral(text) to authenticated, service_role;

-- ── 6. claim_referrer_reward: on the referee's first activation ────────────
create or replace function public.claim_referrer_reward()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_caller uuid := auth.uid();
  v_referrer uuid;
  v_already timestamptz;
  v_count int;
  v_days int := 0;
  v_first_days constant int := 14;
  v_extra_days constant int := 7;
  v_cap constant int := 3;
  v_until timestamptz;
begin
  if v_caller is null then
    return jsonb_build_object('ok', false, 'status', 'unauthenticated');
  end if;

  select referred_by, referrer_rewarded_at
    into v_referrer, v_already
    from public.profiles
   where id = v_caller
     and referral_reward_granted_at is not null
     for update;

  if v_referrer is null then
    return jsonb_build_object('ok', true, 'status', 'nothing_to_claim');
  end if;
  if v_already is not null then
    return jsonb_build_object('ok', true, 'status', 'already_claimed');
  end if;

  perform 1 from public.profiles where id = v_referrer for update;

  -- Tier position = rewarded redemptions for this referrer, including this one.
  select count(*) + 1 into v_count
    from public.referral_redemptions
   where referrer_id = v_referrer
     and referrer_rewarded_at is not null
     and referee_id <> v_caller;

  if v_count = 1 then
    v_days := v_first_days;
  elsif v_count <= v_cap then
    v_days := v_extra_days;
  end if;

  if v_days > 0 then
    select greatest(coalesce(referral_pro_until, now()), now()) + (v_days || ' days')::interval
      into v_until
      from public.profiles
     where id = v_referrer;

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

  -- Log first so the notify trigger (fired by the profile update below) can
  -- read the exact days awarded.
  insert into public.referral_redemptions (referee_id, referrer_id, referee_reward_days, referrer_rewarded_at, referrer_reward_days)
  values (v_caller, v_referrer, 14, now(), v_days)
  on conflict (referee_id) do update
    set referrer_rewarded_at = excluded.referrer_rewarded_at,
        referrer_reward_days = excluded.referrer_reward_days;

  update public.profiles
     set referrer_rewarded_at = now()
   where id = v_caller;

  return jsonb_build_object(
    'ok', true,
    'status', case when v_days > 0 then 'referrer_rewarded' else 'referrer_capped' end,
    'referrer_reward_days', v_days,
    'referrer_referral_count', v_count,
    'referrer_pro_until', v_until
  );
end;
$$;

revoke all on function public.claim_referrer_reward() from public, anon;
grant execute on function public.claim_referrer_reward() to authenticated, service_role;

-- ── 7. Referrer push: fire when the REFERRER is rewarded ───────────────────
create or replace function public.trigger_notify_referral_reward()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
    v_base text := coalesce(
        (select value from system_config_secrets where name = 'supabase_url'),
        current_setting('app.settings.supabase_url', true)
    );
    v_key  text := coalesce(
        (select value from system_config_secrets where name = 'referral_notify_secret'),
        current_setting('app.settings.service_role_key', true)
    );
    v_name text;
    v_days int;
begin
    if old.referrer_rewarded_at is not null
       or new.referrer_rewarded_at is null
       or new.referred_by is null then
        return new;
    end if;

    if v_base is null or v_key is null then
        raise warning 'notify-referral: url or referral_notify_secret not configured; skipping push for referee %', new.id;
        return new;
    end if;

    v_name := coalesce(
        nullif(trim(new.nickname), ''),
        nullif(trim(new.username), ''),
        nullif(split_part(coalesce(new.full_name, ''), ' ', 1), ''),
        'A friend'
    );
    select referrer_reward_days into v_days
      from public.referral_redemptions where referee_id = new.id;

    perform net.http_post(
        url := v_base || '/functions/v1/notify-referral',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_key
        ),
        body := jsonb_build_object(
            'referrer_id', new.referred_by,
            'referee_display_name', v_name,
            'reward_days', coalesce(v_days, 0)
        )
    );

    return new;
end;
$$;

drop trigger if exists trg_notify_referral_reward on public.profiles;
create trigger trg_notify_referral_reward
  after update of referrer_rewarded_at on public.profiles
  for each row execute function public.trigger_notify_referral_reward();

-- Trigger functions must not be callable as RPCs.
revoke all on function public.trigger_notify_referral_reward() from public, anon, authenticated;
revoke all on function public.protect_referral_pro_window() from public, anon, authenticated;
