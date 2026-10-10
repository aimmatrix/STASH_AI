// Minimal Supabase-shaped schema for the access-matrix suite (docs/security/access-matrix-2026-10.md).
//
// Everything the five access-matrix migrations touch exists here in its PRE-change shape, taken from the
// production pull of 2026-10-10: roles, an auth schema with auth.uid()/auth.jwt() reading the request
// claims, the tables the guarded functions read, the exact policies and ACLs the migrations alter, and the
// pre-change function bodies. The pre-change bodies are NOT duplicated in this file: they are the ones
// recorded in docs/security/rollback-access-matrix-2026-10.sql (parts 1 and 3), so the rollback file is
// exercised as well. Only the surrounding platform is stubbed. Local, synthetic data only; no network.
import { readFile } from 'node:fs/promises';

const root = rel => new URL(`../../../${rel}`, import.meta.url);
export const readRepoFile = rel => readFile(root(rel), 'utf8');

export const MIGRATIONS = [
  '20261011100000_access_matrix_anonymous_guards',
  '20261011100100_access_matrix_reject_anonymous_party',
  '20261011100200_access_matrix_preview_functions',
  '20261011100300_access_matrix_anon_helpers_and_waitlist',
  '20261011100400_access_matrix_bank_connections_columns',
  '20261011100500_access_matrix_followup_guards',
];
export const ROLLBACK = 'docs/security/rollback-access-matrix-2026-10.sql';
export const readMigration = name => readRepoFile(`supabase/migrations/${name}.sql`);

/** One part of the rollback file, by number (1..5), without anything from the other parts. */
export async function rollbackPart(n) {
  const text = await readRepoFile(ROLLBACK);
  const marks = [...text.matchAll(/^-- ===== part (\d+):/gm)];
  const i = marks.findIndex(m => Number(m[1]) === n);
  if (i < 0) throw new Error(`rollback part ${n} not found`);
  return text.slice(marks[i].index, i + 1 < marks.length ? marks[i + 1].index : undefined);
}

