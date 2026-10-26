-- Free weekly allowance of manual expenses after the free Pro ends (DECISIONS D26,
-- 25 Oct 2026; spec: docs/implementation/stash-experience/ALLOWANCE-SPEC-2026-10-25.md).
--
-- Additive and OFF by default: with access_pilot_config.expired_allowance_enabled
-- false (the shipped value) every refusal below is the strict D2/D3 behaviour of
-- 20261023120100, with the same message and the same hint. Nothing here touches a
-- legacy account, a subscriber, an active member or a member who has not started:
-- the allowance can only ever open one door, and only for a member whose free
-- grant has ENDED and who has no other entitlement (access_core_enforced).
--
-- What the allowance is: a new `transactions` row with type = 'expense',
-- source = 'manual' and a NEGATIVE amount (the app stores an expense as a negative
-- amount: QuickExpenseModal, log_manual_transaction, log_siri_expense), inserted
-- by the caller's own request. A manual 'expense' with a zero or positive amount
-- is not an expense the app can have written, so it is refused with the ordinary
-- hint and takes no slot. Income, transfers, statement imports and scans, split
-- bills, new plans / bills / goals / budgets and every edge-function path
-- (Atlas, Solon, scans) stay Pro. Editing and
-- deleting existing rows stay free (D3), with one exception: a row that took an
-- allowance slot must stay a manual expense (section 4b), or the slot would be a
-- way to add income or a scan for free. A row bound to an open admission still
-- passes first (D4) and does not use the allowance.
--
-- How it is counted: a LEDGER (public.access_allowance_uses), not a count of the
-- rows that exist, so deleting an expense later does not give its slot back.
-- The one exception is Undo: deleting the expense within 10 minutes of saving
-- it hands the slot back (section 4b), because nothing is kept. Either way the
-- expenses a member keeps from one week can never exceed the weekly size. The
-- week runs Monday 00:00 to Monday 00:00 Europe/London (the cohort is UK-only;
-- the zone's clock changes are handled by the zone, not by adding 24 h). A
-- per-member advisory lock is taken before counting, so two simultaneous saves
-- can never both take the last slot.
--
-- The refusal beyond the allowance is the existing one (sqlstate PT402, message
-- 'access_required') with hint 'allowance_used', so the app can tell "used up
-- this week" from "locked". The trigger stays AFTER INSERT for the reason given
-- in 20261023120100 (an upsert that only updates an existing row must not be
-- refused); raising here rolls the new row and its ledger row back together.
--
-- Rollback: docs/implementation/stash-experience/rollback-seven-day-access.sql
-- (part 1 switches the allowance off and drops the two guards of section 4b;
-- part 2 drops the ledger and the columns).
begin;

-- ── 1. The switch and its size ──────────────────────────────────────────────
alter table public.access_pilot_config
  -- Off = strict behaviour. The app only promises the allowance when the server says it is on.
  add column if not exists expired_allowance_enabled boolean not null default false,
  -- Manual expenses per London calendar week once the free grant has ended.
  add column if not exists expired_allowance_per_week integer not null default 5
    constraint access_pilot_allowance_per_week check (expired_allowance_per_week between 1 and 20);

-- ── 2. The ledger ───────────────────────────────────────────────────────────
-- No foreign key to transactions on purpose: deleting the expense after the
-- 10-minute Undo window must not return the slot (section 4b gives it back
-- inside the window). It does follow the account (personal data leaves with it).
create table if not exists public.access_allowance_uses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- The Monday (London) of the week the slot was taken in.
  week_start date not null,
  transaction_id uuid not null unique,
  created_at timestamptz not null default now()
);
create index if not exists access_allowance_uses_user_week on public.access_allowance_uses(user_id, week_start);
alter table public.access_allowance_uses enable row level security;
revoke all on public.access_allowance_uses from public, anon, authenticated;
grant all on public.access_allowance_uses to service_role;

-- ── 3. Week, applicability and status ───────────────────────────────────────
-- The Monday (Europe/London) of the week containing p_now. date_trunc('week')
-- is ISO (Monday); doing it on the London wall clock is what makes the weeks
-- containing the 25 Oct 2026 and 28 Mar 2027 clock changes 169 h and 167 h long
-- instead of shifting the reset by an hour.
create or replace function public.access_allowance_week_start(p_now timestamptz)
returns date language sql stable set search_path = '' as $$
  select date_trunc('week', p_now at time zone 'Europe/London')::date;
