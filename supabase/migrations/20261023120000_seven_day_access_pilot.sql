-- Free-access pilot (policy fourteen_day_v1), 23 Oct 2026. The file and object
-- names keep "seven_day" from the first draft; the grant is 14 days (DECISIONS D15).
--
-- Additive and inert by default: enrollment, enforcement and the experiment
-- start OFF (starts_enabled is on, but with enrollment off nobody is a member,
-- so nobody can start), so applying this migration changes nothing for any
-- existing account.
-- See docs/implementation/stash-experience/ (ACCESS-MATRIX.md, DECISIONS.md
-- D1-D6, RELEASE-HANDOFF.md) for the contract this implements.
--
--   access_pilot_config   one row; enrollment / starts / enforcement /
--                         experiment switches, cohort definition, limits.
--   access_pilot_members  the cohort: one row per eligible account, created at
--                         the first access-offer view (also the experiment
--                         assignment point). Survives account deletion with
--                         user_id nulled, so the assigned denominator holds.
--   access_grants         the 336-hour (14-day) grant. One per account, ever; one per
--                         canonical email while its hash is retained.
--   profiles.access_pro_until  server-only mirror of the live grant end. The
--                         guard/protect triggers below reuse the pattern of
--                         the five existing *_pro_until windows, so every SQL
--                         and edge Pro gate sees the grant unchanged.
--   access_admissions     bounded completion allowances (offline lease, scan
--                         review) for work that was admitted while entitled.
--   access_grant_events   append-only audit of starts/refusals/adjustments.
--
-- Core-write enforcement lives in 20261023120100_seven_day_access_enforcement.
-- Rollback: docs/implementation/stash-experience/rollback-seven-day-access.sql
-- (drops the new objects; never touches existing entitlements).
begin;

-- ── 1. Configuration ───────────────────────────────────────────────────────
create table if not exists public.access_pilot_config (
  id smallint primary key default 1 check (id = 1),
  policy_version text not null default 'fourteen_day_v1' check (policy_version ~ '^[a-z0-9_]{1,40}$'),
  -- New members may join (first access-offer view by an eligible account).
  enrollment_enabled boolean not null default false,
  -- Members may start their grant. Off also releases not-started members
  -- from enforcement (they cannot start, so they must not be locked).
  starts_enabled boolean not null default true,
  -- Refuse new core records for members without a valid entitlement.
  enforcement_enabled boolean not null default false,
  -- Assign new members to a price arm.
  experiment_enabled boolean not null default false,
  experiment_key text not null default 'uk_first_month_price_v1' check (experiment_key ~ '^[a-z0-9_]{1,60}$'),
  -- Whole days only, 3 to 30. A change of length is a new policy: change
  -- policy_version in the same update (EXPERIMENT.md §6, RELEASE-HANDOFF).
  grant_hours integer not null default 336 check (grant_hours between 72 and 720 and grant_hours % 24 = 0),
  -- Accounts created at or after this instant are "new under this policy".
  -- Null means nobody is eligible.
  eligible_after timestamptz,
  eligible_currencies text[] not null default '{GBP}',
  -- ISO 3166-1 alpha-3 storefronts, as StoreKit / Play report them. Empty
  -- means the currency alone decides.
  eligible_storefronts text[] not null default '{GBR}',
  max_members integer check (max_members is null or max_members >= 0),
  offline_admission_limit integer not null default 30 check (offline_admission_limit between 0 and 200),
  admission_completion_hours integer not null default 72 check (admission_completion_hours between 1 and 168),
  scan_admission_hours integer not null default 24 check (scan_admission_hours between 1 and 72),
  scan_admission_max_rows integer not null default 200 check (scan_admission_max_rows between 1 and 500),
  -- Scan admissions issued per rolling scan_admission_hours. Bounds what a
  -- hoarded admission can add after the end (cap x max_rows).
  scan_admission_window_cap integer not null default 3 check (scan_admission_window_cap between 1 and 20),
  -- {"A": {"ios": "<product id>", "android": "<product id>:<base plan>"}, "B": {...}}
  arm_products jsonb not null default '{}'::jsonb,
  offer_config_version text not null default 'unconfigured' check (length(offer_config_version) between 1 and 80),
  updated_at timestamptz not null default now(),
  updated_by text,
  constraint access_pilot_enrollment_needs_cutoff check (not enrollment_enabled or eligible_after is not null),
  constraint access_pilot_experiment_needs_products check (
    not experiment_enabled or (
      jsonb_typeof(arm_products -> 'A') = 'object' and jsonb_typeof(arm_products -> 'B') = 'object'
      and offer_config_version <> 'unconfigured'))
);
insert into public.access_pilot_config (id) values (1) on conflict (id) do nothing;
alter table public.access_pilot_config enable row level security;
revoke all on public.access_pilot_config from public, anon, authenticated;
grant all on public.access_pilot_config to service_role;