export const PLATFORM_SQL = `
  create role authenticated; create role anon; create role service_role bypassrls;
  grant usage on schema public to authenticated, anon, service_role;
  -- Every function in the live catalog has no PUBLIC grant (the 2026-09-06 lockdown revoked it one by one; a
  -- schema-level ALTER DEFAULT PRIVILEGES ... REVOKE cannot remove the built-in global default, so here the
  -- global default is revoked to mimic that end state). authenticated + service_role keep EXECUTE.
  alter default privileges revoke execute on functions from public;
  alter default privileges in schema public grant execute on functions to authenticated, service_role;
  create schema auth; grant usage on schema auth to authenticated, anon, service_role;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim', true), ''),
                    nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select coalesce(auth.jwt() ->> 'role', '') $$;
  grant execute on function auth.jwt(), auth.uid(), auth.role() to authenticated, anon, service_role;
  create table auth.users(id uuid primary key, email text, created_at timestamptz default now(),
    is_anonymous boolean default false, email_confirmed_at timestamptz default now());
  create domain citext as text;

  -- Public tables, reduced to the columns the guarded code reads.
  create table profiles(id uuid primary key references auth.users on delete cascade,
    referral_code text unique, nickname text, full_name text, username text, avatar_url text,
    is_pro boolean default false, is_verified boolean default false, manual_wallet_balance numeric not null default 0,
    wallet_balance numeric not null default 0, subscription_status text, subscription_current_period_end timestamptz,
    onboarding_scan_count integer not null default 0);
  create table user_points(user_id uuid primary key, balance integer not null default 0,
    lifetime_earned integer not null default 0, current_streak integer not null default 0,
    last_checkin_date date, updated_at timestamptz default now());
  create table point_events(user_id uuid, event_type text, points integer, dedupe_key text, metadata jsonb,
    unique (user_id, event_type, dedupe_key));
  create table recurring_payments(id serial primary key, user_id uuid, source text);
  create table free_action_usage(user_id uuid, action text, used integer not null default 0,
    reset_at timestamptz, unique (user_id, action));
  create table challenges(id uuid primary key default gen_random_uuid(), creator_id uuid, template text, name text,
    cap_amount numeric, category text, currency text, start_date date, end_date date,
    invite_code text unique, status text not null default 'active', created_at timestamptz default now());
  create table challenge_members(challenge_id uuid, user_id uuid, runway_id uuid,
    status text not null default 'active', joined_at timestamptz default now(), unique (challenge_id, user_id));
  create table family_links(id uuid primary key default gen_random_uuid(), parent_id uuid, member_id uuid,
    status text not null default 'pending', monitoring_requested_at timestamptz, monitoring_consented_at timestamptz,
    monitoring_declined_at timestamptz, unique (parent_id, member_id));
  create table family_invites(id uuid primary key default gen_random_uuid(), inviter_id uuid, inviter_role text,
    invite_code text unique, status text not null default 'pending', accepted_by uuid,
    expires_at timestamptz not null default now() + interval '1 day');
  create table family_chores(id uuid primary key default gen_random_uuid(), link_id uuid references family_links);
  create table friend_requests(id uuid primary key default gen_random_uuid(), sender_id uuid, recipient_id uuid,
    status text not null default 'pending', updated_at timestamptz default now());
  create table goals(id uuid primary key default gen_random_uuid(), user_id uuid, name text, emoji text,
    target_amount numeric, current_amount numeric default 0, currency_code text, target_date date,
    invite_code text, is_shared boolean default false, created_at timestamptz default now());
  create table goal_contributors(goal_id uuid, user_id uuid, joined_at timestamptz default now(),
    unique (goal_id, user_id));
  create table goal_invites(id uuid primary key default gen_random_uuid(), goal_id uuid, sender_id uuid,
    recipient_id uuid, status text not null default 'pending', seen_at timestamptz,
    updated_at timestamptz default now(), unique (goal_id, recipient_id));
  create table split_bills(id uuid primary key default gen_random_uuid(), creator_id uuid, title text,
    total_amount numeric, currency text default 'GBP', status text not null default 'open', direction text,
    payee_contact_name text, invite_code text unique, payee_bank_account_id uuid,
    created_at timestamptz default now(), completed_at timestamptz, claim_mode text default 'creator');
  create table split_bill_participants(id uuid primary key default gen_random_uuid(), split_bill_id uuid,
    user_id uuid, contact_name text, amount_owed numeric, amount_paid numeric default 0,
    status text not null default 'pending', payment_method text, payment_reference text, paid_at timestamptz,
    is_self boolean not null default false, created_at timestamptz default now());
  create table split_line_items(id uuid primary key default gen_random_uuid(), split_bill_id uuid, name text,
    quantity numeric, unit_price numeric, line_total numeric, kind text);
  create table split_item_claims(id uuid primary key default gen_random_uuid(), line_item_id uuid, claimed_qty numeric);
  create table pots(id uuid primary key default gen_random_uuid(), user_id uuid, amount_locked numeric not null default 0);
  create table badges(id uuid primary key default gen_random_uuid(), slug text);
  create table user_badges(user_id uuid, badge_id uuid, earned_at timestamptz default now(),
    unique (user_id, badge_id));
  create table waitlist(id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id),
    email text, feature text, position integer, joined_at timestamptz default now(), unique (user_id, feature));
  create table bank_connections(id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users, provider text not null, provider_connection_id text,
    institution_id text, institution_name text, institution_logo_url text, status text not null default 'active',
    last_error text, last_error_at timestamptz, access_token_ciphertext text, refresh_token_ciphertext text,
    token_expires_at timestamptz, consent_expires_at timestamptz, last_synced_at timestamptz,
    last_sync_cursor text, sync_in_progress boolean not null default false,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now());

  -- Unchanged platform helpers the guarded functions call.
  create function gen_challenge_code() returns text language sql as 'select upper(substr(md5(random()::text), 1, 6))';
  create function generate_family_invite_code() returns text language sql as 'select upper(substr(md5(random()::text), 1, 8))';
  create function username_matches_format(p text) returns boolean language sql as 'select p ~ ''^[a-z0-9_]{3,20}$''';
  create function free_try_cap(p_action text) returns integer language sql immutable set search_path = '' as
    $$ select case p_action when 'nearby_free_lifetime' then 1 when 'audit_free_lifetime' then 1 else 0 end $$;
  create function are_users_friends(p_user_a uuid, p_user_b uuid) returns boolean language sql stable
    security definer set search_path to 'public' as $$
    select exists (select 1 from friend_requests where status = 'accepted'
      and ((sender_id = p_user_a and recipient_id = p_user_b) or (sender_id = p_user_b and recipient_id = p_user_a))) $$;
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

  -- Unchanged live bodies for the INTENTIONAL anonymous scan path (pull 2026-10-10, value-functions/).
  create function free_scan_cap() returns integer language sql immutable set search_path = '' as 'select 1';
  create function consume_free_scan(p_user_id uuid) returns table(allowed boolean, used_count integer, cap_count integer)
    language plpgsql security definer set search_path to 'public' as $$
  declare v_cap integer := public.free_scan_cap(); v_used integer;
  begin
    if p_user_id is null then return query select false, 0, v_cap; return; end if;
    perform 1 from public.profiles pr where pr.id = p_user_id;
    if not found then return query select false, 0, v_cap; return; end if;
    insert into public.free_action_usage (user_id, action, used, reset_at)
    values (p_user_id, 'scan_free_lifetime', 0, null) on conflict (user_id, action) do nothing;
    select coalesce(fau.used, 0) into v_used from public.free_action_usage fau
     where fau.user_id = p_user_id and fau.action = 'scan_free_lifetime' for update;
    if not found then return query select false, 0, v_cap; return; end if;
    if v_used >= v_cap then return query select false, v_used, v_cap; return; end if;
    update public.free_action_usage fau set used = v_used + 1
     where fau.user_id = p_user_id and fau.action = 'scan_free_lifetime';
    return query select true, v_used + 1, v_cap;
  end $$;
  create function get_free_scan_allowance() returns table(used_count integer, cap_count integer, remaining integer)
    language sql stable security definer set search_path to '' as $$
    select coalesce(fau.used, 0)::integer, public.free_scan_cap(),
           case when pr.id is null then 0 else greatest(public.free_scan_cap() - coalesce(fau.used, 0), 0) end::integer
      from (select auth.uid() as uid) me
      left join public.profiles pr on pr.id = me.uid
      left join public.free_action_usage fau on fau.user_id = me.uid and fau.action = 'scan_free_lifetime'
     where me.uid is not null $$;
  create function get_free_tries() returns table(nearby_remaining integer, statement_scan_remaining integer, audit_remaining integer)
    language sql stable security definer set search_path to '' as $$
    select case when pr.id is null then 0 else greatest(public.free_try_cap('nearby_free_lifetime') - coalesce(fau.used, 0), 0) end::integer,
           case when pr.id is null then 0 else greatest(1 - coalesce(pr.onboarding_scan_count, 0), 0) end::integer,
           case when pr.id is null then 0 else greatest(public.free_try_cap('audit_free_lifetime') - coalesce(fau_audit.used, 0), 0) end::integer
      from (select auth.uid() as uid) me
      left join public.profiles pr on pr.id = me.uid
      left join public.free_action_usage fau on fau.user_id = me.uid and fau.action = 'nearby_free_lifetime'
      left join public.free_action_usage fau_audit on fau_audit.user_id = me.uid and fau_audit.action = 'audit_free_lifetime'
     where me.uid is not null $$;

  -- Pre-change RLS helper predicates (live bodies are equivalent) and the other anon-executable functions.
  create function _split_bill_has_participant(bill_id uuid) returns boolean language sql stable security definer
    set search_path to 'public' as 'select exists (select 1 from public.split_bill_participants where split_bill_id = bill_id and user_id = auth.uid())';
  create function _split_bill_is_creator(bill_id uuid) returns boolean language sql stable security definer
    set search_path to 'public' as 'select exists (select 1 from public.split_bills where id = bill_id and creator_id = auth.uid())';
  create function is_goal_member(p_goal_id uuid) returns boolean language sql stable security definer
    set search_path to 'public' as 'select exists (select 1 from public.goals g where g.id = p_goal_id and g.user_id = auth.uid())
      or exists (select 1 from public.goal_contributors c where c.goal_id = p_goal_id and c.user_id = auth.uid())';
  create function is_family_chore_participant(p_chore_id uuid) returns boolean language sql stable security definer
    set search_path to 'public' as 'select exists (select 1 from public.family_chores c join public.family_links l on l.id = c.link_id
      where c.id = p_chore_id and auth.uid() in (l.parent_id, l.member_id))';
  create function can_select_pis_payment(payment_participant_id uuid) returns boolean language sql stable security definer
    set search_path to 'public' as 'select false';
  create function is_summer_squad_member(p_squad_id uuid) returns boolean language sql stable security definer
    set search_path to 'public' as 'select false';
  create function has_summer_squad_row(p_squad_id uuid) returns boolean language sql stable security definer
    set search_path to 'public' as 'select false';
  create function lifecycle_messages_classify() returns trigger language plpgsql as 'begin return new; end';
  create function student_email_key(p_email text) returns text language sql immutable as
    $$ select lower(regexp_replace(split_part(p_email, '@', 1), '\\+.*$', '')) || '@' || lower(split_part(p_email, '@', 2)) $$;
  create function student_min_graduation_year() returns integer language sql stable as
    $$ select extract(year from now() at time zone 'UTC')::integer $$;
  create function waitlist_feature_count(p_feature text) returns integer language sql stable security definer
    set search_path to 'public' as 'select count(*)::integer from waitlist where feature = p_feature';
  create function set_waitlist_position() returns trigger language plpgsql security definer set search_path to 'public' as
    $$ begin new.position := (select coalesce(max(position), 0) + 1 from waitlist where feature = new.feature); return new; end $$;
  create trigger waitlist_position_trigger before insert on waitlist for each row execute function set_waitlist_position();

  -- Pre-change policies and ACLs (policies.tsv, bank_connections.md, misc.md).
  alter table profiles enable row level security;
  alter table user_badges enable row level security;
  alter table badges enable row level security;
  alter table waitlist enable row level security;
  alter table bank_connections enable row level security;
  alter table split_line_items enable row level security;
  alter table split_item_claims enable row level security;
  alter table split_bills enable row level security;
  alter table split_bill_participants enable row level security;
  create policy profiles_read on profiles for select to authenticated using (true);
  create policy "Anyone can view badges" on badges for select to public using (true);
  create policy "Users can view their own badges" on user_badges for select to public using ((select auth.uid()) = user_id);
  create policy "Users can earn their own badges" on user_badges for insert to public with check ((select auth.uid()) = user_id);
  create policy "Allow public insert" on waitlist for insert to anon with check (true);
  create policy "Block public reads" on waitlist for select to anon using (false);
  create policy waitlist_insert_own on waitlist for insert to authenticated with check ((select auth.uid()) = user_id);
  create policy waitlist_select_own on waitlist for select to authenticated using ((select auth.uid()) = user_id);
  create policy bank_connections_owner_select on bank_connections for select to authenticated using ((select auth.uid()) = user_id);
  create policy split_bills_participant_select on split_bills for select to authenticated using (_split_bill_has_participant(id));
  create policy split_bills_creator_select on split_bills for select to authenticated using ((select auth.uid()) = creator_id);
  create policy split_line_items_creator_delete on split_line_items for delete to public using (_split_bill_is_creator(split_bill_id));
  create policy split_line_items_creator_insert on split_line_items for insert to public with check (_split_bill_is_creator(split_bill_id));
  create policy split_line_items_creator_update on split_line_items for update to public using (_split_bill_is_creator(split_bill_id)) with check (_split_bill_is_creator(split_bill_id));
  create policy split_line_items_member_select on split_line_items for select to public using (_split_bill_is_creator(split_bill_id) or _split_bill_has_participant(split_bill_id));
  create policy split_item_claims_creator_delete on split_item_claims for delete to public using (exists (select 1 from split_line_items li where li.id = split_item_claims.line_item_id and _split_bill_is_creator(li.split_bill_id)));
  create policy split_item_claims_creator_insert on split_item_claims for insert to public with check (exists (select 1 from split_line_items li where li.id = split_item_claims.line_item_id and _split_bill_is_creator(li.split_bill_id)));
  create policy split_item_claims_creator_update on split_item_claims for update to public using (exists (select 1 from split_line_items li where li.id = split_item_claims.line_item_id and _split_bill_is_creator(li.split_bill_id))) with check (exists (select 1 from split_line_items li where li.id = split_item_claims.line_item_id and _split_bill_is_creator(li.split_bill_id)));
  create policy split_item_claims_member_select on split_item_claims for select to public using (exists (select 1 from split_line_items li where li.id = split_item_claims.line_item_id and (_split_bill_is_creator(li.split_bill_id) or _split_bill_has_participant(li.split_bill_id))));
  create publication supabase_realtime for table public.bank_connections;

  -- Table grants as live: tables readable by anon and authenticated (RLS decides), no anon writes.
  grant select on all tables in schema public to anon, authenticated;
  grant insert on user_badges, waitlist, split_bills, split_bill_participants, family_links to authenticated;
  grant insert on waitlist to anon;
  grant all on all tables in schema public to service_role;
  revoke all on bank_connections from authenticated, anon;
  grant select on bank_connections to anon, authenticated;
  -- Live function ACLs after the 2026-09-06 lockdown: anon keeps only the previews and the RLS helpers.
`;

