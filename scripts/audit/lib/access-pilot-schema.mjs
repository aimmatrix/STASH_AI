// Minimal Supabase-shaped schema for the seven-day access pilot suites
// (docs/implementation/stash-experience/VERIFICATION.md).
//
// The pilot migrations (the three of 23 Oct, the 25 Oct expired-allowance one and the 28 Oct existing-accounts one)
// are loaded UNMODIFIED from supabase/migrations. The
// profile guard/protect triggers they compose with are the LIVE production
// bodies, pulled read-only on 2026-10-23 (guard_profile_entitlement_columns,
// guard_profile_insert_columns, protect_referral_pro_window,
// protect_retention_pro_window) plus the creator window pair from
// 20261008150000_free_access_hardening. Everything else (roles, auth schema,
// the tables the enforcement triggers attach to) is stubbed with only the
// columns the suites touch. Local, synthetic data only; no network.
import { readFile } from 'node:fs/promises';

export const PILOT_MIGRATIONS = [
  '20261023120000_seven_day_access_pilot',
  '20261023120100_seven_day_access_enforcement',
  '20261023120200_seven_day_access_reporting',
  '20261025120000_access_expired_allowance',
  '20261028120000_access_existing_accounts',
];
export const ROLLBACK = 'docs/implementation/stash-experience/rollback-seven-day-access.sql';

const root = rel => new URL(`../../../${rel}`, import.meta.url);
export const readRepoFile = rel => readFile(root(rel), 'utf8');
export const readMigration = name => readRepoFile(`supabase/migrations/${name}.sql`);