-- Keyed hashing for the one-week-per-mailbox rule (DECISIONS D5/D9): a random
-- per-database pepper that only the definer functions read, so a stored hash
-- cannot be matched against a list of addresses. Never exported or logged.
create table if not exists public.access_pilot_secrets (
  id smallint primary key default 1 check (id = 1),
  email_pepper bytea not null
);
insert into public.access_pilot_secrets (id, email_pepper)
values (1, sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')))
on conflict (id) do nothing;
alter table public.access_pilot_secrets enable row level security;
revoke all on public.access_pilot_secrets from public, anon, authenticated;

create or replace function public.touch_access_pilot_config() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_touch_access_pilot_config on public.access_pilot_config;
create trigger trg_touch_access_pilot_config before update on public.access_pilot_config
  for each row execute function public.touch_access_pilot_config();

-- ── 2. Cohort membership + experiment assignment ───────────────────────────
create table if not exists public.access_pilot_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  policy_version text not null,
  joined_at timestamptz not null default now(),
  -- What made the account eligible, recorded once: account age, reported
  -- storefront/currency and their basis, platform, app version.
  eligibility jsonb not null default '{}'::jsonb,
  experiment_key text,
  arm text check (arm in ('A', 'B')),
  arm_assigned_at timestamptz,
  offer_config_version text,
  is_test boolean not null default false,
  constraint access_pilot_members_arm_complete check (
    (arm is null and arm_assigned_at is null and experiment_key is null)
    or (arm is not null and arm_assigned_at is not null and experiment_key is not null and offer_config_version is not null))
);
create unique index if not exists access_pilot_members_user_once
  on public.access_pilot_members(user_id) where user_id is not null;
create index if not exists access_pilot_members_experiment
  on public.access_pilot_members(experiment_key, arm, arm_assigned_at) where arm is not null;
alter table public.access_pilot_members enable row level security;
revoke all on public.access_pilot_members from public, anon, authenticated;
grant all on public.access_pilot_members to service_role;

-- ── 3. The grant ───────────────────────────────────────────────────────────
create table if not exists public.access_grants (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.access_pilot_members(id),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'seven_day_access' check (kind = 'seven_day_access'),
  policy_version text not null,
  started_at timestamptz not null,
  ends_at timestamptz not null,
  -- access_email_hash(email): peppered sha256 of the canonical email, while
  -- retained; cleared by prune_access_pilot_evidence().
  email_hash text check (email_hash is null or email_hash ~ '^[0-9a-f]{64}$'),
  client_request_id uuid,
  created_at timestamptz not null default now(),
  adjusted_at timestamptz,
  constraint access_grants_window check (ends_at > started_at)
);
create unique index if not exists access_grants_user_once
  on public.access_grants(user_id, kind) where user_id is not null;
create unique index if not exists access_grants_member_once on public.access_grants(member_id);
create index if not exists access_grants_email_hash on public.access_grants(email_hash) where email_hash is not null;
alter table public.access_grants enable row level security;
revoke all on public.access_grants from public, anon, authenticated;
grant all on public.access_grants to service_role;

create table if not exists public.access_grant_events (
  id bigint generated always as identity primary key,
  member_id uuid references public.access_pilot_members(id),
  grant_id uuid references public.access_grants(id),
  user_id uuid references auth.users(id) on delete set null,
  event text not null check (event in (
    'member_joined', 'arm_assigned', 'start_refused', 'started', 'start_replayed',
    'admission_issued', 'adjusted', 'config_changed')),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists access_grant_events_member on public.access_grant_events(member_id, created_at);
alter table public.access_grant_events enable row level security;
revoke all on public.access_grant_events from public, anon, authenticated;
grant all on public.access_grant_events to service_role;

-- ── 4. Profile mirror: guard + protect, the established *_pro_until pattern ─
alter table public.profiles add column if not exists access_pro_until timestamptz;

create or replace function public.guard_access_pro_window() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.access_pro_until := null;
    else
      new.access_pro_until := old.access_pro_until;
    end if;
  end if;
  return new;
end $$;

-- Re-asserts Pro only INSIDE the window. Never writes is_pro=false: the end of
-- the window cannot cancel a paid period, and a store webhook write inside the
-- window cannot erase it.
create or replace function public.protect_access_pro_window() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.pro_plan = 'lifetime' then return new; end if;
  if new.access_pro_until is not null and new.access_pro_until > now() then
    new.is_pro := true;
    new.subscription_tier := 'pro';
    new.subscription_current_period_end := greatest(
      coalesce(new.subscription_current_period_end, new.access_pro_until), new.access_pro_until);
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_access_pro_window(), public.protect_access_pro_window() from public, anon, authenticated;

drop trigger if exists trg_guard_access_pro_window on public.profiles;
create trigger trg_guard_access_pro_window before insert or update on public.profiles
  for each row execute function public.guard_access_pro_window();
drop trigger if exists trg_protect_access_pro_window on public.profiles;
create trigger trg_protect_access_pro_window before insert or update on public.profiles
  for each row execute function public.protect_access_pro_window();

create or replace function public.access_email_hash(p_email text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(sha256((select email_pepper from public.access_pilot_secrets where id = 1)
                       || convert_to(public.canonical_email(p_email), 'UTF8')), 'hex');
$$;
revoke all on function public.access_email_hash(text) from public, anon, authenticated;

-- ── 5. Entitlement, same rule as the edge gate ─────────────────────────────
-- MUST match profileEntitlementActive + creatorWindowActive
-- (supabase/functions/_shared/auth.ts). The app never recomputes it: it reads
-- `entitled` / `core_enforced` from access_state(), so client and server agree
-- by construction. The SQL side is exercised by scripts/audit/access-pilot-smoke.mjs;
-- there is no automated SQL-vs-edge parity test (RELEASE-HANDOFF §8).
create or replace function public.access_profile_entitled(p_user uuid, p_now timestamptz default now())
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (coalesce(p.is_pro, false)
             and (p.subscription_status is null or p.subscription_status in ('active', 'trialing', 'past_due'))
             and (p.subscription_current_period_end is null or p.subscription_current_period_end > p_now))
        or (p.creator_pro_until is not null
             and coalesce(p.creator_pro_from, '-infinity'::timestamptz) <= p_now
             and p.creator_pro_until > p_now)
        or (p.access_pro_until is not null and p.access_pro_until > p_now)
      from public.profiles p where p.id = p_user), false);