/** Functions anon could execute before the migrations, with their argument signatures. */
export const ANON_FUNCTIONS = [
  '_split_bill_has_participant(uuid)', '_split_bill_is_creator(uuid)', 'can_select_pis_payment(uuid)',
  'is_goal_member(uuid)', 'is_family_chore_participant(uuid)', 'is_summer_squad_member(uuid)',
  'has_summer_squad_row(uuid)', 'is_challenge_member(uuid, uuid)', 'lifecycle_messages_classify()',
  'student_email_key(text)', 'student_min_graduation_year()', 'waitlist_feature_count(text)',
  'get_split_bill_preview(text)', 'get_split_bill_open_slots(text)', 'get_split_bill_items(text)',
  'get_goal_preview_by_code(text)', 'get_user_id_by_referral_code(text)',
];

/**
 * Builds the pre-change database. The pre-change function bodies come from the rollback file.
 * Rollback part 1 restores 12 functions and the badge policy; part 3 restores the 7 preview functions and
 * the anon grants on 5 of them; part 6 the 15 follow-up functions. rate_limit_hit is the repo's real definition (20260624000000).
 */
export async function bootstrapPre(exec) {
  await exec(PLATFORM_SQL);
  await exec(await readMigration('20260624000000_invite_preview_rate_limit'));
  await exec(await rollbackPart(1));
  await exec(await rollbackPart(3));
  await exec(await rollbackPart(6));
  // The rollback parts above re-run the live ACLs of the lockdown era: make that explicit for the helpers
  // part 3 does not mention, then give service_role everything.
  await exec(`
    -- Server-only functions: never granted to clients (consume_free_try comes from rollback part 1).
    revoke execute on function public.consume_free_scan(uuid), public.points_award(uuid, text, integer, text, jsonb),
      public.consume_free_try(uuid, text) from authenticated;
    grant execute on function public._split_bill_has_participant(uuid), public._split_bill_is_creator(uuid),
      public.can_select_pis_payment(uuid), public.is_goal_member(uuid), public.is_family_chore_participant(uuid),
      public.is_summer_squad_member(uuid), public.has_summer_squad_row(uuid), public.is_challenge_member(uuid, uuid),
      public.lifecycle_messages_classify(), public.student_email_key(text), public.student_min_graduation_year(),
      public.waitlist_feature_count(text) to anon;
    grant all on all tables in schema public to service_role;`);
}

export async function applyMigrations(exec) {
  for (const name of MIGRATIONS) await exec(await readMigration(name));
}