$$;

-- Does the allowance apply to this account at p_now: the switch is on, the
-- account is enforced (a member with no valid entitlement) AND its grant has
-- ended. A member who has not started has no grant and is not covered.
create or replace function public.access_allowance_applies(p_user uuid, p_now timestamptz default now())
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_cfg public.access_pilot_config;
begin
  if p_user is null then return false; end if;
  select * into v_cfg from public.access_pilot_config where id = 1;
  if not found or not v_cfg.expired_allowance_enabled then return false; end if;
  if not public.access_core_enforced(p_user, p_now) then return false; end if;
  return exists (select 1 from public.access_grants g where g.user_id = p_user and g.ends_at <= p_now);
end $$;

-- The caller's allowance, as access_state_for embeds it. `applies` already includes
-- the switch, so a client that reads only `applies` / `remaining` can never
-- promise a slot the server would refuse; `enabled` is the switch itself, for
-- the copy that promises the allowance to a member who is still in the free period.
create or replace function public.access_allowance_status(p_user uuid, p_now timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_cfg public.access_pilot_config;
  v_week date := public.access_allowance_week_start(p_now);
  v_per_week integer;
  v_applies boolean;
  v_used integer;
begin
  select * into v_cfg from public.access_pilot_config where id = 1;
  v_per_week := coalesce(v_cfg.expired_allowance_per_week, 5);
  v_applies := public.access_allowance_applies(p_user, p_now);
  select count(*)::integer into v_used
    from public.access_allowance_uses u where u.user_id = p_user and u.week_start = v_week;
  return jsonb_build_object(
    'enabled', coalesce(v_cfg.expired_allowance_enabled, false),
    'per_week', v_per_week,
    'applies', v_applies,
    'used_this_week', v_used,
    'remaining', case when v_applies then greatest(v_per_week - v_used, 0) else 0 end,
    'week_start', v_week,
    'resets_at', ((v_week + 7)::timestamp at time zone 'Europe/London'));
end $$;

-- The refusal for a manual expense beyond the allowance: the same error as
-- access_raise_required(), distinguished only by its hint.
create or replace function public.access_raise_allowance_used() returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'PT402', message = 'access_required', hint = 'allowance_used';
end $$;

revoke all on function public.access_allowance_week_start(timestamptz),
  public.access_allowance_applies(uuid, timestamptz),
  public.access_allowance_status(uuid, timestamptz),
  public.access_raise_allowance_used() from public, anon, authenticated;
grant execute on function public.access_allowance_week_start(timestamptz),
  public.access_allowance_applies(uuid, timestamptz),
  public.access_allowance_status(uuid, timestamptz),
  public.access_raise_allowance_used() to service_role;

-- ── 4. Enforcement: the transactions guard, with the allowance ─────────────
-- Identical to 20261023120100 up to and including the admission check. Then,
-- before refusing: a manual expense (negative amount, as the app stores it) of a
-- member whose allowance applies takes a slot if the week still has one. A zero,
-- positive or null amount never reaches the slot test: it falls through to the
-- ordinary refusal (same message, ordinary hint, no ledger row), also when the
-- week is used up.
create or replace function public.enforce_core_access_transactions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_now timestamptz := now();
  v_week date;
  v_per_week integer;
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
  if new.type = 'expense' and new.source = 'manual' and coalesce(new.amount, 0) < 0
     and public.access_allowance_applies(v_uid, v_now) then
    -- Serialise this member's saves so two of them cannot both take the last slot.
    perform pg_advisory_xact_lock(hashtextextended('access_allowance:' || v_uid::text, 0));
    v_week := public.access_allowance_week_start(v_now);
    select c.expired_allowance_per_week into v_per_week from public.access_pilot_config c where c.id = 1;
    if (select count(*) from public.access_allowance_uses u
         where u.user_id = v_uid and u.week_start = v_week) < v_per_week then
      insert into public.access_allowance_uses (user_id, week_start, transaction_id)
      values (v_uid, v_week, new.id);
      return new;
    end if;
    perform public.access_raise_allowance_used();
  end if;
  perform public.access_raise_required();
  return new;
end $$;
revoke all on function public.enforce_core_access_transactions() from public, anon, authenticated;

-- ── 4b. An allowance row stays a manual expense; Undo gives its slot back ──
-- Two guards on public.transactions, both for a row that took an allowance slot
-- (it has a row in access_allowance_uses), both inert while the switch is off or
-- when the owner is not enforced, and both skipped for work done by another
-- trigger (pg_trigger_depth() > 1, as in the guards above).
--
-- 1. BEFORE UPDATE OF id, type, source, amount, by the caller's own request:
--    the row may not be turned into income, a transfer or a scan / import, may
--    not get a zero or positive amount (the app stores an expense as a negative
--    amount), and may not change its id (which would detach it from its ledger
--    row and unlock every other edit). Ordinary edits of an allowance row (a
--    different negative amount, merchant, category, date, notes, wallet) stay
--    free, so the guard only fires when one of those four columns is in the
--    UPDATE. An upsert's update path is an UPDATE, so it is guarded too.
--    Refused like every other refusal here: PT402, access_required, ordinary hint.
-- 2. AFTER DELETE: when the deleted expense's ledger row was created less than
--    10 minutes ago (Undo, or the app rolling back a save whose balance step
--    failed), the ledger row is deleted with it and the slot comes back. After
--    10 minutes the slot stays used. The refund and the delete commit together,
--    and inserts are serialised by the lock above, so a refund can only ever
--    lower the count: the kept expenses of a week never exceed the weekly size.
--    Anyone's delete of the row counts (a support clean-up of a fresh row too).
create or replace function public.guard_allowance_row_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated' then return new; end if;
  -- Cheapest test first: one probe of the unique index finds the rows that took a slot.
  if not exists (select 1 from public.access_allowance_uses u where u.transaction_id = old.id) then return new; end if;
  if not exists (select 1 from public.access_pilot_config c where c.id = 1 and c.expired_allowance_enabled) then return new; end if;
  if not public.access_core_enforced(old.user_id) then return new; end if;
  if new.id is distinct from old.id
     or new.type is distinct from 'expense'
     or new.source is distinct from 'manual'
     or coalesce(new.amount, 0) >= 0 then
    perform public.access_raise_required();
  end if;
  return new;
end $$;

create or replace function public.release_allowance_slot_on_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_use uuid;
begin
  if pg_trigger_depth() > 1 then return old; end if;
  -- Cheapest test first: nearly every delete has no ledger row and stops here.
  select u.id into v_use from public.access_allowance_uses u
   where u.transaction_id = old.id and u.user_id = old.user_id
     and u.created_at >= now() - interval '10 minutes';
  if v_use is null then return old; end if;
  if not exists (select 1 from public.access_pilot_config c where c.id = 1 and c.expired_allowance_enabled) then return old; end if;
  if not public.access_core_enforced(old.user_id) then return old; end if;
  delete from public.access_allowance_uses where id = v_use;
  return old;
end $$;

revoke all on function public.guard_allowance_row_update(), public.release_allowance_slot_on_delete()
  from public, anon, authenticated;

do $$
begin
  if to_regclass('public.transactions') is not null then
    execute 'drop trigger if exists trg_access_allowance_row_guard on public.transactions';
    execute 'create trigger trg_access_allowance_row_guard before update of id, type, source, amount on public.transactions
             for each row execute function public.guard_allowance_row_update()';
    execute 'drop trigger if exists trg_access_allowance_undo on public.transactions';
    execute 'create trigger trg_access_allowance_undo after delete on public.transactions
             for each row execute function public.release_allowance_slot_on_delete()';
  end if;
end $$;

-- ── 5. The caller's state carries the allowance ────────────────────────────
-- 20261023120000's access_state_for plus one key. Always present for an
-- authenticated caller; `enabled` says whether the app may promise it.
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
      'scan_admission_hours', v_cfg.scan_admission_hours),
    'expired_allowance', public.access_allowance_status(p_user, v_now));