$$;

-- Any entitlement that does NOT come from this pilot's grant: paid, lifetime,
-- family, creator, referral, points, retention. Used for eligibility, where an
-- existing promise excludes the account from the pilot.
create or replace function public.access_independent_entitlement(p_user uuid, p_now timestamptz default now())
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.pro_plan = 'lifetime'
        or (p.creator_pro_until is not null and p.creator_pro_until > p_now)
        or (p.family_pro_until is not null and p.family_pro_until > p_now)
        or (p.referral_pro_until is not null and p.referral_pro_until > p_now)
        or (p.points_pro_until is not null and p.points_pro_until > p_now)
        or (p.retention_pro_until is not null and p.retention_pro_until > p_now)
        or (coalesce(p.is_pro, false)
             and (p.subscription_status is null or p.subscription_status in ('active', 'trialing', 'past_due'))
             and (p.subscription_current_period_end is null or p.subscription_current_period_end > p_now)
             and (p.access_pro_until is null or p.subscription_current_period_end is distinct from p.access_pro_until))
      from public.profiles p where p.id = p_user), false);
$$;

-- Enforced = in the cohort, enforcement on, and no valid entitlement. A member
-- who has not started is enforced only while starts are possible.
create or replace function public.access_core_enforced(p_user uuid, p_now timestamptz default now())
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_cfg public.access_pilot_config;
  v_member uuid;
  v_has_grant boolean;
begin
  if p_user is null then return false; end if;
  select * into v_cfg from public.access_pilot_config where id = 1;
  if not found or not v_cfg.enforcement_enabled then return false; end if;
  select m.id, exists (select 1 from public.access_grants g where g.member_id = m.id)
    into v_member, v_has_grant
    from public.access_pilot_members m where m.user_id = p_user;
  if v_member is null then return false; end if;
  if public.access_profile_entitled(p_user, p_now) then return false; end if;
  if not v_has_grant and not v_cfg.starts_enabled then return false; end if;
  return true;
end $$;

-- Batch form for scheduled jobs: which of these accounts are enforced now.
create or replace function public.access_enforced_users(p_users uuid[])
returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.user_id from public.access_pilot_members m
   where m.user_id = any (p_users) and public.access_core_enforced(m.user_id);
$$;

revoke all on function public.access_profile_entitled(uuid, timestamptz),
  public.access_independent_entitlement(uuid, timestamptz),
  public.access_core_enforced(uuid, timestamptz),
  public.access_enforced_users(uuid[]) from public, anon, authenticated;
grant execute on function public.access_profile_entitled(uuid, timestamptz),
  public.access_independent_entitlement(uuid, timestamptz),
  public.access_core_enforced(uuid, timestamptz),
  public.access_enforced_users(uuid[]) to service_role;

-- ── 6. Eligibility ─────────────────────────────────────────────────────────
-- Vocabulary (closed; lib/access/accessPolicy.ts mirrors it):
--   eligible, unauthenticated, anonymous, verification_required,
--   profile_pending, enrollment_closed, not_new, internal, has_access,
--   previous_subscriber, already_used, storefront_unknown,
--   unsupported_storefront, full
create or replace function public.access_eligibility(
  p_user uuid, p_storefront text, p_currency text, p_cfg public.access_pilot_config)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_user record;
  v_profile record;
  v_hash text;
  v_count integer;