export const PLATFORM_SQL = `
  -- Roles are cluster-wide: create once per disposable server.
  do $r$ begin
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if;
  end $r$;
  grant usage on schema public to authenticated, anon, service_role;
  alter default privileges revoke execute on functions from public;
  alter default privileges in schema public grant execute on functions to authenticated, service_role;
  create schema auth; grant usage on schema auth to authenticated, anon, service_role;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select coalesce(auth.jwt() ->> 'role', '') $$;
  grant execute on function auth.jwt(), auth.uid(), auth.role() to authenticated, anon, service_role;
  create table auth.users(id uuid primary key, email text, created_at timestamptz default now(),
    is_anonymous boolean default false, email_confirmed_at timestamptz default now(),
    phone_confirmed_at timestamptz);

  create table public.profiles(id uuid primary key references auth.users on delete cascade,
    created_at timestamptz default now(), updated_at timestamptz default now(),
    full_name text, is_pro boolean default false,
    subscription_tier text default 'free', subscription_status text,
    subscription_current_period_end timestamptz, subscription_expires_at timestamptz, pro_plan text,
    solon_free_call_used boolean default false, solon_free_call_used_at timestamptz,
    referral_code text, referred_by uuid, referral_reward_granted_at timestamptz, referrer_rewarded_at timestamptz,
    referral_pro_until timestamptz, complaint_free_used boolean default false, complaint_free_used_at timestamptz,
    points_pro_until timestamptz, family_pro_until timestamptz,
    retention_pro_until timestamptz, retention_granted_at timestamptz, retention_reason text,
    creator_pro_from timestamptz, creator_pro_until timestamptz,
    is_internal boolean default false, manual_wallet_balance numeric default 0, wallet_balance numeric default 0);
  create function public.gen_referral_code() returns text language sql as 'select upper(substr(md5(random()::text), 1, 8))';
  create function public.canonical_email(p_email text) returns text language sql immutable set search_path = '' as $$
    select case
      when p_email is null or position('@' in p_email) = 0 then lower(trim(p_email))
      when split_part(lower(trim(p_email)), '@', 2) in ('gmail.com', 'googlemail.com')
        and replace(split_part(split_part(lower(trim(p_email)), '@', 1), '+', 1), '.', '') <> ''
        then replace(split_part(split_part(lower(trim(p_email)), '@', 1), '+', 1), '.', '') || '@gmail.com'
      else lower(trim(p_email)) end; $$;

  -- LIVE bodies (production, read-only pull 2026-10-23).
  create function public.guard_profile_entitlement_columns() returns trigger language plpgsql
    set search_path to 'public', 'pg_temp' as $$
  begin
    if current_user in ('authenticated', 'anon') then
      new.is_pro := old.is_pro; new.subscription_status := old.subscription_status;
      new.subscription_current_period_end := old.subscription_current_period_end;
      new.subscription_tier := old.subscription_tier; new.subscription_expires_at := old.subscription_expires_at;
      new.solon_free_call_used := old.solon_free_call_used; new.solon_free_call_used_at := old.solon_free_call_used_at;
      new.referral_pro_until := old.referral_pro_until; new.referred_by := old.referred_by;
      new.referral_reward_granted_at := old.referral_reward_granted_at; new.referrer_rewarded_at := old.referrer_rewarded_at;
      new.referral_code := old.referral_code; new.complaint_free_used := old.complaint_free_used;
      new.complaint_free_used_at := old.complaint_free_used_at; new.points_pro_until := old.points_pro_until;
      new.family_pro_until := old.family_pro_until; new.retention_pro_until := old.retention_pro_until;
      new.retention_granted_at := old.retention_granted_at; new.retention_reason := old.retention_reason;
      new.pro_plan := old.pro_plan; new.is_internal := old.is_internal;
    end if;
    return new;
  end $$;
  create function public.guard_profile_insert_columns() returns trigger language plpgsql
    set search_path to 'public', 'pg_temp' as $$
  begin
    if current_user in ('authenticated', 'anon') then
      new.is_pro := false; new.subscription_status := 'inactive'; new.subscription_current_period_end := null;
      new.subscription_tier := 'free'; new.subscription_expires_at := null;
      new.solon_free_call_used := false; new.solon_free_call_used_at := null;
      new.referral_pro_until := null; new.referred_by := null; new.referral_reward_granted_at := null;
      new.referrer_rewarded_at := null; new.referral_code := public.gen_referral_code();
      new.complaint_free_used := false; new.complaint_free_used_at := null; new.points_pro_until := null;
      new.family_pro_until := null; new.retention_pro_until := null; new.retention_granted_at := null;
      new.retention_reason := null; new.pro_plan := null; new.is_internal := false;
    end if;
    return new;
  end $$;
  create function public.protect_referral_pro_window() returns trigger language plpgsql set search_path to '' as $$
  begin
    if new.pro_plan = 'lifetime' then return new; end if;
    if new.referral_pro_until is not null and new.referral_pro_until > now() then
      new.is_pro := true;
      new.subscription_current_period_end := greatest(coalesce(new.subscription_current_period_end, new.referral_pro_until), new.referral_pro_until);
      if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then new.subscription_status := 'active'; end if;
    end if;
    return new;
  end $$;
  create function public.protect_retention_pro_window() returns trigger language plpgsql set search_path to '' as $$
  begin
    if new.pro_plan = 'lifetime' then return new; end if;
    if new.retention_pro_until is not null and new.retention_pro_until > now() then
      new.is_pro := true;
      new.subscription_current_period_end := greatest(coalesce(new.subscription_current_period_end, new.retention_pro_until), new.retention_pro_until);
      if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then new.subscription_status := 'active'; end if;
    end if;
    return new;
  end $$;
  -- As in 20261008150000_free_access_hardening.
  create function public.guard_creator_pro_window() returns trigger language plpgsql set search_path = '' as $$
  begin
    if current_user in ('anon', 'authenticated') then
      if tg_op = 'INSERT' then new.creator_pro_until := null; new.creator_pro_from := null;
      else new.creator_pro_until := old.creator_pro_until; new.creator_pro_from := old.creator_pro_from; end if;
    end if;
    return new;
  end $$;
  create function public.protect_creator_pro_window() returns trigger language plpgsql set search_path = '' as $$
  begin
    if new.creator_pro_until > now() and coalesce(new.creator_pro_from, '-infinity'::timestamptz) <= now()
       and coalesce(new.pro_plan, '') <> 'lifetime' then
      new.is_pro := true; new.subscription_tier := 'pro';
      new.subscription_current_period_end := greatest(new.subscription_current_period_end, new.creator_pro_until);
      if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then new.subscription_status := 'active'; end if;
    end if;
    return new;
  end $$;
  create trigger trg_a_guard_profile_insert before insert on public.profiles for each row execute function public.guard_profile_insert_columns();
  create trigger trg_guard_creator_pro_window before insert or update on public.profiles for each row execute function public.guard_creator_pro_window();
  create trigger trg_guard_profile_entitlement before update on public.profiles for each row execute function public.guard_profile_entitlement_columns();
  create trigger trg_protect_creator_pro_window before insert or update on public.profiles for each row execute function public.protect_creator_pro_window();
  create trigger trg_protect_referral_pro_window before insert or update on public.profiles for each row execute function public.protect_referral_pro_window();
  create trigger trg_protect_retention_pro_window before insert or update on public.profiles for each row execute function public.protect_retention_pro_window();
  alter table public.profiles enable row level security;
  create policy profiles_self on public.profiles for all to authenticated using (id = auth.uid()) with check (id = auth.uid());
  grant select, insert, update on public.profiles to authenticated;

  create table public.store_subscription_evidence(user_id uuid primary key references auth.users on delete cascade,
    store text, product_id text, period_type text, paid boolean, active_until timestamptz,
    subscription_key_hash text, store_started_at timestamptz, observed_at timestamptz default now());
  create table public.revenuecat_webhook_events(event_id text primary key, event_type text not null,
    user_id uuid references auth.users(id) on delete set null, app_user_id_kind text not null default 'uuid',
    product_id text, store text, environment text, period_type text, price_in_purchased_currency numeric,
    currency text, event_at timestamptz, received_at timestamptz not null default now(),
    started_at timestamptz not null default now(), attempts integer not null default 1, processed_at timestamptz);
  create table public.ai_calls(id bigserial primary key, user_id uuid references auth.users on delete set null,
    action text, model text, provider text, ok boolean default true, input_tokens integer, output_tokens integer,
    created_at timestamptz default now());
`;

