-- Lifetime (one-time) Pro plan — 2026-09-07.
--
-- A Lifetime purchase is an Apple non-consumable: RevenueCat grants the
-- `stash_ai_pro` entitlement with NO expiration. In profiles that is
-- is_pro = true, subscription_status = 'active', subscription_current_period_end
-- IS NULL, and (new) pro_plan = 'lifetime'. Three things had to change for that
-- row to survive:
--
--   1. profiles.pro_plan — server-owned marker written by revenuecat-webhook and
--      the _shared/auth.ts backfill. Added to BOTH guard triggers so a client
--      can neither set it on insert nor change it on update.
--   2. The protect_*_pro_window triggers raise subscription_current_period_end
--      to their marker (referral / points / retention / family) whenever that
--      marker is in the future — which turned a permanent NULL into a dated
--      window every time any profile column was updated during the promo.
--      They now return early for a lifetime row.
--   3. rate_limit_hit pruned edge_rate_limits rows older than ONE HOUR, so a
--      30-day fair-use bucket (ai:gemini:month / ai:statement:month, the only
--      cost ceiling a one-time price can rely on) silently reset every hour.
--      Retention is now 31 days.
--
-- Live definitions were pulled with pg_get_functiondef on 2026-09-07 before
-- each CREATE OR REPLACE below; the bodies are the live ones plus the marked
-- lines. Apply, then NOTIFY pgrst so the new column is visible to PostgREST.

begin;

-- ── 1. Column ─────────────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists pro_plan text
  check (pro_plan is null or pro_plan in ('monthly', 'yearly', 'student_annual', 'lifetime'));

comment on column public.profiles.pro_plan is
  'Server-owned. Which Pro product the active entitlement came from; lifetime = one-time purchase, subscription_current_period_end stays NULL.';

create or replace function public.guard_profile_entitlement_columns()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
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
    new.complaint_free_used := old.complaint_free_used;
    new.complaint_free_used_at := old.complaint_free_used_at;
    new.points_pro_until := old.points_pro_until;
    new.family_pro_until := old.family_pro_until;
    new.retention_pro_until := old.retention_pro_until;
    new.retention_granted_at := old.retention_granted_at;
    new.retention_reason := old.retention_reason;
    new.pro_plan := old.pro_plan;                                   -- 2026-09-07 lifetime
  end if;
  return new;
end;
$function$;

create or replace function public.guard_profile_insert_columns()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  -- Mirrors guard_profile_entitlement_columns (BEFORE UPDATE). Server-side
  -- writers (handle_new_user, redeem_referral, the edge functions) run as
  -- postgres / service_role and are untouched.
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
    new.complaint_free_used := false;
    new.complaint_free_used_at := null;
    new.points_pro_until := null;
    new.family_pro_until := null;
    new.retention_pro_until := null;
    new.retention_granted_at := null;
    new.retention_reason := null;
    new.pro_plan := null;                                           -- 2026-09-07 lifetime
  end if;
  return new;
end;
$function$;

-- ── 2. Protect triggers: a lifetime row is already permanent ──────────────
create or replace function public.protect_referral_pro_window()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.pro_plan = 'lifetime' then return new; end if;            -- 2026-09-07 lifetime
  if new.referral_pro_until is not null and new.referral_pro_until > now() then
    new.is_pro := true;
    new.subscription_current_period_end := greatest(coalesce(new.subscription_current_period_end, new.referral_pro_until), new.referral_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.protect_points_pro_window()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.pro_plan = 'lifetime' then return new; end if;            -- 2026-09-07 lifetime
  if new.points_pro_until is not null and new.points_pro_until > now() then
    new.is_pro := true;
    new.subscription_current_period_end := greatest(coalesce(new.subscription_current_period_end, new.points_pro_until), new.points_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.protect_retention_pro_window()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.pro_plan = 'lifetime' then return new; end if;            -- 2026-09-07 lifetime
  if new.retention_pro_until is not null and new.retention_pro_until > now() then
    new.is_pro := true;
    new.subscription_current_period_end := greatest(coalesce(new.subscription_current_period_end, new.retention_pro_until), new.retention_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.protect_family_pro_window()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.pro_plan = 'lifetime' then return new; end if;            -- 2026-09-07 lifetime
  if new.family_pro_until is not null and new.family_pro_until > now() then
    new.is_pro := true;
    if new.subscription_current_period_end is not null then
      new.subscription_current_period_end := greatest(new.subscription_current_period_end, new.family_pro_until);
    elsif not coalesce(old.is_pro, false)                                  -- case (d)
       or old.subscription_current_period_end is not null                  -- case (c)
       or coalesce(old.family_pro_until, '-infinity'::timestamptz) > now() -- case (b)
    then
      new.subscription_current_period_end := new.family_pro_until;
    end if;
    -- else: case (a)
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end;
$function$;

-- ── 3. rate_limit_hit: keep rows for 31 days so a 30-day bucket can count ──
create or replace function public.rate_limit_hit(p_bucket text, p_ip text, p_limit integer, p_window_secs integer default 60)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_window timestamptz := to_timestamp(
    floor(extract(epoch from now()) / greatest(p_window_secs, 1)) * greatest(p_window_secs, 1)
  );
  v_hits integer;
begin
  insert into public.edge_rate_limits (bucket, ip, window_start, hits)
  values (p_bucket, coalesce(nullif(p_ip, ''), 'unknown'), v_window, 1)
  on conflict (bucket, ip, window_start) do update
    set hits = public.edge_rate_limits.hits + 1
  returning hits into v_hits;
  if random() < 0.01 then
    -- 31 days, not 1 hour: the longest bucket in use is 30 days.       -- 2026-09-07 lifetime
    delete from public.edge_rate_limits where window_start < now() - interval '31 days';
  end if;
  return v_hits <= p_limit;
end;
$function$;

commit;

notify pgrst, 'reload schema';