begin
  if p_user is null then return 'unauthenticated'; end if;
  select id, email, created_at, coalesce(is_anonymous, false) as is_anonymous,
         (email_confirmed_at is not null or phone_confirmed_at is not null) as verified
    into v_user from auth.users where id = p_user;
  if not found then return 'unauthenticated'; end if;
  if v_user.is_anonymous then return 'anonymous'; end if;
  if not v_user.verified then return 'verification_required'; end if;
  select is_internal, subscription_status, pro_plan into v_profile from public.profiles where id = p_user;
  if not found then return 'profile_pending'; end if;
  if not p_cfg.enrollment_enabled then return 'enrollment_closed'; end if;
  if p_cfg.eligible_after is null or v_user.created_at < p_cfg.eligible_after then return 'not_new'; end if;
  if coalesce(v_profile.is_internal, false) then return 'internal'; end if;
  if public.access_independent_entitlement(p_user) then return 'has_access'; end if;
  if v_profile.pro_plan is not null
     or exists (select 1 from public.store_subscription_evidence e where e.user_id = p_user) then
    return 'previous_subscriber';
  end if;
  if exists (select 1 from public.access_grants g where g.user_id = p_user) then return 'already_used'; end if;
  if v_user.email is not null then
    v_hash := public.access_email_hash(v_user.email);
    if exists (select 1 from public.access_grants g where g.email_hash = v_hash) then return 'already_used'; end if;
  end if;
  if p_currency is null or length(trim(p_currency)) = 0 then return 'storefront_unknown'; end if;
  if not (upper(trim(p_currency)) = any (p_cfg.eligible_currencies)) then return 'unsupported_storefront'; end if;
  if cardinality(p_cfg.eligible_storefronts) > 0 and p_storefront is not null
     and not (upper(trim(p_storefront)) = any (p_cfg.eligible_storefronts)) then
    return 'unsupported_storefront';
  end if;
  if p_cfg.max_members is not null then
    select count(*) into v_count from public.access_pilot_members where policy_version = p_cfg.policy_version;
    if v_count >= p_cfg.max_members then return 'full'; end if;
  end if;
  return 'eligible';
end $$;
revoke all on function public.access_eligibility(uuid, text, text, public.access_pilot_config) from public, anon, authenticated;
grant execute on function public.access_eligibility(uuid, text, text, public.access_pilot_config) to service_role;

-- Deterministic 50/50: the same account and experiment always hash to the same arm.
create or replace function public.access_arm_for(p_user uuid, p_experiment text)
returns text language sql immutable set search_path = '' as $$
  select case when get_byte(sha256(convert_to(p_user::text || ':' || p_experiment, 'UTF8')), 0) % 2 = 0
              then 'A' else 'B' end;
$$;
revoke all on function public.access_arm_for(uuid, text) from public, anon, authenticated;
grant execute on function public.access_arm_for(uuid, text) to service_role;