/** Core tables the enforcement migration attaches to, with RLS like production (owner rows only). */
export const CORE_TABLES_SQL = `
  create table public.transactions(id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users on delete cascade, amount numeric not null,
    type text default 'expense' check (type in ('income', 'expense', 'transfer')),
    category text, merchant text, description text, currency_code text, external_id text,
    -- As production: type nullable default 'expense' (transactions_type_check); source NOT NULL DEFAULT 'manual'
    -- (transactions_source_check, 20260912010000).
    source text not null default 'manual' check (source in ('manual', 'statement_import', 'statement_scan')),
    is_sample boolean default false, created_at timestamptz default now());
  create unique index idx_transactions_user_external_id on public.transactions(user_id, external_id) where external_id is not null;
  create table public.goals(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
    name text, target_amount numeric, current_amount numeric default 0, created_at timestamptz default now());
  create table public.pots(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
    name text, amount_locked numeric default 0);
  create table public.obligations(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
    name text, amount numeric, due_date date, is_paid boolean default false);
  create table public.weekly_plans(user_id uuid primary key references auth.users on delete cascade, plan jsonb, updated_at timestamptz default now());
  create table public.category_budgets(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
    category text, amount numeric, unique (user_id, category));
  create table public.split_bills(id uuid primary key default gen_random_uuid(), creator_id uuid references auth.users on delete cascade,
    title text, total_amount numeric, status text default 'open');
  create table public.split_bill_participants(id uuid primary key default gen_random_uuid(), split_bill_id uuid references public.split_bills on delete cascade,
    user_id uuid references auth.users on delete set null, amount_owed numeric, amount_paid numeric default 0, status text default 'pending');
  create table public.free_action_usage(user_id uuid not null references auth.users on delete cascade, action text not null,
    used integer not null default 0, reset_at timestamptz, primary key (user_id, action));
  alter table public.profiles add column atlas_messages_this_month integer default 0;
  alter table public.profiles add column onboarding_scan_count integer default 0;
  -- Free-tier consumer shaped like the live consume_free_action (service role, writes free_action_usage).
  create function public.consume_free_action(p_user_id uuid, p_action text, p_limit integer) returns boolean
    language plpgsql security definer set search_path = '' as $$
  declare v integer;
  begin
    insert into public.free_action_usage(user_id, action, used) values (p_user_id, p_action, 1)
    on conflict (user_id, action) do update set used = public.free_action_usage.used + 1
    returning used into v;
    return v <= p_limit;
  end $$;
  revoke all on function public.consume_free_action(uuid, text, integer) from public, anon, authenticated;
  grant execute on function public.consume_free_action(uuid, text, integer) to service_role;
  -- Settlement shaped like apply_split_payment (service role only).
  create function public.apply_split_payment(p_participant uuid, p_amount numeric) returns numeric
    language plpgsql security definer set search_path = '' as $$
  declare v_owed numeric; v_paid numeric; v_apply numeric;
  begin
    select amount_owed, amount_paid into v_owed, v_paid from public.split_bill_participants where id = p_participant for update;
    v_apply := least(p_amount, v_owed - v_paid);
    if v_apply <= 0 then return 0; end if;
    update public.split_bill_participants set amount_paid = amount_paid + v_apply,
      status = case when amount_paid + v_apply >= amount_owed then 'paid' else status end where id = p_participant;
    return v_apply;
  end $$;
  revoke all on function public.apply_split_payment(uuid, numeric) from public, anon, authenticated;
  grant execute on function public.apply_split_payment(uuid, numeric) to service_role;
  -- Shaped like the live log_manual_transaction (the idempotent logger the app calls for manual rows): SECURITY
  -- DEFINER, but the caller's JWT is still the member's, so the transactions guard sees the caller's own insert.
  create function public.log_manual_transaction(p_user_id uuid, p_amount numeric, p_merchant text, p_category text,
    p_type text, p_created_at timestamptz, p_external_id text, out transaction_id uuid, out inserted boolean)
    returns record language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
  begin
    if auth.uid() is distinct from p_user_id then raise exception 'Not authorized'; end if;
    insert into transactions (user_id, amount, merchant, category, type, created_at, external_id)
    values (p_user_id, p_amount, p_merchant, p_category, p_type, coalesce(p_created_at, now()), p_external_id)
    on conflict (user_id, external_id) where external_id is not null do nothing
    returning id into transaction_id;
    inserted := transaction_id is not null;
  end $$;
  revoke all on function public.log_manual_transaction(uuid, numeric, text, text, text, timestamptz, text) from public, anon;
  grant execute on function public.log_manual_transaction(uuid, numeric, text, text, text, timestamptz, text) to authenticated, service_role;
`;