end $$;
revoke all on function public.access_state_for(uuid, text, text) from public, anon, authenticated;
grant execute on function public.access_state_for(uuid, text, text) to service_role;

-- ── 6. Readout: allowance expenses per arm ─────────────────────────────────
-- 20261023120200's access_pilot_report plus one count: ledger rows of assigned,
-- non-test, matured members inside the same horizon window as AI cost and
-- revenue (so arms stay comparable). One extra join; everything else is unchanged.
create or replace function public.access_pilot_report(
  p_as_of timestamptz default now(),
  p_horizon_days integer default 60,
  p_takehome numeric default null,
  p_token_prices jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_out jsonb := '[]'::jsonb;
  r record;
begin
  if p_horizon_days not between 1 and 400 then raise exception 'horizon out of range'; end if;
  for r in
    with members as (
      select m.id as member_id, m.user_id, coalesce(m.arm, 'none') as arm, coalesce(m.experiment_key, 'none') as experiment_key,
             coalesce(m.arm_assigned_at, m.joined_at) as assigned_at, m.is_test,
             g.started_at, g.ends_at,
             coalesce(m.arm_assigned_at, m.joined_at) + make_interval(days => p_horizon_days) <= p_as_of as matured,
             coalesce(m.arm_assigned_at, m.joined_at) + interval '30 days' <= p_as_of as matured_30d
        from public.access_pilot_members m
        left join public.access_grants g on g.member_id = m.id
       where coalesce(m.arm_assigned_at, m.joined_at) <= p_as_of
    ),
    revenue as (
      select mb.member_id, e.currency,
             sum(e.price_in_purchased_currency) filter (where e.price_in_purchased_currency > 0) as gross,
             sum(-e.price_in_purchased_currency) filter (where e.price_in_purchased_currency < 0) as reversed,
             min(e.event_at) filter (where e.event_type in ('INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE')
                                        and e.price_in_purchased_currency > 0) as first_paid_at,
             count(*) filter (where e.event_type = 'RENEWAL' and e.price_in_purchased_currency > 0) as renewals
        from members mb
        join public.revenuecat_webhook_events e on e.user_id = mb.user_id
       where upper(coalesce(e.environment, '')) = 'PRODUCTION'
         and e.event_at >= mb.assigned_at
         and e.event_at < least(p_as_of, mb.assigned_at + make_interval(days => p_horizon_days))
       group by mb.member_id, e.currency
    ),
    sandbox as (
      select count(*) as n
        from members mb join public.revenuecat_webhook_events e on e.user_id = mb.user_id
       where upper(coalesce(e.environment, '')) <> 'PRODUCTION'
    ),
    cost as (
      select mb.member_id,
             sum(coalesce(c.input_tokens, 0)) as input_tokens,
             sum(coalesce(c.output_tokens, 0)) as output_tokens,
             sum(coalesce(c.input_tokens, 0) / 1e6 * ((p_token_prices -> c.model ->> 'input')::numeric)
               + coalesce(c.output_tokens, 0) / 1e6 * ((p_token_prices -> c.model ->> 'output')::numeric)) as priced_cost,
             count(*) filter (where not (p_token_prices ? coalesce(c.model, ''))) as unpriced_calls
        from members mb
        join public.ai_calls c on c.user_id = mb.user_id
       where c.created_at >= mb.assigned_at
         and c.created_at < least(p_as_of, mb.assigned_at + make_interval(days => p_horizon_days))
       group by mb.member_id
    ),
    allowance as (
      select mb.member_id, count(*) as n
        from members mb
        join public.access_allowance_uses u on u.user_id = mb.user_id
       where u.created_at >= mb.assigned_at
         and u.created_at < least(p_as_of, mb.assigned_at + make_interval(days => p_horizon_days))
       group by mb.member_id
    ),
    per_member as (
      select mb.*, rv.first_paid_at, coalesce(rv.renewals, 0) as renewals,
             coalesce(ct.priced_cost, 0) as priced_cost, coalesce(ct.unpriced_calls, 0) as unpriced_calls,
             coalesce(al.n, 0) as allowance_expenses
        from members mb
        left join (select member_id, min(first_paid_at) as first_paid_at, sum(renewals) as renewals
                     from revenue group by member_id) rv on rv.member_id = mb.member_id
        left join cost ct on ct.member_id = mb.member_id
        left join allowance al on al.member_id = mb.member_id
    )
    select pm.experiment_key, pm.arm,
           count(*) filter (where not pm.is_test) as assigned,
           count(*) filter (where pm.is_test) as excluded_test,
           count(*) filter (where not pm.is_test and pm.matured) as assigned_matured,
           count(*) filter (where not pm.is_test and pm.user_id is null) as deleted_accounts,
           count(*) filter (where not pm.is_test and pm.started_at is not null) as started,
           count(*) filter (where not pm.is_test and pm.matured_30d) as assigned_matured_30d,
           count(*) filter (where not pm.is_test and pm.matured_30d and pm.first_paid_at is not null
                              and pm.first_paid_at < pm.assigned_at + interval '30 days') as paid_within_30d,
           count(*) filter (where not pm.is_test and pm.matured and pm.first_paid_at is not null) as paid_within_horizon_matured,
           sum(pm.renewals) filter (where not pm.is_test and pm.matured) as renewals_matured,
           (select jsonb_object_agg(s.currency, jsonb_build_object('gross', s.g, 'reversed', s.rv))
              from (select coalesce(rv.currency, 'unknown') as currency, sum(coalesce(rv.gross, 0)) g, sum(coalesce(rv.reversed, 0)) rv
                      from revenue rv join members x on x.member_id = rv.member_id
                     where x.experiment_key = pm.experiment_key and x.arm = pm.arm and not x.is_test and x.matured
                     group by 1) s) as revenue_matured_by_currency,
           sum(pm.priced_cost) filter (where not pm.is_test and pm.matured) as ai_cost_matured,
           sum(pm.unpriced_calls) filter (where not pm.is_test and pm.matured) as unpriced_ai_calls_matured,
           sum(pm.allowance_expenses) filter (where not pm.is_test and pm.matured) as allowance_expenses,
           (select n from sandbox) as sandbox_events_excluded
      from per_member pm
     group by pm.experiment_key, pm.arm
     order by pm.experiment_key, pm.arm
  loop
    v_out := v_out || jsonb_build_object(
      'experiment_key', r.experiment_key, 'arm', r.arm,
      'assigned', r.assigned, 'assigned_matured', r.assigned_matured,
      'excluded_test', r.excluded_test, 'deleted_accounts', r.deleted_accounts,
      'started', r.started, 'assigned_matured_30d', r.assigned_matured_30d, 'paid_within_30d', r.paid_within_30d,
      'paid_within_horizon_matured', r.paid_within_horizon_matured,
      'renewals_matured', coalesce(r.renewals_matured, 0),
      'revenue_matured_by_currency', coalesce(r.revenue_matured_by_currency, '{}'::jsonb),
      'ai_cost_matured', coalesce(r.ai_cost_matured, 0),
      'unpriced_ai_calls_matured', coalesce(r.unpriced_ai_calls_matured, 0),
      'allowance_expenses', coalesce(r.allowance_expenses, 0),
      'sandbox_events_excluded', r.sandbox_events_excluded,
      -- GBP only, and only with an explicit take-home assumption.
      'net_contribution_per_matured_account_gbp_estimate', case
        when p_takehome is null or r.assigned_matured = 0 then null
        else round((coalesce((r.revenue_matured_by_currency -> 'GBP' ->> 'gross')::numeric, 0) * p_takehome
                    - coalesce((r.revenue_matured_by_currency -> 'GBP' ->> 'reversed')::numeric, 0) * p_takehome
                    - coalesce(r.ai_cost_matured, 0)) / r.assigned_matured, 4) end,
      'horizon_days', p_horizon_days, 'as_of', p_as_of);
  end loop;
  return jsonb_build_object('rows', v_out,
    'notes', jsonb_build_array(
      'Intention to treat: every assigned member counts, including non-buyers, failures and deleted accounts.',
      'Revenue is gross purchased-currency RevenueCat PRODUCTION events; net figures are estimates using p_takehome.',
      'AI cost covers ai_calls tokens priced by p_token_prices only; voice/STT/TTS and fixed costs are not included.',
      'allowance_expenses counts free weekly manual expenses (access_allowance_uses) of matured, non-test members inside the horizon; an expense deleted within 10 minutes of saving (Undo) is not counted; it is zero while the allowance switch is off.',
      'Immature cohorts are excluded from matured figures; a small sample is inconclusive by design.'));
end $$;
revoke all on function public.access_pilot_report(timestamptz, integer, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.access_pilot_report(timestamptz, integer, numeric, jsonb) to service_role;

commit;
