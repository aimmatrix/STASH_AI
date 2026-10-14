-- STAGED 2026-10-14 (codex/three-free-scans, S1). NOT APPLIED.
-- Apply by NAME through MCP apply_migration (name: three_free_transaction_scans),
-- never `supabase db push` (221 local migrations have no remote row here).
--
-- DEPLOY ORDER: apply this migration FIRST, then deploy gemini-proxy. The
-- currently deployed proxy keeps working against this SQL because the legacy
-- consume_free_scan(uuid) / refund_free_scan(uuid) / get_free_scan_allowance()
-- still exist with the same signatures and grants; they just read the new cap.
-- The new proxy calls consume_free_scan_request / settle_free_scan_request /
-- refund_free_scan_request and fails CLOSED (503) while they are missing, so it
-- must never be deployed before this file.
--
-- Why: owner decision 2026-10-14, a signed-in free user gets THREE lifetime
-- transaction-screenshot scans (gemini-proxy action 'scan_transactions', the
-- pool in free_action_usage action 'scan_free_lifetime'), up from one. The
-- anonymous onboarding session keeps ONE (it is a throwaway id that is free to
-- mint). The statement-analysis pool (profiles.onboarding_scan_count) and the
-- Pro-only receipt scan are NOT touched. Lifetime semantics are unchanged: no
-- reset. Pro users never reach any of this (the proxy decides Pro first).
--
-- What this file adds:
--   1. free_scan_cap() -> 3, free_scan_guest_cap() -> 1, free_scan_cap_for(uuid)
--      (per-user cap: 0 unknown user, guest cap for an anonymous auth user).
--      get_free_scan_allowance() and consume_free_scan() read the per-user cap.
--   2. free_scan_requests: one row per (user_id, request_id). The client mints a
--      uuid per logical scan attempt; a retry of the SAME images within 15 min
--      is a 'replay' and is never charged twice. consume_free_scan_request /
--      settle_free_scan_request / refund_free_scan_request. Refund is exactly
--      once (charged -> refunded flips the status and the counter in one
--      transaction). A refunded request can be retried with the same id.
--      Past the replay window the same images answer 'expired' (never a second
--      charge). block_free_scan_request marks a request the monthly loop limit
--      refused after its charge: spent, never replayable, never 'pending'.
--   3. Guest carry-forward: scan_usage_handoffs + begin_scan_handoff() (called
--      by the ANONYMOUS session) + claim_scan_handoff(token) (called by the new
--      account). The guest's used count is added to the account's, capped at
--      the account cap, never lowering or overwriting an existing counter, one
--      claim per token, idempotent for the same account. Only an account created
--      after the token can claim; guest scans still in flight are not carried.
--
-- Cleanup note: free_scan_requests rows older than 30 days may be deleted
-- (replays only look 15 minutes back, pending 3 minutes); no cron is added now.
-- scan_usage_handoffs rows are tiny and cascade-delete with the anonymous user.
--
-- Rollback to cap 1 note: users with used 2 or 3 then read remaining 0 (the
-- formulas use greatest(cap - used, 0)); it is never negative.
--
-- ── Live facts (read-only, verified by the orchestrator 2026-10-14) ─────────
--   free_scan_cap() returns 1 live. free_action_usage(user_id uuid, action text,
--   used int default 0, reset_at timestamptz null, PK(user_id, action)), RLS on,
--   no policies, grants postgres/service_role only. 2 rows with action
--   'scan_free_lifetime' exist (one used=0, one used=1). Anonymous users are
--   rows in auth.users with is_anonymous = true and DO have a profiles row.
--   pgcrypto lives in the `extensions` schema (extensions.digest,
--   extensions.gen_random_bytes), so the functions below call them qualified;
--   every function here sets search_path to '' or public and qualifies tables.
--
-- ── Before applying: execute this file in PGlite (required, not optional) ──
-- The jest text guards cannot catch a syntax or plpgsql runtime error. The
-- PGlite smoke in __tests__/threeFreeScansMigration.test.ts is skipped unless
-- PGLITE_MODULE is set; REQUIRE_SQL_SMOKE=1 turns that skip into a failure:
--   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
--   REQUIRE_SQL_SMOKE=1 \
--   PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
--     npx jest __tests__/threeFreeScansMigration.test.ts __tests__/freeScanAllowanceMigration.test.ts
--   # PASS = every test passed and 0 skipped. Do not apply on a skip.
--
-- ── Verify after applying (read-only) ──────────────────────────────────────
--   select version, name from supabase_migrations.schema_migrations
--    where name = 'three_free_transaction_scans';
--   select public.free_scan_cap(), public.free_scan_guest_cap();     -- 3, 1
--   select p.oid::regprocedure::text, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public' and p.proname in ('free_scan_cap','free_scan_guest_cap',
--      'free_scan_cap_for','consume_free_scan','refund_free_scan','get_free_scan_allowance',
--      'consume_free_scan_request','settle_free_scan_request','refund_free_scan_request','block_free_scan_request',
--      'begin_scan_handoff','claim_scan_handoff');
--   -- service functions (cap_for, consume_*, refund_*, settle_*): postgres + service_role
--   -- only. begin_scan_handoff / claim_scan_handoff / get_free_scan_allowance /
--   -- free_scan_cap: authenticated allowed. No anon, no PUBLIC (=X/) entry anywhere.
--   select relname, relrowsecurity from pg_class
--    where relname in ('free_scan_requests','scan_usage_handoffs');   -- both true
--   select count(*) from public.free_scan_requests;                    -- 0 until the proxy ships
--
-- ── Rollback ────────────────────────────────────────────────────────────────
-- Redeploy the PREVIOUS gemini-proxy FIRST (it only uses consume_free_scan /
-- refund_free_scan / get_free_scan_allowance), then restore the old bodies:
--   create or replace function public.free_scan_cap() returns integer
--     language sql immutable set search_path = '' as $$ select 1 $$;
--   -- re-run the get_free_scan_allowance / consume_free_scan definitions from
--   -- 20260923100000_free_scan_allowance.sql (they use free_scan_cap() directly).
--   -- Only AFTER that, drop the new objects:
--   drop function if exists public.claim_scan_handoff(text);
--   drop function if exists public.begin_scan_handoff();
--   drop function if exists public.block_free_scan_request(uuid, uuid);
--   drop function if exists public.refund_free_scan_request(uuid, uuid);
--   drop function if exists public.settle_free_scan_request(uuid, uuid);
--   drop function if exists public.consume_free_scan_request(uuid, uuid, text);
--   drop function if exists public.free_scan_cap_for(uuid);
--   drop function if exists public.free_scan_guest_cap();
--   drop table if exists public.scan_usage_handoffs;
--   drop table if exists public.free_scan_requests;
-- Users with used 2-3 then show remaining 0 (never negative).

