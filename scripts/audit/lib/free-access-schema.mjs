// Minimal Supabase-shaped schema for the free-access regression suites.
// Everything that grants, guards or reads Pro is loaded UNMODIFIED from
// supabase/migrations; only the surrounding platform (roles, auth schema,
// tables owned by other features) is stubbed here. Local/synthetic only.
import { readFile } from 'node:fs/promises';

export const MIGRATIONS = [
  '20260828120000_retention_grant',
  '20260909190000_creator_promos',
  '20260914010000_creator_promo_risk_gate',
  '20260919134520_creator_promo_prelaunch_gift',
  '20260917155206_referral_reward_at_signup',
  '20260928110754_referral_referee_card_trial',
  '20261007120000_creator_gift_days',
  '20261007235900_creator_trial_days',
  '20260417020000_fix_delete_user_account_goal_cleanup',
];
export const HARDENING = '20261008150000_free_access_hardening';

export const readMigration = name =>
  readFile(new URL(`../../../supabase/migrations/${name}.sql`, import.meta.url), 'utf8');

export const PLATFORM_SQL = `
  create role authenticated; create role anon; create role service_role bypassrls;
  grant usage on schema public to authenticated, anon, service_role;
  create schema auth; grant usage on schema auth to authenticated, anon, service_role;
  create function auth.uid() returns uuid language sql stable as
    'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
  create table auth.users(id uuid primary key, email text, created_at timestamptz default now(),
    is_anonymous boolean default false, email_confirmed_at timestamptz default now(),
    phone_confirmed_at timestamptz, last_sign_in_at timestamptz);
  create table auth.sessions(id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users on delete cascade, created_at timestamptz default now(),
    updated_at timestamptz default now(), refreshed_at timestamp);
  create schema net;
  create table net.calls(id serial, url text, body jsonb);
  create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language sql as
    'insert into net.calls(url, body) values (url, body) returning id';
  create table system_config_secrets(name text, value text);
  insert into system_config_secrets values ('supabase_url', 'https://example.invalid'), ('referral_notify_secret', 'x');
  create table profiles(id uuid primary key references auth.users on delete cascade,
    created_at timestamptz default now(), is_pro boolean default false,
    subscription_tier text default 'free', subscription_status text,
    subscription_current_period_end timestamptz, subscription_expires_at timestamptz, pro_plan text,
    referral_code text unique, referred_by uuid, referral_reward_granted_at timestamptz,
    solon_free_call_used boolean default false, solon_free_call_used_at timestamptz,
    complaint_free_used boolean default false, complaint_free_used_at timestamptz,
    points_pro_until timestamptz, family_pro_until timestamptz,
    has_completed_onboarding boolean default true, last_active_at timestamptz,
    language text, full_name text, nickname text, username text);
  create function gen_referral_code() returns text language sql as 'select upper(substr(md5(random()::text), 1, 8))';
  create table recurring_payments(id serial primary key,
    user_id uuid references auth.users on delete cascade, name text, amount numeric, source text);
  create table transactions(id serial primary key, user_id uuid references auth.users on delete cascade,
    type text, category text, is_sample boolean not null default false, amount numeric default 1,
    created_at timestamptz default now());
  create function is_real_expense(p_type text, p_category text, p_is_sample boolean) returns boolean
    language sql immutable set search_path = '' as $$
    select p_type = 'expense'
       and coalesce(p_category, '') not in ('Initial Setup', 'Adjustment', 'Manual Stash', 'Goal')
       and not coalesce(p_is_sample, false) $$;
  create table lifecycle_messages(user_id uuid, channel text, touch_key text);
  create table user_notification_prefs(user_id uuid, notify_lifecycle_email boolean);
  create table email_suppressions(email text);
  -- Production-only points schema, as pulled read-only on 2026-10-08.
  create table user_points(user_id uuid primary key, balance integer not null default 0,
    lifetime_earned integer not null default 0, updated_at timestamptz);
  create table point_events(user_id uuid, event_type text, points integer, dedupe_key text, metadata jsonb,
    unique (user_id, event_type, dedupe_key));
  create table point_redemptions(id uuid primary key, user_id uuid, reward_type text, points_spent integer,
    status text, fulfilled_at timestamptz, created_at timestamptz default now());
  create function points_award(p_user_id uuid, p_event_type text, p_points integer, p_dedupe_key text,
    p_metadata jsonb default '{}'::jsonb) returns boolean language plpgsql security definer
    set search_path to 'public', 'pg_temp' as $$
  begin
    if p_user_id is null or p_points = 0 then return false; end if;
    insert into public.point_events(user_id, event_type, points, dedupe_key, metadata)
    values (p_user_id, p_event_type, p_points, p_dedupe_key, coalesce(p_metadata, '{}'::jsonb))
    on conflict (user_id, event_type, dedupe_key) do nothing;
    if not found then return false; end if;
    insert into public.user_points(user_id, balance, lifetime_earned)
    values (p_user_id, greatest(p_points, 0), greatest(p_points, 0))
    on conflict (user_id) do update set balance = greatest(public.user_points.balance + p_points, 0);
    return true;
  end $$;
  -- The production-only trigger that paid points on a bare referral LINK.
  create function points_on_referral_granted() returns trigger language plpgsql security definer
    set search_path to 'public', 'pg_temp' as $$
  begin
    if new.referred_by is not null and old.referred_by is null then
      perform public.points_award(new.referred_by, 'referral', 200, 'referral:' || new.id::text,
        jsonb_build_object('referred_user', new.id));
    end if;
    return new;
  end $$;
  create trigger trg_points_on_referral_granted after update of referred_by on profiles
    for each row execute function points_on_referral_granted();
  grant select on profiles to authenticated;
  grant update (last_active_at, full_name, is_pro, subscription_current_period_end) on profiles to authenticated;
  grant insert on transactions to authenticated;
  grant usage on sequence transactions_id_seq to authenticated;
`;

// Client-write guards exactly as attached in production (names matter: BEFORE
// triggers fire in name order, guards before protectors).
export const GUARDS_SQL = `
  create trigger trg_guard_profile_entitlement before update on public.profiles
    for each row execute function public.guard_profile_entitlement_columns();
  create trigger trg_a_guard_profile_insert before insert on public.profiles
    for each row execute function public.guard_profile_insert_columns();
`;

export async function bootstrap(exec, { hardening = true } = {}) {
  await exec(PLATFORM_SQL);
  for (const name of MIGRATIONS) await exec(await readMigration(name));
  await exec(GUARDS_SQL);
  if (hardening) await exec(await readMigration(HARDENING));
  // Supabase gives service_role full table access (RLS bypass is separate).
  await exec('grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role;');
}
