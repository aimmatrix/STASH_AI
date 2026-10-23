-- Seven-day access pilot: server enforcement of core creation (23 Oct 2026).
--
-- Applies ONLY to pilot members (public.access_pilot_members) with no valid
-- entitlement, and only while access_pilot_config.enforcement_enabled. For
-- every other account each trigger below returns immediately after one
-- indexed lookup, so legacy users and old clients are unaffected (A08, A22).
--
-- What is refused (sqlstate PT402, message 'access_required'; PostgREST
-- answers HTTP 402, the status the app already treats as "Pro required"):
--   1. INSERTs of new records by the caller's own request (JWT role
--      'authenticated') into the core tables listed in section 2. UPDATE and
--      DELETE stay allowed: correcting, marking an existing bill paid and
--      deleting are preservation, not new use (DECISIONS.md D3). The core
--      triggers are AFTER INSERT on purpose: a BEFORE INSERT trigger also fires
--      for an INSERT ... ON CONFLICT DO UPDATE that ends up updating an
--      existing row (how the budget editor and plan recovery save edits), and
--      would refuse an edit. Raising in the AFTER trigger rolls the new row
--      back, so a refused insert leaves nothing behind. Inserts made
--      by triggers of an allowed statement (pg_trigger_depth() > 1) and by
--      service-role edge code are not the caller's direct action and pass;
--      edge functions enforce their own free paths (_shared/accessGate.ts).
--   2. Consumption of free-tier allowances (free_action_usage increments,
--      new atlas_message_requests / free_scan_requests / free_audit_results
--      rows and the profile counters) for an enforced owner, whoever the
--      caller is. The legacy free tier is not part of the pilot cohort's
--      terms. Refunds and avatar validation are never refused.
--
-- What is never refused: reading, updating or deleting existing rows,
-- profile/account changes, sign-out, deletion, billing, the split-bill
-- settlement path (splitbill-mark-paid / splitbill-submit-proof run as
-- service role) and transactions admitted by register_admitted_writes while
-- their admission is open (DECISIONS.md D4).
begin;

-- ── 1. The guards ──────────────────────────────────────────────────────────
create or replace function public.access_raise_required() returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'PT402', message = 'access_required',
    hint = 'Start your free week or subscribe to Stash Pro to add new records.';
end $$;

-- Caller-scoped: the caller's own direct insert.
create or replace function public.enforce_core_access() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then return new; end if;
  if public.access_core_enforced(auth.uid()) then
    perform public.access_raise_required();
  end if;
  return new;
end $$;

-- transactions: the same, plus admitted completion (offline lease / scan
-- review). The idempotency key must already be bound to an open admission.
create or replace function public.enforce_core_access_transactions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then return new; end if;
  v_uid := auth.uid();
  if not public.access_core_enforced(v_uid) then return new; end if;
  if new.external_id is not null and exists (
       select 1 from public.access_admission_uses u
         join public.access_admissions a on a.id = u.admission_id
        where u.user_id = v_uid and u.external_id = new.external_id
          and a.user_id = v_uid and a.complete_by > now()) then
    return new;
  end if;
  perform public.access_raise_required();
  return new;
end $$;

-- Owner-scoped: a new free-tier allowance request, whoever writes it.
create or replace function public.enforce_free_quota_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.access_core_enforced(new.user_id) then
    perform public.access_raise_required();
  end if;
  return new;
end $$;

-- free_action_usage: refuse a consumption (a new row, or `used` going up),
-- never a refund. Avatar validation is an account control, not core use.
create or replace function public.enforce_free_action_usage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.action = 'validate_avatar' then return new; end if;
  if tg_op = 'UPDATE' and coalesce(new.used, 0) <= coalesce(old.used, 0) then return new; end if;
  if public.access_core_enforced(new.user_id) then
    perform public.access_raise_required();
  end if;
  return new;
end $$;