-- ── 7. The caller's state (read-only) ──────────────────────────────────────
create or replace function public.access_state_for(p_user uuid, p_storefront text, p_currency text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_cfg public.access_pilot_config;
  v_member public.access_pilot_members;
  v_grant public.access_grants;
  v_now timestamptz := now();
  v_entitled boolean;
  v_arm_products jsonb;
begin
  select * into v_cfg from public.access_pilot_config where id = 1;
  select * into v_member from public.access_pilot_members where user_id = p_user;
  if v_member.id is not null then
    select * into v_grant from public.access_grants where member_id = v_member.id;
  end if;
  v_entitled := public.access_profile_entitled(p_user, v_now);
  if v_member.arm is not null then
    v_arm_products := v_cfg.arm_products -> v_member.arm;
  end if;
  return jsonb_build_object(
    'server_now', v_now,
    'policy_version', v_cfg.policy_version,
    'member', v_member.id is not null,
    'eligibility', case when v_member.id is not null then 'member'
                        else public.access_eligibility(p_user, p_storefront, p_currency, v_cfg) end,
    'starts_enabled', v_cfg.starts_enabled,
    'enforcement_enabled', v_cfg.enforcement_enabled,
    'grant', case when v_grant.id is null then null else jsonb_build_object(
      'id', v_grant.id, 'started_at', v_grant.started_at, 'ends_at', v_grant.ends_at) end,
    'experiment', case when v_member.arm is null then null else jsonb_build_object(
      'key', v_member.experiment_key, 'arm', v_member.arm,
      'offer_config_version', v_member.offer_config_version,
      'products', coalesce(v_arm_products, '{}'::jsonb)) end,
    'entitled', v_entitled,
    'independent_entitlement', public.access_independent_entitlement(p_user, v_now),
    'core_enforced', public.access_core_enforced(p_user, v_now),
    'grant_hours', v_cfg.grant_hours,
    'limits', jsonb_build_object(
      'offline_admission_limit', v_cfg.offline_admission_limit,
      'admission_completion_hours', v_cfg.admission_completion_hours,
      'scan_admission_hours', v_cfg.scan_admission_hours));
end $$;
revoke all on function public.access_state_for(uuid, text, text) from public, anon, authenticated;
grant execute on function public.access_state_for(uuid, text, text) to service_role;

create or replace function public.access_state(p_storefront text default null, p_currency text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then jsonb_build_object('eligibility', 'unauthenticated', 'server_now', now())
              else public.access_state_for(auth.uid(), p_storefront, p_currency) end;
$$;
revoke all on function public.access_state(text, text) from public, anon;
grant execute on function public.access_state(text, text) to authenticated, service_role;

-- Before an account exists (onboarding's Save screen): may this store country
-- be promised free access on sign-up right now? Says only whether the pilot is
-- open and for how long; nothing about any person. Per-account rules (email,
-- previous use, subscriber) still apply at the first Home visit.
create or replace function public.access_offer_open(p_storefront text default null, p_currency text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_cfg public.access_pilot_config;
  v_count integer;
  v_open boolean;
begin
  select * into v_cfg from public.access_pilot_config where id = 1;
  v_open := v_cfg.enrollment_enabled and v_cfg.starts_enabled and v_cfg.eligible_after is not null
    and p_currency is not null and upper(trim(p_currency)) = any (v_cfg.eligible_currencies)
    and (cardinality(v_cfg.eligible_storefronts) = 0 or p_storefront is null
         or upper(trim(p_storefront)) = any (v_cfg.eligible_storefronts));
  if v_open and v_cfg.max_members is not null then
    select count(*) into v_count from public.access_pilot_members where policy_version = v_cfg.policy_version;
    v_open := v_count < v_cfg.max_members;
  end if;
  return jsonb_build_object('open', coalesce(v_open, false), 'grant_hours', v_cfg.grant_hours);
end $$;
revoke all on function public.access_offer_open(text, text) from public;
grant execute on function public.access_offer_open(text, text) to anon, authenticated, service_role;

-- ── 8. First offer view: join the cohort (and assign an arm) ───────────────
-- Idempotent. Never raises for a normal refusal; returns the caller's state.
create or replace function public.prepare_access_offer(
  p_storefront text default null, p_currency text default null,
  p_platform text default null, p_app_version text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := auth.uid();
  v_cfg public.access_pilot_config;
  v_status text;
  v_member uuid;
  v_arm text;
  v_created timestamptz;
begin
  if v_caller is null then
    return jsonb_build_object('eligibility', 'unauthenticated', 'server_now', now());
  end if;
  -- Per-account serialisation before any eligibility read.
  perform 1 from public.profiles where id = v_caller for update;
  select * into v_cfg from public.access_pilot_config where id = 1;
  -- With a cap, joins are serialised so concurrent offer views cannot overshoot it.
  if v_cfg.max_members is not null then
    perform pg_advisory_xact_lock(hashtext('access_pilot_members_cap'));
  end if;
  if exists (select 1 from public.access_pilot_members where user_id = v_caller) then
    return public.access_state_for(v_caller, p_storefront, p_currency);
  end if;
  v_status := public.access_eligibility(v_caller, p_storefront, p_currency, v_cfg);
  if v_status <> 'eligible' then
    return public.access_state_for(v_caller, p_storefront, p_currency);
  end if;
  select created_at into v_created from auth.users where id = v_caller;
  if v_cfg.experiment_enabled then
    v_arm := public.access_arm_for(v_caller, v_cfg.experiment_key);
  end if;
  insert into public.access_pilot_members (user_id, policy_version, eligibility,
      experiment_key, arm, arm_assigned_at, offer_config_version)
  values (v_caller, v_cfg.policy_version,
      jsonb_build_object(
        'account_created_at', v_created,
        'storefront', upper(nullif(trim(p_storefront), '')),
        'currency', upper(nullif(trim(p_currency), '')),
        'storefront_basis', 'client_reported_store_product',
        'platform', left(nullif(trim(p_platform), ''), 16),
        'app_version', left(nullif(trim(p_app_version), ''), 32)),
      case when v_arm is null then null else v_cfg.experiment_key end,
      v_arm,
      case when v_arm is null then null else now() end,
      case when v_arm is null then null else v_cfg.offer_config_version end)
  on conflict do nothing
  returning id into v_member;
  if v_member is not null then
    insert into public.access_grant_events (member_id, user_id, event, detail)
    values (v_member, v_caller, 'member_joined', jsonb_build_object('policy_version', v_cfg.policy_version));
    if v_arm is not null then
      insert into public.access_grant_events (member_id, user_id, event, detail)
      values (v_member, v_caller, 'arm_assigned', jsonb_build_object(
        'experiment_key', v_cfg.experiment_key, 'arm', v_arm, 'offer_config_version', v_cfg.offer_config_version));
    end if;
  end if;
  return public.access_state_for(v_caller, p_storefront, p_currency);
end $$;
revoke all on function public.prepare_access_offer(text, text, text, text) from public, anon;
grant execute on function public.prepare_access_offer(text, text, text, text) to authenticated, service_role;

-- ── 9. Start: one atomic, idempotent grant_hours grant ────────────────────────
-- Statuses: started | existing | not_member | starts_paused | <eligibility>.
-- Retries and simultaneous calls return the original grant, never a new week.
create or replace function public.start_access_period(p_client_request_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := auth.uid();
  v_cfg public.access_pilot_config;
  v_member public.access_pilot_members;
  v_grant public.access_grants;
  v_email text;
  v_hash text;
  v_reason text;
begin
  if v_caller is null then
    return jsonb_build_object('status', 'unauthenticated');
  end if;
  perform 1 from public.profiles where id = v_caller for update;
  if not found then
    return jsonb_build_object('status', 'profile_pending');
  end if;
  select * into v_cfg from public.access_pilot_config where id = 1;
  select * into v_member from public.access_pilot_members where user_id = v_caller;
  if v_member.id is null then
    return jsonb_build_object('status', 'not_member', 'state', public.access_state_for(v_caller, null, null));
  end if;
  select * into v_grant from public.access_grants where member_id = v_member.id;
  if v_grant.id is not null then
    insert into public.access_grant_events (member_id, grant_id, user_id, event, detail)
    values (v_member.id, v_grant.id, v_caller, 'start_replayed',
            jsonb_build_object('client_request_id', p_client_request_id));
    return jsonb_build_object('status', 'existing', 'state', public.access_state_for(v_caller, null, null));
  end if;
  if not v_cfg.starts_enabled then
    v_reason := 'starts_paused';
  elsif public.access_independent_entitlement(v_caller) then
    -- Bought or was given Pro after joining: the free week would be wasted
    -- under another promise. They keep that access; no grant is consumed.
    v_reason := 'has_access';
  else
    select email into v_email from auth.users where id = v_caller;
    if v_email is not null then
      v_hash := public.access_email_hash(v_email);
      if exists (select 1 from public.access_grants g where g.email_hash = v_hash) then
        v_reason := 'already_used';
      end if;
    end if;
  end if;
  if v_reason is not null then
    insert into public.access_grant_events (member_id, user_id, event, detail)
    values (v_member.id, v_caller, 'start_refused', jsonb_build_object('reason', v_reason));
    return jsonb_build_object('status', v_reason, 'state', public.access_state_for(v_caller, null, null));
  end if;

  insert into public.access_grants (member_id, user_id, policy_version, started_at, ends_at, email_hash, client_request_id)
  values (v_member.id, v_caller, v_member.policy_version, now(),
          now() + make_interval(hours => v_cfg.grant_hours), v_hash, p_client_request_id)
  returning * into v_grant;
  -- Service-owned write: the guard trigger only freezes anon/authenticated,
  -- and this function runs as its owner.
  update public.profiles set access_pro_until = v_grant.ends_at where id = v_caller;
  insert into public.access_grant_events (member_id, grant_id, user_id, event, detail)
  values (v_member.id, v_grant.id, v_caller, 'started', jsonb_build_object(
    'client_request_id', p_client_request_id, 'ends_at', v_grant.ends_at,
    'arm', v_member.arm, 'experiment_key', v_member.experiment_key));
  return jsonb_build_object('status', 'started', 'state', public.access_state_for(v_caller, null, null));
end $$;
revoke all on function public.start_access_period(uuid) from public, anon;
grant execute on function public.start_access_period(uuid) to authenticated, service_role;

-- ── 10. Admissions: bounded completion of work admitted while entitled ──────
create table if not exists public.access_admissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('offline_lease', 'scan_review')),
  issued_at timestamptz not null default now(),
  entitled_until timestamptz,
  complete_by timestamptz not null,
  max_uses integer not null check (max_uses between 1 and 500),
  uses integer not null default 0 check (uses >= 0 and uses <= max_uses)
);
create index if not exists access_admissions_user_kind on public.access_admissions(user_id, kind, complete_by desc);
create table if not exists public.access_admission_uses (
  user_id uuid not null references auth.users(id) on delete cascade,
  external_id text not null check (length(external_id) between 1 and 200),
  admission_id uuid not null references public.access_admissions(id) on delete cascade,
  used_at timestamptz not null default now(),
  primary key (user_id, external_id)
);
alter table public.access_admissions enable row level security;
alter table public.access_admission_uses enable row level security;
revoke all on public.access_admissions, public.access_admission_uses from public, anon, authenticated;
grant all on public.access_admissions, public.access_admission_uses to service_role;

-- The end of the caller's current entitlement, as far as the DB knows it:
-- null = open-ended (lifetime / no period end), -infinity = not entitled.
create or replace function public.access_entitled_until(p_user uuid, p_now timestamptz default now())
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when not public.access_profile_entitled(p_user, p_now) then '-infinity'::timestamptz
    else (select case
      when coalesce(p.is_pro, false) and p.subscription_current_period_end is null
           and (p.subscription_status is null or p.subscription_status in ('active', 'trialing', 'past_due')) then null
      else greatest(
        case when coalesce(p.is_pro, false)
                  and (p.subscription_status is null or p.subscription_status in ('active', 'trialing', 'past_due'))
             then p.subscription_current_period_end end,
        case when coalesce(p.creator_pro_from, '-infinity'::timestamptz) <= p_now then p.creator_pro_until end,
        p.access_pro_until) end
      from public.profiles p where p.id = p_user) end;
$$;
revoke all on function public.access_entitled_until(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.access_entitled_until(uuid, timestamptz) to service_role;

-- Issue (or reuse) an admission. Only members need one; only an entitled
-- caller gets one. Statuses: issued | reused | not_required | not_entitled.
create or replace function public.request_access_admission(p_kind text, p_rows integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := auth.uid();
  v_cfg public.access_pilot_config;
  v_until timestamptz;
  v_adm public.access_admissions;
  v_max integer;
begin
  if v_caller is null then return jsonb_build_object('status', 'unauthenticated'); end if;
  if p_kind not in ('offline_lease', 'scan_review') then return jsonb_build_object('status', 'bad_kind'); end if;
  select * into v_cfg from public.access_pilot_config where id = 1;
  if not exists (select 1 from public.access_pilot_members where user_id = v_caller) then
    return jsonb_build_object('status', 'not_required');
  end if;
  v_until := public.access_entitled_until(v_caller);
  if v_until = '-infinity'::timestamptz then
    return jsonb_build_object('status', 'not_entitled');
  end if;
  if v_until is null then
    -- Open-ended access never needs a completion allowance.
    return jsonb_build_object('status', 'not_required');
  end if;
  if p_kind = 'offline_lease' then
    if v_cfg.offline_admission_limit = 0 then return jsonb_build_object('status', 'not_required'); end if;
    perform 1 from public.profiles where id = v_caller for update;
    select * into v_adm from public.access_admissions
     where user_id = v_caller and kind = 'offline_lease' and entitled_until = v_until
       and complete_by > now() and uses < max_uses
     order by issued_at desc limit 1;
    if v_adm.id is not null then
      return jsonb_build_object('status', 'reused', 'admission', to_jsonb(v_adm) - 'user_id');
    end if;
    v_max := v_cfg.offline_admission_limit;
    insert into public.access_admissions (user_id, kind, entitled_until, complete_by, max_uses)
    values (v_caller, 'offline_lease', v_until,
            v_until + make_interval(hours => v_cfg.admission_completion_hours), v_max)
    returning * into v_adm;
  else
    perform 1 from public.profiles where id = v_caller for update;
    if (select count(*) from public.access_admissions
         where user_id = v_caller and kind = 'scan_review'
           and issued_at > now() - make_interval(hours => v_cfg.scan_admission_hours)) >= v_cfg.scan_admission_window_cap then
      return jsonb_build_object('status', 'rate_limited');
    end if;
    v_max := least(greatest(coalesce(p_rows, v_cfg.scan_admission_max_rows), 1), v_cfg.scan_admission_max_rows);
    insert into public.access_admissions (user_id, kind, entitled_until, complete_by, max_uses)
    values (v_caller, 'scan_review', v_until,
            now() + make_interval(hours => v_cfg.scan_admission_hours), v_max)
    returning * into v_adm;
  end if;
  insert into public.access_grant_events (member_id, user_id, event, detail)
  select m.id, v_caller, 'admission_issued', jsonb_build_object('kind', p_kind, 'max_uses', v_max, 'complete_by', v_adm.complete_by)
    from public.access_pilot_members m where m.user_id = v_caller;
  return jsonb_build_object('status', 'issued', 'admission', to_jsonb(v_adm) - 'user_id');
end $$;
revoke all on function public.request_access_admission(text, integer) from public, anon;
grant execute on function public.request_access_admission(text, integer) to authenticated, service_role;

-- Bind idempotency keys (transactions.external_id) to an admission BEFORE the
-- insert. Re-registering a key is a no-op that does not consume a second use.
create or replace function public.register_admitted_writes(p_admission uuid, p_external_ids text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_caller uuid := auth.uid();
  v_adm public.access_admissions;
  v_id text;
  v_admitted text[] := '{}';
  v_refused text[] := '{}';
  v_status text;
begin
  if v_caller is null then return jsonb_build_object('status', 'unauthenticated'); end if;
  select * into v_adm from public.access_admissions where id = p_admission and user_id = v_caller for update;
  if v_adm.id is null then return jsonb_build_object('status', 'unknown_admission'); end if;
  if coalesce(cardinality(p_external_ids), 0) = 0 or cardinality(p_external_ids) > 500 then
    return jsonb_build_object('status', 'bad_request');
  end if;
  foreach v_id in array p_external_ids loop
    if v_id is null or length(v_id) not between 1 and 200 then
      v_refused := v_refused || coalesce(v_id, '');
      v_status := coalesce(v_status, 'bad_request');
      continue;
    end if;
    if exists (select 1 from public.access_admission_uses u where u.user_id = v_caller and u.external_id = v_id) then
      v_admitted := v_admitted || v_id;   -- replay: already bound, no new use
      continue;
    end if;
    if v_adm.complete_by <= now() then
      v_refused := v_refused || v_id; v_status := coalesce(v_status, 'expired');
      continue;
    end if;
    if v_adm.uses >= v_adm.max_uses then
      v_refused := v_refused || v_id; v_status := coalesce(v_status, 'exhausted');
      continue;
    end if;
    insert into public.access_admission_uses (user_id, external_id, admission_id) values (v_caller, v_id, v_adm.id);
    v_adm.uses := v_adm.uses + 1;
    v_admitted := v_admitted || v_id;
  end loop;
  update public.access_admissions set uses = v_adm.uses where id = v_adm.id;
  return jsonb_build_object('status', coalesce(v_status, 'ok'),
    'admitted', to_jsonb(v_admitted), 'refused', to_jsonb(v_refused), 'remaining', v_adm.max_uses - v_adm.uses);
end $$;
revoke all on function public.register_admitted_writes(uuid, text[]) from public, anon;
grant execute on function public.register_admitted_writes(uuid, text[]) to authenticated, service_role;

-- ── 11. Operator paths (service role only; audited) ─────────────────────────
-- A support correction moves the end of one grant. Never shortens a grant that
-- is already running unless p_allow_shorten (a fraud/abuse decision).
create or replace function public.admin_adjust_access_grant(
  p_user uuid, p_new_ends_at timestamptz, p_reason text, p_actor text, p_allow_shorten boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_grant public.access_grants;
begin
  if coalesce(length(trim(p_reason)), 0) < 3 or coalesce(length(trim(p_actor)), 0) < 2 then
    return jsonb_build_object('status', 'reason_and_actor_required');
  end if;
  perform 1 from public.profiles where id = p_user for update;
  select * into v_grant from public.access_grants where user_id = p_user for update;
  if v_grant.id is null then return jsonb_build_object('status', 'no_grant'); end if;
  if p_new_ends_at <= v_grant.started_at then return jsonb_build_object('status', 'invalid_end'); end if;
  if p_new_ends_at < v_grant.ends_at and not p_allow_shorten then
    return jsonb_build_object('status', 'would_shorten');
  end if;
  update public.access_grants set ends_at = p_new_ends_at, adjusted_at = now() where id = v_grant.id;
  -- A period end that came from this grant moves with it, so a shortening
  -- really shortens (the protect trigger keeps the later of the two otherwise).
  -- A later paid period end is never touched.
  update public.profiles
     set access_pro_until = p_new_ends_at,
         subscription_current_period_end = case
           when subscription_current_period_end = v_grant.ends_at then p_new_ends_at
           else subscription_current_period_end end
   where id = p_user;
  insert into public.access_grant_events (member_id, grant_id, user_id, event, detail)
  values (v_grant.member_id, v_grant.id, p_user, 'adjusted', jsonb_build_object(
    'from', v_grant.ends_at, 'to', p_new_ends_at, 'reason', left(p_reason, 200), 'actor', left(p_actor, 80)));
  return jsonb_build_object('status', 'adjusted', 'from', v_grant.ends_at, 'to', p_new_ends_at);
end $$;
revoke all on function public.admin_adjust_access_grant(uuid, timestamptz, text, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_adjust_access_grant(uuid, timestamptz, text, text, boolean) to service_role;

-- Clears the email hash after the retention period (default 400 days) and
-- deletes spent admissions. Members/grants stay, pseudonymous, for reporting.
create or replace function public.prune_access_pilot_evidence(p_retention_days integer default 400)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_hashes integer; v_adm integer;
begin
  update public.access_grants set email_hash = null
   where email_hash is not null and started_at < now() - make_interval(days => greatest(p_retention_days, 30));
  get diagnostics v_hashes = row_count;
  delete from public.access_admissions where complete_by < now() - interval '30 days';
  get diagnostics v_adm = row_count;
  return jsonb_build_object('hashes_cleared', v_hashes, 'admissions_deleted', v_adm);
end $$;
revoke all on function public.prune_access_pilot_evidence(integer) from public, anon, authenticated;
grant execute on function public.prune_access_pilot_evidence(integer) to service_role;

commit;
