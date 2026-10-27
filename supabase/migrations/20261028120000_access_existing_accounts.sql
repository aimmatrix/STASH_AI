-- Existing accounts get the same 14-day free Pro clock as new ones (owner decision, 27 Oct 2026).
--
-- Until now the pilot excluded every account created before access_pilot_config.eligible_after ("not_new"), and the
-- DB cannot lock an account that was never a member (access_core_enforced). This migration adds ONE off-by-default
-- switch, include_existing_accounts. With it on (and enrollment on, eligible_after set) an account older than
-- eligible_after is eligible by the SAME rules as a new one: verified email, not internal, no paid / promo /
-- referral / creator / retention access, no earlier subscription, no earlier grant for the same mailbox, UK store.
-- It joins at its first Home visit in a build that has the pilot on, the 14 days start automatically, and from day 15
-- (with enforcement on) new records need Stash Pro exactly as for a new account. An account that never opens such a
-- build never becomes a member, so it is never locked and never surprised.
--
-- What changes:
--   1. access_pilot_config.include_existing_accounts  boolean, default FALSE (inert: nothing changes until set).
--   2. access_eligibility: the 'not_new' test is skipped for existing accounts only while the switch is on.
--   3. prepare_access_offer: records eligibility.existing_account on the member row and never assigns an existing
--      account a price-experiment arm (the experiment stays a new-account experiment).
--   4. access_state_for: one more key, existing_account, so the app can word the notice for someone who has been
--      using Stash free ("You have been using Stash free...") instead of "new accounts".
--   5. access_existing_accounts_report(): counts by cohort (existing / new), service role only.
-- Nothing else is touched: enforcement, the gate in the edge functions, the allowance and the experiment are the same
-- code. eligible_after keeps its meaning (the new/existing boundary); max_members still counts every member.
-- Rollback: docs/implementation/stash-experience/rollback-seven-day-access.sql (part 1 switches it off).

alter table public.access_pilot_config
  add column if not exists include_existing_accounts boolean not null default false;
alter table public.access_pilot_config
  drop constraint if exists access_pilot_existing_needs_cutoff;
alter table public.access_pilot_config
  add constraint access_pilot_existing_needs_cutoff check (not include_existing_accounts or eligible_after is not null);

-- ── Eligibility ────────────────────────────────────────────────────────────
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
  -- Accounts created before eligible_after are existing accounts: they are not_new unless the operator
  -- has included them (include_existing_accounts). Everything below applies to them exactly as to new ones.
  if p_cfg.eligible_after is null
     or (v_user.created_at < p_cfg.eligible_after and not p_cfg.include_existing_accounts) then
    return 'not_new';
  end if;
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

-- ── First offer view ───────────────────────────────────────────────────────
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
  v_existing boolean;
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
  -- eligible_after is set whenever the status is eligible (access_eligibility).
  v_existing := v_created < v_cfg.eligible_after;
  -- The price experiment is a new-account experiment: an existing account is never assigned an arm.
  if v_cfg.experiment_enabled and not v_existing then
    v_arm := public.access_arm_for(v_caller, v_cfg.experiment_key);
  end if;
  insert into public.access_pilot_members (user_id, policy_version, eligibility,
      experiment_key, arm, arm_assigned_at, offer_config_version)
  values (v_caller, v_cfg.policy_version,
      jsonb_build_object(
        'account_created_at', v_created,
        'existing_account', v_existing,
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
    values (v_member, v_caller, 'member_joined', jsonb_build_object('policy_version', v_cfg.policy_version, 'existing_account', v_existing));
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

-- ── The caller's state says whether the account is an existing one ───────
create or replace function public.access_state_for(p_user uuid, p_storefront text, p_currency text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_cfg public.access_pilot_config;
  v_member public.access_pilot_members;
  v_grant public.access_grants;
  v_now timestamptz := now();
  v_entitled boolean;
  v_arm_products jsonb;
  v_existing boolean;
begin
  select * into v_cfg from public.access_pilot_config where id = 1;
  select * into v_member from public.access_pilot_members where user_id = p_user;
  if v_member.id is not null then
    select * into v_grant from public.access_grants where member_id = v_member.id;
  end if;
  v_entitled := public.access_profile_entitled(p_user, v_now);
  -- A member keeps the answer recorded when they joined; anyone else is existing when their account is older
  -- than eligible_after (null when that is unset, so false).
  v_existing := case when v_member.id is not null
      then coalesce((v_member.eligibility ->> 'existing_account')::boolean, false)
      else coalesce((select u.created_at < v_cfg.eligible_after from auth.users u where u.id = p_user), false) end;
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
    'existing_account', v_existing,
    'limits', jsonb_build_object(
      'offline_admission_limit', v_cfg.offline_admission_limit,
      'admission_completion_hours', v_cfg.admission_completion_hours,
      'scan_admission_hours', v_cfg.scan_admission_hours),
    'expired_allowance', public.access_allowance_status(p_user, v_now));
end $$;

revoke all on function public.access_state_for(uuid, text, text) from public, anon, authenticated;
grant execute on function public.access_state_for(uuid, text, text) to service_role;

-- ── Readout by cohort ──────────────────────────────────────────────────────
-- Members of the current policy split into existing and new accounts: joined, started, ended, and paid after
-- joining (production RevenueCat events only, same filter as access_pilot_report). Test members are excluded.
-- One row per cohort; amounts are not summed across currencies.
create or replace function public.access_existing_accounts_report(p_as_of timestamptz default now())
returns jsonb language sql stable security definer set search_path = '' as $$
  with members as (
    select m.id as member_id, m.user_id, m.joined_at,
           coalesce((m.eligibility ->> 'existing_account')::boolean, false) as existing,
           g.started_at, g.ends_at
      from public.access_pilot_members m
      left join public.access_grants g on g.member_id = m.id
     where not m.is_test and m.joined_at <= p_as_of
  ),
  paid as (
    select distinct mb.member_id
      from members mb
      join public.revenuecat_webhook_events e on e.user_id = mb.user_id
     where upper(coalesce(e.environment, '')) = 'PRODUCTION'
       and e.event_type in ('INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE')
       and e.price_in_purchased_currency > 0
       and e.event_at >= mb.joined_at and e.event_at <= p_as_of
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'cohort', case when t.existing then 'existing' else 'new' end,
           'joined', t.joined, 'started', t.started, 'ended', t.ended, 'still_running', t.running,
           'paid_after_joining', t.paid) order by t.existing desc), '[]'::jsonb)
  from (
    select mb.existing,
           count(*) as joined,
           count(*) filter (where mb.started_at is not null) as started,
           count(*) filter (where mb.ends_at is not null and mb.ends_at <= p_as_of) as ended,
           count(*) filter (where mb.ends_at is not null and mb.ends_at > p_as_of) as running,
           count(*) filter (where mb.member_id in (select member_id from paid)) as paid
      from members mb group by mb.existing
  ) t;
$$;
revoke all on function public.access_existing_accounts_report(timestamptz) from public, anon, authenticated;
grant execute on function public.access_existing_accounts_report(timestamptz) to service_role;