-- Owner-scoped: the free-tier counters kept on profiles (Atlas messages,
-- the free Solon call, the free complaint draft, the onboarding statement
-- scan). Fires only when one of those columns is in the UPDATE.
create or replace function public.enforce_free_quota_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (coalesce(new.atlas_messages_this_month, 0) > coalesce(old.atlas_messages_this_month, 0)
      or (coalesce(new.solon_free_call_used, false) and not coalesce(old.solon_free_call_used, false))
      or (coalesce(new.complaint_free_used, false) and not coalesce(old.complaint_free_used, false))
      or coalesce(new.onboarding_scan_count, 0) > coalesce(old.onboarding_scan_count, 0))
     and public.access_core_enforced(new.id) then
    perform public.access_raise_required();
  end if;
  return new;
end $$;

revoke all on function public.access_raise_required(), public.enforce_core_access(),
  public.enforce_core_access_transactions(), public.enforce_free_quota_owner(),
  public.enforce_free_action_usage(), public.enforce_free_quota_profile() from public, anon, authenticated;

-- ── 2. Attach. Tables missing in an environment are skipped, not created. ──
do $$
declare
  t text;
  core_tables text[] := array[
    'goals', 'goal_contributions', 'goal_contributors', 'goal_plans', 'pots', 'runways',
    'obligations', 'recurring_payments', 'subscriptions', 'category_budgets', 'weekly_plans',
    'spend_plans', 'planned_cashflows', 'bank_accounts', 'auto_save_rules', 'shopping_lists',
    'transaction_rules', 'split_bills', 'split_bill_participants', 'challenges'];
  quota_tables text[] := array['atlas_message_requests', 'free_scan_requests', 'free_audit_results'];
begin
  if to_regclass('public.transactions') is not null then
    execute 'drop trigger if exists trg_access_enforce_core on public.transactions';
    execute 'create trigger trg_access_enforce_core after insert on public.transactions
             for each row execute function public.enforce_core_access_transactions()';
  end if;
  foreach t in array core_tables loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists trg_access_enforce_core on public.%I', t);
      execute format('create trigger trg_access_enforce_core after insert on public.%I
                      for each row execute function public.enforce_core_access()', t);
    end if;
  end loop;
  foreach t in array quota_tables loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists trg_access_enforce_quota on public.%I', t);
      execute format('create trigger trg_access_enforce_quota before insert on public.%I
                      for each row execute function public.enforce_free_quota_owner()', t);
    end if;
  end loop;
  if to_regclass('public.free_action_usage') is not null then
    execute 'drop trigger if exists trg_access_enforce_quota on public.free_action_usage';
    execute 'create trigger trg_access_enforce_quota before insert or update on public.free_action_usage
             for each row execute function public.enforce_free_action_usage()';
  end if;
end $$;

-- Only the columns that exist here (onboarding_scan_count and
-- atlas_messages_this_month are production columns).
do $$
declare
  cols text[];
begin
  select array_agg(column_name::text order by column_name) into cols
    from information_schema.columns
   where table_schema = 'public' and table_name = 'profiles'
     and column_name in ('atlas_messages_this_month', 'solon_free_call_used', 'complaint_free_used', 'onboarding_scan_count');
  if coalesce(cardinality(cols), 0) = 4 then
    execute 'drop trigger if exists trg_access_enforce_quota on public.profiles';
    execute format('create trigger trg_access_enforce_quota before update of %s on public.profiles
                    for each row execute function public.enforce_free_quota_profile()',
                   array_to_string(cols, ', '));
  end if;
end $$;

-- ── 3. Basic export stays free: a read-only, own-rows CSV feed ─────────────
-- (P04/A20/B14). Rows the caller already owns; no analysis, no AI.
create or replace function public.export_my_transactions(p_from timestamptz default null, p_to timestamptz default null)
returns table (created_at timestamptz, type text, amount numeric, currency_code text, category text,
               merchant text, description text, source text)
language sql stable security definer set search_path = '' as $$
  select t.created_at, t.type, t.amount, t.currency_code, t.category, t.merchant, t.description, t.source
    from public.transactions t
   where t.user_id = auth.uid()
     and auth.uid() is not null
     and not coalesce(t.is_sample, false)
     and (p_from is null or t.created_at >= p_from)
     and (p_to is null or t.created_at < p_to)
   order by t.created_at desc
   limit 20000;
$$;
revoke all on function public.export_my_transactions(timestamptz, timestamptz) from public, anon;
grant execute on function public.export_my_transactions(timestamptz, timestamptz) to authenticated, service_role;

commit;
