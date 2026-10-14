-- APPLIED 2026-10-14 as version 20261014204055 (name atlas_request_idempotency), verified: service-only, RLS on, 0 policies.
-- Apply by NAME through MCP apply_migration (name: atlas_request_idempotency),
-- never `supabase db push` (221 local migrations have no remote row here).
--
-- DEPLOY ORDER: apply this migration FIRST, then deploy gemini-proxy. Nothing
-- here changes consume_atlas_message / refund_atlas_message, so the deployed
-- proxy keeps working untouched. A new proxy that finds
-- consume_atlas_message_request MISSING (PGRST202 / 42883) logs a warning and
-- falls back to the legacy one-charge-per-call consume, so a wrong order is
-- never a 503 for free users, it just loses the idempotency until this lands.
--
-- Why: the app stops waiting for an Atlas reply at 30 s, but the server may
-- already have counted one of the free user's 5 daily messages (and produced a
-- reply). Tap-to-retry then sends again and counts a SECOND message. The
-- server only ever refunded its own failures.
--
-- What this file adds (additive, nothing existing is altered):
--   1. atlas_message_requests: one row per (user_id, request_id). The client
--      mints a uuid v4 per logical user message and reuses it for every
--      tap-to-retry of that message (payload.atlas_request_id).
--   2. consume_atlas_message_request(p_user_id, p_request_id, p_payload_hash)
--      returns (outcome, allowed, used, msg_limit, reset_at). The last four
--      columns have the SAME meaning and types as consume_atlas_message, so
--      the proxy's existing quota handling reads them unchanged. Outcomes:
--        charged   a free message was counted (consume_atlas_message itself is
--                  called, so the 5 / 24 h window and reset logic stay in ONE
--                  place), row stored 'charged'
--        replay    same id + same message hash inside the window: NOTHING is
--                  counted, the model just runs again
--        conflict  same id, DIFFERENT message hash (hash = sha256 of the
--                  user's message text, computed by the proxy)
--        expired   same id + hash, but the 15 minute window or the replay
--                  budget (5) is spent. Never a second charge under that id;
--                  the client mints a new id (a new attempt) and sends again
--        exhausted the 5 free messages are used (allowed = false, no row)
--        unmetered Pro user, or no profile row (consume_atlas_message returns
--                  its unlimited / fail-open answer): nothing counted, no row
--        denied    null / empty argument
--   3. refund_atlas_message_request(p_user_id, p_request_id) returns text:
--      EXACTLY once, only a 'charged' row flips to 'refunded' and, in the same
--      transaction, refund_atlas_message(p_user_id) hands the message back
--      (it already no-ops past the window). A refunded request can be retried
--      with the same id and charges again (a new charge attempt on that row).
--   Lock order, everywhere: the PROFILES row first (consume_atlas_message locks
--   it too), then the request row.
--
-- Not changed: Pro users (never reach a charge), the legacy path (no
-- atlas_request_id => the proxy calls consume_atlas_message / refund_atlas_message
-- exactly as before), group_chat / find_money (still legacy), Solon voice calls
-- (consume_solon_call).
--
-- Cleanup note: rows older than 30 days may be deleted (replays only look 15
-- minutes back); no cron is added now.
--
-- ── Live facts (read-only, verified 2026-10-14) ─────────────────────────────
--   consume_atlas_message(uuid) returns table(allowed boolean, used integer,
--   msg_limit integer, reset_at timestamptz); SECURITY DEFINER, search_path
--   public, grants postgres + service_role only. Free tier: 5 messages per
--   24 h window opened by the first message (profiles.atlas_messages_this_month
--   + atlas_messages_reset_at); Pro returns (true, 0, 2147483647, null); a
--   missing profile or null id returns (true, 0, 5, null) (fail-open, kept).
--   refund_atlas_message(uuid) returns table(refunded boolean, used integer),
--   decrements only inside the live window. Exhausted = HTTP 429
--   atlas_quota_exceeded in the proxy (not 402).
--
-- ── Before applying: execute this file in PGlite (required, not optional) ──
--   REQUIRE_SQL_SMOKE=1 \
--   PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
--     npx jest __tests__/atlasRequestIdempotencyMigration.test.ts
--   # PASS = every test passed and 0 skipped. Do not apply on a skip.
--
-- ── Verify after applying (read-only) ──────────────────────────────────────
--   select version, name from supabase_migrations.schema_migrations
--    where name = 'atlas_request_idempotency';
--   select p.oid::regprocedure::text, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public' and p.proname in
--      ('consume_atlas_message_request','refund_atlas_message_request');
--   -- both: postgres + service_role only. No anon, no authenticated, no PUBLIC (=X/).
--   select relname, relrowsecurity from pg_class
--    where relname = 'atlas_message_requests';                 -- true
--   select count(*) from public.atlas_message_requests;        -- 0 until the proxy ships
--
-- ── Rollback ────────────────────────────────────────────────────────────────
-- Safe at any time: the legacy proxy path never calls these. Redeploy the
-- previous gemini-proxy first if the new one is live (it falls back by itself
-- when the function is missing), then:
--   drop function if exists public.refund_atlas_message_request(uuid, uuid);
--   drop function if exists public.consume_atlas_message_request(uuid, uuid, text);
--   drop table if exists public.atlas_message_requests;

-- ── Per-request ledger ──────────────────────────────────────────────────────

create table if not exists public.atlas_message_requests (
    user_id      uuid        not null references auth.users(id) on delete cascade,
    request_id   uuid        not null,
    payload_hash text        not null,
    status       text        not null check (status in ('charged', 'refunded')),
    replays      integer     not null default 0,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now(),
    primary key (user_id, request_id)
);

alter table public.atlas_message_requests enable row level security;
revoke all on table public.atlas_message_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.atlas_message_requests to service_role;

create index if not exists atlas_message_requests_created_idx
    on public.atlas_message_requests (created_at);

-- ── Charge at most once per (user, request) ─────────────────────────────────

create or replace function public.consume_atlas_message_request(
    p_user_id uuid,
    p_request_id uuid,
    p_payload_hash text
)
returns table (outcome text, allowed boolean, used integer, msg_limit integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_status  text;
    v_hash    text;
    v_created timestamptz;
    v_replays integer;
    v_row     boolean;
    v_allowed boolean;
    v_used    integer;
    v_limit   integer;
    v_reset   timestamptz;
begin
    if p_user_id is null or p_request_id is null
       or p_payload_hash is null or length(p_payload_hash) = 0 then
        return query select 'denied'::text, false, 0, 0, null::timestamptz;
        return;
    end if;

    -- The profile row first: consume_atlas_message locks it too, so concurrent
    -- sends from one account serialize here before touching the request row.
    perform 1 from public.profiles pr where pr.id = p_user_id for update;
    if not found then
        -- Same answer consume_atlas_message gives for an unknown profile.
        return query select 'unmetered'::text, true, 0, 5, null::timestamptz;
        return;
    end if;

    select r.status, r.payload_hash, r.created_at, r.replays
      into v_status, v_hash, v_created, v_replays
      from public.atlas_message_requests r
     where r.user_id = p_user_id
       and r.request_id = p_request_id
       for update;
    v_row := found;

    if v_row then
        -- The same id for a different message is never a replay.
        if v_hash <> p_payload_hash then
            return query select 'conflict'::text, false, 0, 0, null::timestamptz;
            return;
        end if;

        if v_status = 'charged' then
            if v_created > now() - interval '15 minutes' and v_replays < 5 then
                update public.atlas_message_requests r
                   set replays = r.replays + 1, updated_at = now()
                 where r.user_id = p_user_id and r.request_id = p_request_id;
                -- Report the live counter; nothing is counted.
                select pr.atlas_messages_this_month, pr.atlas_messages_reset_at
                  into v_used, v_reset
                  from public.profiles pr
                 where pr.id = p_user_id;
                return query select 'replay'::text, true, coalesce(v_used, 0), 5, v_reset;
                return;
            end if;
            -- Counted under this id, but the window or budget is spent: never a
            -- second charge here (the client mints a new id for a new attempt).
            return query select 'expired'::text, false, 0, 0, null::timestamptz;
            return;
        end if;
        -- status 'refunded' with the same hash: a retry of a refunded send is a
        -- NEW charge attempt on the same row; fall through to the charge.
    end if;

    select c.allowed, c.used, c.msg_limit, c.reset_at
      into v_allowed, v_used, v_limit, v_reset
      from public.consume_atlas_message(p_user_id) c;

    if not v_allowed then
        return query select 'exhausted'::text, false, v_used, v_limit, v_reset;
        return;
    end if;

    -- Pro (limit is the int4-max sentinel) or nothing counted: no ledger row.
    if v_used is null or v_used <= 0 or v_limit is null or v_limit > 1000 then
        return query select 'unmetered'::text, true, coalesce(v_used, 0), v_limit, v_reset;
        return;
    end if;

    if v_row then
        update public.atlas_message_requests r
           set status = 'charged', replays = 0,
               created_at = now(), updated_at = now()
         where r.user_id = p_user_id and r.request_id = p_request_id;
    else
        insert into public.atlas_message_requests (user_id, request_id, payload_hash, status)
        values (p_user_id, p_request_id, p_payload_hash, 'charged');
    end if;
    return query select 'charged'::text, true, v_used, v_limit, v_reset;
end;
$$;

revoke all on function public.consume_atlas_message_request(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.consume_atlas_message_request(uuid, uuid, text) to service_role;

-- ── Hand a charged message back, EXACTLY once ───────────────────────────────

create or replace function public.refund_atlas_message_request(p_user_id uuid, p_request_id uuid)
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

    -- Profile row first (same order as consume).
    perform 1 from public.profiles pr where pr.id = p_user_id for update;

    update public.atlas_message_requests r
       set status = 'refunded', updated_at = now()
     where r.user_id = p_user_id
       and r.request_id = p_request_id
       and r.status = 'charged';
    if found then
        -- Same transaction as the flip. refund_atlas_message decrements only
        -- inside the live window, exactly like the legacy refund.
        perform public.refund_atlas_message(p_user_id);
        return 'refunded';
    end if;

    select r.status into v_status
      from public.atlas_message_requests r
     where r.user_id = p_user_id and r.request_id = p_request_id;
    return coalesce(v_status, 'missing');
end;
$$;

revoke all on function public.refund_atlas_message_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.refund_atlas_message_request(uuid, uuid) to service_role;