export const CORE_TABLE_NAMES = ['transactions', 'goals', 'pots', 'obligations', 'weekly_plans', 'category_budgets'];

export async function bootstrap(exec, { migrations = PILOT_MIGRATIONS, extraSql = '' } = {}) {
  await exec(PLATFORM_SQL);
  await exec(CORE_TABLES_SQL);
  if (extraSql) await exec(extraSql);
  for (const t of CORE_TABLE_NAMES) {
    await exec(`alter table public.${t} enable row level security;
      create policy ${t}_owner on public.${t} for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
      grant select, insert, update, delete on public.${t} to authenticated;`);
  }
  await exec(`alter table public.split_bills enable row level security;
    create policy split_bills_creator on public.split_bills for all to authenticated using (creator_id = auth.uid()) with check (creator_id = auth.uid());
    grant select, insert, update, delete on public.split_bills to authenticated;
    alter table public.split_bill_participants enable row level security;
    create policy sbp_creator on public.split_bill_participants for all to authenticated
      using (exists (select 1 from public.split_bills b where b.id = split_bill_id and b.creator_id = auth.uid()))
      with check (exists (select 1 from public.split_bills b where b.id = split_bill_id and b.creator_id = auth.uid()));
    grant select, insert, update, delete on public.split_bill_participants to authenticated;`);
  for (const name of migrations) await exec(await readMigration(name));
  await exec('grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role;');
}
