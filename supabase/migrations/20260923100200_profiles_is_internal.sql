-- STAGED 2026-09-23 (feat/uk-activation-2026-09, W8). NOT APPLIED.
-- Apply by NAME through MCP apply_migration (name: profiles_is_internal), never
-- `supabase db push`. Independent of every other staged migration; the
-- lifecycle backlog cohort (20260923100500) and the UK activation metric
-- (scripts/metrics/uk_activation_week1.sql) read this column, so apply it
-- before either of those.
--
-- Why: owner, QA and demo accounts are excluded from analytics by an email
-- regex today (scripts/posthog/lib.cjs), which needs email in PostHog and
-- misses QA domains. `profiles.is_internal` becomes the one source of truth:
-- the app stamps it on the PostHog person at launch (lib/analyticsTraits.ts),
-- scripts/posthog/mark-internal.mjs backfills persons, every HogQL query and the
-- project test-account filter key on it, and the SQL metrics and the backlog
-- cohort filter on it.
--
-- Clients can READ their own flag (table-level SELECT + the own-row RLS policy)
-- but never set it: there is deliberately NO `grant update (is_internal)`, and
-- both profile guard triggers pin it for the client roles (an INSERT by
-- `authenticated` is forced to false; an UPDATE keeps the old value). Only
-- service_role / SQL can change it.
--
-- ── Before applying: count the seed, read-only (expect about 17 rows) ─────────
--   select count(*)
--   from public.profiles p join auth.users u on u.id = p.id
--   where lower(u.email) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
--      or lower(u.email) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
--      or lower(u.email) ~ '@(stashai|astraai)\.co\.uk$'
--      or u.id in ('73d332d3-fa1c-4d4a-a58a-245857dde35a','9dd6c1e2-a756-40f2-9029-095690f49cf9',
--                  '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd','742ac0fd-0d94-43b5-8c7d-52c95d5515ed',
--                  '8f74438b-8b92-4635-b293-00e6943c8225');
--   Live 2026-09-23: 17 rows (10 by the PostHog email rule, 6 by the QA rule,
--   1 by the company domains, 5 by id; overlapping; 0 anonymous).
-- After applying: `select count(*) from public.profiles where is_internal;`
-- should return the same number.
--
-- The seed runs ONCE. Nothing flags accounts created later: no trigger, no job.
-- Re-run the seed UPDATE at the end of this file (verbatim, idempotent) whenever
-- new QA / sim / @example.com accounts exist, before mark-internal.mjs and
-- before reading any metric (scripts/posthog/README.md, run order).
--
-- ── Pulled live, read-only, 2026-09-23 (project inilmwnucqhxdnznlidt) ────────
-- profiles.is_internal: absent. Table grants to authenticated: SELECT, INSERT
-- (table level); UPDATE is column level (67 of 99 columns). anon: SELECT.
-- RLS: "Users can view own profile", "Users can view own profile region",
-- "Users manage own profile" (all auth.uid() = id).
-- Triggers: trg_a_guard_profile_insert BEFORE INSERT → guard_profile_insert_columns();
-- trg_guard_profile_entitlement BEFORE UPDATE → guard_profile_entitlement_columns().
-- The other BEFORE UPDATE triggers (protect_*_pro_window, guard_creator_pro_window,
-- seed_balance_on_onboarding_complete) only re-assert existing entitlement
-- invariants, so the seed UPDATE below cannot change anyone's access.
--
-- ROLLBACK reference, the live bodies before this migration:
--
--   CREATE OR REPLACE FUNCTION public.guard_profile_insert_columns()
--    RETURNS trigger
--    LANGUAGE plpgsql
--    SET search_path TO 'public', 'pg_temp'
--   AS $function$
--   begin
--     if current_user in ('authenticated', 'anon') then
--       new.is_pro := false;
--       new.subscription_status := 'inactive';
--       new.subscription_current_period_end := null;
--       new.subscription_tier := 'free';
--       new.subscription_expires_at := null;
--       new.solon_free_call_used := false;
--       new.solon_free_call_used_at := null;
--       new.referral_pro_until := null;
--       new.referred_by := null;
--       new.referral_reward_granted_at := null;
--       new.referrer_rewarded_at := null;
--       new.referral_code := public.gen_referral_code();
--       new.complaint_free_used := false;
--       new.complaint_free_used_at := null;
--       new.points_pro_until := null;
--       new.family_pro_until := null;
--       new.retention_pro_until := null;
--       new.retention_granted_at := null;
--       new.retention_reason := null;
--       new.pro_plan := null;
--     end if;
--     return new;
--   end;
--   $function$
--
--   CREATE OR REPLACE FUNCTION public.guard_profile_entitlement_columns()
--    RETURNS trigger
--    LANGUAGE plpgsql
--    SET search_path TO 'public', 'pg_temp'
--   AS $function$
--   begin
--     if current_user in ('authenticated', 'anon') then
--       new.is_pro := old.is_pro;
--       new.subscription_status := old.subscription_status;
--       new.subscription_current_period_end := old.subscription_current_period_end;
--       new.subscription_tier := old.subscription_tier;
--       new.subscription_expires_at := old.subscription_expires_at;
--       new.solon_free_call_used := old.solon_free_call_used;
--       new.solon_free_call_used_at := old.solon_free_call_used_at;
--       new.referral_pro_until := old.referral_pro_until;
--       new.referred_by := old.referred_by;
--       new.referral_reward_granted_at := old.referral_reward_granted_at;
--       new.referrer_rewarded_at := old.referrer_rewarded_at;
--       new.referral_code := old.referral_code;
--       new.complaint_free_used := old.complaint_free_used;
--       new.complaint_free_used_at := old.complaint_free_used_at;
--       new.points_pro_until := old.points_pro_until;
--       new.family_pro_until := old.family_pro_until;
--       new.retention_pro_until := old.retention_pro_until;
--       new.retention_granted_at := old.retention_granted_at;
--       new.retention_reason := old.retention_reason;
--       new.pro_plan := old.pro_plan;
--     end if;
--     return new;
--   end;
--   $function$
--
-- To roll back: re-run those two bodies, then
--   alter table public.profiles drop column if exists is_internal;
-- (drop 20260923100500's function first if it has been applied: it reads the column).

alter table public.profiles
  add column if not exists is_internal boolean not null default false;

comment on column public.profiles.is_internal is
  'Owner / QA / demo account. Excluded from analytics, metrics and lifecycle cohorts. Service-role only: clients can read their own but never write it (guard triggers pin it).';

create or replace function public.guard_profile_insert_columns()
 returns trigger
 language plpgsql
 set search_path to 'public', 'pg_temp'
as $function$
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
    new.is_internal := false;
  end if;
  return new;
end;
$function$;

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
    new.is_internal := old.is_internal;
  end if;
  return new;
end;
$function$;

-- Seed. The first pattern is INTERNAL_EMAIL_REGEX from scripts/posthog/lib.cjs
-- verbatim (guarded by __tests__/isInternalMigration.test.ts); the next two add
-- the QA / sim-verify addresses and the company domains; the ids are the owner,
-- demo and QA accounts from supabase/functions/adhoc-email/index.ts
-- (INTERNAL_USER_IDS). Re-running is a no-op.
update public.profiles p
set is_internal = true
from auth.users u
where u.id = p.id
  and not p.is_internal
  and (
    lower(u.email) ~ '(ammadatu|matrixm\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\.com)'
    or lower(u.email) ~ '(@example\.com$|@stashai-qa\.test$|^simverify|^aimmatrix)'
    or lower(u.email) ~ '@(stashai|astraai)\.co\.uk$'
    or u.id in (
      '73d332d3-fa1c-4d4a-a58a-245857dde35a', -- owner
      '9dd6c1e2-a756-40f2-9029-095690f49cf9', -- owner
      '1bee8f7b-8c6d-4ee6-9afe-d222950f4dfd', -- demo
      '742ac0fd-0d94-43b5-8c7d-52c95d5515ed', -- QA
      '8f74438b-8b92-4635-b293-00e6943c8225'  -- QA
    )
  );