-- ── Caps ────────────────────────────────────────────────────────────────────

-- The single knob: lifetime transaction scans per durable (non-anonymous) account.
create or replace function public.free_scan_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
    select 3
$$;

revoke all on function public.free_scan_cap() from public, anon;
grant execute on function public.free_scan_cap() to authenticated, service_role;

-- Lifetime scans for an anonymous (guest onboarding) auth user id.
create or replace function public.free_scan_guest_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
    select 1
$$;

revoke all on function public.free_scan_guest_cap() from public, anon, authenticated;
grant execute on function public.free_scan_guest_cap() to service_role;

-- The cap that applies to one auth user: 0 for a null/unknown id, the guest cap
-- for an anonymous auth user, else free_scan_cap().
create or replace function public.free_scan_cap_for(p_user_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_anon boolean;
begin
    if p_user_id is null then
        return 0;
    end if;

    select coalesce(u.is_anonymous, false)
      into v_anon
      from auth.users u
     where u.id = p_user_id;

    if not found then
        return 0;
    end if;

    if v_anon then
        return public.free_scan_guest_cap();
    end if;
    return public.free_scan_cap();
end;
$$;

revoke all on function public.free_scan_cap_for(uuid) from public, anon, authenticated;
grant execute on function public.free_scan_cap_for(uuid) to service_role;

-- ── Legacy single-call consume (old proxy builds), now per-user cap ─────────

create or replace function public.consume_free_scan(p_user_id uuid)
returns table (allowed boolean, used_count integer, cap_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_cap  integer := public.free_scan_cap_for(p_user_id);
    v_used integer;
begin
    -- Fail CLOSED on bad input or a missing profile (see 20260923100000).
    if p_user_id is null then
        return query select false, 0, v_cap;
        return;
    end if;

    perform 1
      from public.profiles pr
     where pr.id = p_user_id;

    if not found then
        return query select false, 0, v_cap;
        return;
    end if;

    insert into public.free_action_usage (user_id, action, used, reset_at)
    values (p_user_id, 'scan_free_lifetime', 0, null)
    on conflict (user_id, action) do nothing;

    -- Row lock: two concurrent scans from one account cannot both pass.
    select coalesce(fau.used, 0)
      into v_used
      from public.free_action_usage fau
     where fau.user_id = p_user_id
       and fau.action = 'scan_free_lifetime'
       for update;

    if not found then
        return query select false, 0, v_cap;
        return;
    end if;

    if v_used >= v_cap then
        return query select false, v_used, v_cap;
        return;
    end if;

    update public.free_action_usage fau
       set used = v_used + 1
     where fau.user_id = p_user_id
       and fau.action = 'scan_free_lifetime';

    return query select true, v_used + 1, v_cap;
end;
$$;

revoke all on function public.consume_free_scan(uuid) from public, anon, authenticated;
grant execute on function public.consume_free_scan(uuid) to service_role;

-- What the app shows: the caller's own allowance (same columns and order as
-- before). cap_count is now per caller. remaining = 0 without a profiles row.
create or replace function public.get_free_scan_allowance()
returns table (used_count integer, cap_count integer, remaining integer)
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(fau.used, 0)::integer                 as used_count,
           public.free_scan_cap_for(me.uid)               as cap_count,
           case
               when pr.id is null then 0
               else greatest(public.free_scan_cap_for(me.uid) - coalesce(fau.used, 0), 0)
           end::integer                                   as remaining
      from (select auth.uid() as uid) me
      left join public.profiles pr
        on pr.id = me.uid
      left join public.free_action_usage fau
        on fau.user_id = me.uid
       and fau.action = 'scan_free_lifetime'
     where me.uid is not null
$$;

revoke all on function public.get_free_scan_allowance() from public, anon;
grant execute on function public.get_free_scan_allowance() to authenticated;

-- ── Per-request ledger ──────────────────────────────────────────────────────

create table if not exists public.free_scan_requests (
    user_id      uuid        not null references auth.users(id) on delete cascade,
    request_id   uuid        not null,
    payload_hash text        not null,
    status       text        not null check (status in ('charged', 'done', 'refunded', 'blocked')),
    replays      integer     not null default 0,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now(),
    primary key (user_id, request_id)
);

alter table public.free_scan_requests enable row level security;
revoke all on table public.free_scan_requests from public, anon, authenticated;

create index if not exists free_scan_requests_user_status_created_idx
    on public.free_scan_requests (user_id, status, created_at);

-- Charges one slot for one logical scan attempt. Lock order (everywhere): the
-- usage row FIRST, then the request row, so concurrent last-slot callers
-- serialize and the loser only sees 'exhausted' when the slot is really gone.
create or replace function public.consume_free_scan_request(
    p_user_id uuid,
    p_request_id uuid,
    p_payload_hash text
)
returns table (outcome text, used_count integer, cap_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_cap     integer := public.free_scan_cap_for(p_user_id);
    v_used    integer;
    v_status  text;
    v_hash    text;
    v_created timestamptz;
    v_replays integer;
    v_row     boolean;
begin
    if p_user_id is null or p_request_id is null
       or p_payload_hash is null or length(p_payload_hash) = 0 then
        return query select 'denied'::text, 0, v_cap;
        return;
    end if;

    perform 1 from public.profiles pr where pr.id = p_user_id;
    if not found then
        return query select 'denied'::text, 0, v_cap;
        return;
    end if;

    insert into public.free_action_usage (user_id, action, used, reset_at)
    values (p_user_id, 'scan_free_lifetime', 0, null)
    on conflict (user_id, action) do nothing;

    select coalesce(fau.used, 0)
      into v_used
      from public.free_action_usage fau
     where fau.user_id = p_user_id
       and fau.action = 'scan_free_lifetime'
       for update;

    if not found then
        return query select 'denied'::text, 0, v_cap;
        return;
    end if;

    select r.status, r.payload_hash, r.created_at, r.replays
      into v_status, v_hash, v_created, v_replays
      from public.free_scan_requests r
     where r.user_id = p_user_id
       and r.request_id = p_request_id
       for update;
    v_row := found;

    if v_row then
        if v_hash = p_payload_hash and v_status in ('charged', 'done') then
            if v_created > now() - interval '15 minutes' and v_replays < 2 then
                update public.free_scan_requests r
                   set replays = r.replays + 1, updated_at = now()
                 where r.user_id = p_user_id and r.request_id = p_request_id;
                return query select 'replay'::text, v_used, v_cap;
                return;
            end if;
            -- The same images were already charged under this id, but the
            -- replay window or budget is spent. Never a second charge, and
            -- never 'conflict' (the client would mint a new id and pay again).
            return query select 'expired'::text, v_used, v_cap;
            return;
        end if;

        -- Refused by the monthly loop limit after the charge: never replayable.
        if v_status = 'blocked' then
            return query select 'exhausted'::text, v_used, v_cap;
            return;
        end if;

        -- A refunded empty read may be retried with the same id: a NEW charge
        -- attempt on the same row (when a slot is free).
        if not (v_hash = p_payload_hash and v_status = 'refunded') then
            return query select 'conflict'::text, v_used, v_cap;
            return;
        end if;
    end if;

    if v_used < v_cap then
        update public.free_action_usage fau
           set used = v_used + 1
         where fau.user_id = p_user_id
           and fau.action = 'scan_free_lifetime';

        if v_row then
            update public.free_scan_requests r
               set status = 'charged', replays = 0,
                   created_at = now(), updated_at = now()
             where r.user_id = p_user_id and r.request_id = p_request_id;
        else
            insert into public.free_scan_requests (user_id, request_id, payload_hash, status)
            values (p_user_id, p_request_id, p_payload_hash, 'charged');
        end if;
        return query select 'charged'::text, v_used + 1, v_cap;
        return;
    end if;

    -- No slot left. If another scan of this user still holds one and is recent,
    -- it may yet be refunded: tell the client to retry shortly, not to pay.
    perform 1
      from public.free_scan_requests r
     where r.user_id = p_user_id
       and r.request_id <> p_request_id
       and r.status = 'charged'
       and r.created_at > now() - interval '3 minutes';
    if found then
        return query select 'pending'::text, v_used, v_cap;
        return;
    end if;

    return query select 'exhausted'::text, v_used, v_cap;
end;
$$;

revoke all on function public.consume_free_scan_request(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.consume_free_scan_request(uuid, uuid, text) to service_role;

-- A usable result shipped: charged -> done. Anything else returns the current
-- status ('missing' when there is no row).
create or replace function public.settle_free_scan_request(p_user_id uuid, p_request_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
    v_status text;
begin
    if p_user_id is null or p_request_id is null then
        return 'missing';
    end if;

    update public.free_scan_requests r
       set status = 'done', updated_at = now()
     where r.user_id = p_user_id
       and r.request_id = p_request_id
       and r.status = 'charged';
    if found then
        return 'done';
    end if;

    select r.status into v_status
      from public.free_scan_requests r
     where r.user_id = p_user_id and r.request_id = p_request_id;
    return coalesce(v_status, 'missing');
end;
$$;

revoke all on function public.settle_free_scan_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.settle_free_scan_request(uuid, uuid) to service_role;

-- The monthly loop limit refused a request AFTER it was charged: the slot
-- stays spent (that is the limit's point) and the row can never replay or
-- read as 'pending'. charged -> blocked; anything else returns its status.
create or replace function public.block_free_scan_request(p_user_id uuid, p_request_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
    v_status text;
begin
    if p_user_id is null or p_request_id is null then
        return 'missing';
    end if;

    update public.free_scan_requests r
       set status = 'blocked', updated_at = now()
     where r.user_id = p_user_id
       and r.request_id = p_request_id
       and r.status = 'charged';
    if found then
        return 'blocked';
    end if;

    select r.status into v_status
      from public.free_scan_requests r
     where r.user_id = p_user_id and r.request_id = p_request_id;
    return coalesce(v_status, 'missing');
end;
$$;

revoke all on function public.block_free_scan_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.block_free_scan_request(uuid, uuid) to service_role;

-- Hands a charged scan back, EXACTLY once: only a 'charged' row flips to
-- 'refunded', and the counter drops in the same transaction. Usage row is
-- locked first (same order as consume).
create or replace function public.refund_free_scan_request(p_user_id uuid, p_request_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
    v_status text;
begin
    if p_user_id is null or p_request_id is null then
        return 'missing';
    end if;

    perform 1
      from public.free_action_usage fau
     where fau.user_id = p_user_id
       and fau.action = 'scan_free_lifetime'
       for update;

    update public.free_scan_requests r
       set status = 'refunded', updated_at = now()
     where r.user_id = p_user_id
       and r.request_id = p_request_id
       and r.status = 'charged';
    if found then
        -- A guest whose usage was already carried into an account stays
        -- spent: the claim set it to its cap, and handing a slot back here
        -- would let the throwaway id scan again.
        update public.free_action_usage fau
           set used = greatest(0, fau.used - 1)
         where fau.user_id = p_user_id
           and fau.action = 'scan_free_lifetime'
           and not exists (
               select 1 from public.scan_usage_handoffs h
                where h.anon_user_id = p_user_id
                  and h.claimed_by is not null
           );
        return 'refunded';
    end if;

    select r.status into v_status
      from public.free_scan_requests r
     where r.user_id = p_user_id and r.request_id = p_request_id;
    return coalesce(v_status, 'missing');
end;
$$;

revoke all on function public.refund_free_scan_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.refund_free_scan_request(uuid, uuid) to service_role;

-- ── Guest carry-forward ─────────────────────────────────────────────────────

create table if not exists public.scan_usage_handoffs (
    anon_user_id uuid        primary key references auth.users(id) on delete cascade,
    token_hash   text        not null unique,
    created_at   timestamptz not null default now(),
    expires_at   timestamptz not null default now() + interval '30 days',
    claimed_by   uuid        null,
    claimed_at   timestamptz null
);

alter table public.scan_usage_handoffs enable row level security;
revoke all on table public.scan_usage_handoffs from public, anon, authenticated;

-- Called by the ANONYMOUS session before it signs up. Returns an opaque token
-- (only its sha256 is stored); re-issuing replaces an unclaimed token; null
-- once the handoff has been claimed. Never trusts a parameter for identity.
create or replace function public.begin_scan_handoff()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_uid   uuid := auth.uid();
    v_anon  boolean;
    v_token text;
    v_done  uuid;
begin
    if v_uid is null then
        return null;
    end if;

    select coalesce(u.is_anonymous, false)
      into v_anon
      from auth.users u
     where u.id = v_uid;
    if not found or not v_anon then
        return null;
    end if;

    v_token := encode(extensions.gen_random_bytes(32), 'hex');

    insert into public.scan_usage_handoffs as h (anon_user_id, token_hash)
    values (v_uid, encode(extensions.digest(v_token, 'sha256'), 'hex'))
    on conflict (anon_user_id) do update
       set token_hash = excluded.token_hash,
           created_at = now(),
           expires_at = now() + interval '30 days'
     where h.claimed_by is null
    returning h.anon_user_id into v_done;

    if v_done is null then
        return null;
    end if;
    return v_token;
end;
$$;

revoke all on function public.begin_scan_handoff() from public, anon;
grant execute on function public.begin_scan_handoff() to authenticated;

-- Called by the NEW (non-anonymous) account. Adds the guest's used count to the
-- account's, capped at the account cap; never lowers or overwrites the
-- account's counter; one claim per token; idempotent for the same account.
create or replace function public.claim_scan_handoff(p_token text)
returns table (outcome text, carried integer, remaining integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_caller      uuid := auth.uid();
    v_anon        boolean;
    v_cap         integer;
    v_hash        text;
    v_anon_id     uuid;
    v_expires     timestamptz;
    v_claimed_by  uuid;
    v_caller_created timestamptz;
    v_token_created  timestamptz;
    v_inflight    integer;
    v_caller_used integer;
    v_guest_used  integer;
    v_new_used    integer;
begin
    if v_caller is null then
        return query select 'not_allowed'::text, 0, 0;
        return;
    end if;

    select coalesce(u.is_anonymous, false), u.created_at
      into v_anon, v_caller_created
      from auth.users u
     where u.id = v_caller;
    if not found or v_anon then
        return query select 'not_allowed'::text, 0, 0;
        return;
    end if;

    v_cap := public.free_scan_cap_for(v_caller);

    select coalesce(fau.used, 0)
      into v_caller_used
      from public.free_action_usage fau
     where fau.user_id = v_caller
       and fau.action = 'scan_free_lifetime';
    v_caller_used := coalesce(v_caller_used, 0);

    if p_token is null or length(p_token) = 0 then
        return query select 'invalid'::text, 0, greatest(v_cap - v_caller_used, 0);
        return;
    end if;

    v_hash := encode(extensions.digest(p_token, 'sha256'), 'hex');

    select h.anon_user_id, h.expires_at, h.claimed_by, h.created_at
      into v_anon_id, v_expires, v_claimed_by, v_token_created
      from public.scan_usage_handoffs h
     where h.token_hash = v_hash
       for update;
    if not found then
        return query select 'invalid'::text, 0, greatest(v_cap - v_caller_used, 0);
        return;
    end if;

    if v_claimed_by is not null then
        if v_claimed_by = v_caller then
            return query select 'already_claimed'::text, 0, greatest(v_cap - v_caller_used, 0);
        else
            return query select 'claimed_elsewhere'::text, 0, greatest(v_cap - v_caller_used, 0);
        end if;
        return;
    end if;

    if v_expires <= now() then
        return query select 'expired'::text, 0, greatest(v_cap - v_caller_used, 0);
        return;
    end if;

    if v_anon_id = v_caller then
        return query select 'invalid'::text, 0, greatest(v_cap - v_caller_used, 0);
        return;
    end if;

    -- Carry forward is for the guest who SIGNS UP: only an account created
    -- after this token. Signing in to an older account on the same device
    -- (someone else's, or your own from before) never takes the guest's scans.
    if v_caller_created is null or v_caller_created < v_token_created then
        return query select 'not_allowed'::text, 0, greatest(v_cap - v_caller_used, 0);
        return;
    end if;

    -- Guest usage (locked), then the caller's row (insert if missing, locked).
    select coalesce(fau.used, 0)
      into v_guest_used
      from public.free_action_usage fau
     where fau.user_id = v_anon_id
       and fau.action = 'scan_free_lifetime'
       for update;
    v_guest_used := coalesce(v_guest_used, 0);

    -- A guest scan still in flight may yet be refunded: carry only scans that
    -- are settled. (Its refund after this claim leaves the guest spent.)
    select count(*)::integer
      into v_inflight
      from public.free_scan_requests r
     where r.user_id = v_anon_id
       and r.status = 'charged';
    v_guest_used := greatest(0, v_guest_used - coalesce(v_inflight, 0));

    insert into public.free_action_usage (user_id, action, used, reset_at)
    values (v_caller, 'scan_free_lifetime', 0, null)
    on conflict (user_id, action) do nothing;

    select fau.used
      into v_caller_used
      from public.free_action_usage fau
     where fau.user_id = v_caller
       and fau.action = 'scan_free_lifetime'
       for update;

    v_new_used := greatest(v_caller_used, least(v_cap, v_caller_used + v_guest_used));

    update public.free_action_usage fau
       set used = v_new_used
     where fau.user_id = v_caller
       and fau.action = 'scan_free_lifetime';

    -- The guest id can never scan again after its usage moved to an account.
    insert into public.free_action_usage (user_id, action, used, reset_at)
    values (v_anon_id, 'scan_free_lifetime', public.free_scan_cap_for(v_anon_id), null)
    on conflict (user_id, action) do update
       set used = greatest(public.free_action_usage.used, excluded.used);

    update public.scan_usage_handoffs h
       set claimed_by = v_caller, claimed_at = now()
     where h.anon_user_id = v_anon_id;

    return query select 'claimed'::text, v_new_used - v_caller_used, greatest(v_cap - v_new_used, 0);
end;
$$;

revoke all on function public.claim_scan_handoff(text) from public, anon;
grant execute on function public.claim_scan_handoff(text) to authenticated;
