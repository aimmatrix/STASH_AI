-- APPLIED 2026-09-30 to prod (inilmwnucqhxdnznlidt) as 20260930000500 free_audit_try (via MCP apply_migration; header comments omitted from the stored statement). Branch fix/safe-to-spend-audit-2026-09-29.
-- Apply by NAME through MCP apply_migration (name: free_audit_try), never
-- `supabase db push`. REQUIRES 20260928224618_free_tries.sql (already applied):
-- it replaces free_try_cap and get_free_tries from that file.
-- Apply order: THIS migration, then deploy gemini-proxy (it calls
-- consume_free_try / refund_free_try with 'audit_free_lifetime'), then ship the
-- app OTA (it sends payload.use_free_audit and reads get_free_tries().
-- audit_remaining). A gemini-proxy deployed BEFORE this file fails CLOSED: the
-- begin_free_audit / free_audit_results objects below do not exist, so the free
-- path answers 503 quota_check_unavailable. It never grants a free Pro call.
--
-- Why: owner decision 2026-09-29 (Strategic Audit overhaul). The Strategic
-- Audit (gemini-proxy action 'ai_insights') is Pro-only. A free user gets ONE
-- lifetime free audit, ever, in the same free_action_usage ledger and through
-- the same consume_free_try / refund_free_try pair as the Nearby try:
--   1. free_try_cap: 'audit_free_lifetime' -> 1. Still 0 for everything else
--      ('scan_free_lifetime' and 'chat' can never be spent or refunded here).
--      consume_free_try and refund_free_try dispatch on free_try_cap and are NOT
--      redefined: they work for the new action as soon as the cap exists.
--   2. get_free_tries(): a third column, audit_remaining, for the app to show
--      "1 free audit left" without a round trip to the edge function.
--      Same pattern as nearby_remaining, keyed on auth.uid().
--   3. public.free_audit_results: a DURABLE server record of the one audit
--      (review finding A). Without it the try was spent server-side but the
--      words lived only on the receiving phone, so a lost response (network
--      drop, app killed) left the user with no audit and a spent try, and a
--      crash after consume but before refund stranded the try. The record is
--      written by four service_role-only functions, each ONE transaction:
--        begin_free_audit(user, stale_secs)   read the row under a row lock and
--            answer 'replay' (done: stored result, never re-spend), 'in_progress'
--            (pending and fresher than stale_secs), 'resumed' (pending but
--            abandoned: take it over WITHOUT spending again), 'started' (no
--            row: consume_free_try + insert 'pending' atomically, so there is
--            no window where the try is spent and no row exists), or 'used'
--            (ledger says spent and there is no row: legacy / manual, 402).
--            Two simultaneous requests: consume_free_try's ledger row lock makes
--            the second wait, then it re-reads and sees the first one's fresh
--            'pending' row -> 'in_progress' (the edge function answers 409).
--        finish_free_audit(user, result)      store the validated reply, 'done', and
--            raise the ledger to used >= 1 (a stored audit is a spent try). Returns
--            the STORED result (jsonb): on an already-'done' row that is the FIRST
--            audit, not the caller's, so the edge function returns exactly what a
--            replay would (a retry can never show the user different words).
--        abort_free_audit(user)               delete a 'pending' row AND refund
--            the try, together; a no-op when there is no pending row (so a
--            'done' audit is never refunded and a double call never double
--            refunds).
--      The edge function calls these; the table has RLS on and NO client
--      policy or grant, so a signed-in client can neither read nor write it.
--      Pro users never touch it.
--
-- get_free_tries changes its RETURNS TABLE shape, and CREATE OR REPLACE cannot
-- change a return type, so this file DROPs it and creates it again with the
-- same revoke/grant lines. The RPC is missing for the instant between the two
-- statements (a sub-second window; a client that hits it just shows no free-try
-- count until its next read). Existing app builds call it through supabase.rpc('get_free_tries') and
-- read only nearby_remaining and statement_scan_remaining BY NAME, so the
-- extra column is backward compatible. The two old columns keep their names,
-- types and order (statement_scan_remaining keeps mirroring FREE_STATEMENT_
-- SCANS = 1 in supabase/functions/analyze-bank-statement/freeScan.ts).
--
-- ── Before applying: execute this file in PGlite (required, not optional) ──
-- The jest text guards cannot catch a syntax or plpgsql runtime error, and the
-- PGlite smoke in __tests__/freeAuditTryMigration.test.ts is skipped unless
-- PGLITE_MODULE is set. REQUIRE_SQL_SMOKE=1 turns that skip into a failure, so
-- the run below cannot pass without actually executing the SQL (the smoke runs
-- free_tries.sql first, then this file):
--   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
--   REQUIRE_SQL_SMOKE=1 \
--   PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
--     npx jest __tests__/freeAuditTryMigration.test.ts
--   # PASS = every test passed and 0 skipped. Do not apply on a skip.
--
-- ── Verify after applying (read-only) ──────────────────────────────────────
--   select version, name from supabase_migrations.schema_migrations
--    where name = 'free_audit_try';
--   select public.free_try_cap('audit_free_lifetime')  as audit,    -- 1
--          public.free_try_cap('nearby_free_lifetime') as nearby,   -- 1
--          public.free_try_cap('scan_free_lifetime')   as scan,     -- 0
--          public.free_try_cap('chat')                 as chat;     -- 0
--   select pg_get_function_result('public.get_free_tries()'::regprocedure);
--   -- TABLE(nearby_remaining integer, statement_scan_remaining integer, audit_remaining integer)
--   select p.oid::regprocedure::text, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('free_try_cap','get_free_tries');
--   -- free_try_cap: postgres + service_role + authenticated (no anon, no PUBLIC).
--   -- get_free_tries: postgres + service_role + authenticated (no anon, no
--   --   =X/ PUBLIC entry). service_role comes from the default ACL.
--   select count(*) from public.free_action_usage
--    where action = 'audit_free_lifetime';                          -- 0 right after apply
--   select count(*) from public.free_audit_results;                  -- 0 right after apply
--   select c.relrowsecurity, c.relacl::text from pg_class c
--     join pg_namespace n on n.oid = c.relnamespace
--    where n.nspname = 'public' and c.relname = 'free_audit_results';
--   -- relrowsecurity = true; relacl lists postgres + service_role ONLY (no
--   -- anon, authenticated or PUBLIC entry); no row in pg_policies for it.
--   select p.oid::regprocedure::text, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('begin_free_audit','finish_free_audit','abort_free_audit');
--   -- each: postgres + service_role only.
--
-- ── Rollback ────────────────────────────────────────────────────────────────
-- Redeploy the previous gemini-proxy FIRST (it never calls the audit try), then:
--   DROP FUNCTION IF EXISTS public.abort_free_audit(uuid);
--   DROP FUNCTION IF EXISTS public.finish_free_audit(uuid, jsonb);
--   DROP FUNCTION IF EXISTS public.begin_free_audit(uuid, integer);
--   DROP TABLE IF EXISTS public.free_audit_results;
--   DELETE FROM public.free_action_usage WHERE action = 'audit_free_lifetime';
--   DROP FUNCTION IF EXISTS public.get_free_tries();
--   -- then re-run, from 20260928224618_free_tries.sql, the create-or-replace of
--   -- public.free_try_cap (nearby only) and public.get_free_tries (two
--   -- columns) plus their revoke/grant lines.

-- 1. The single knob. Lifetime free tries per auth user id, per action.
--    Anything not listed is 0, so it can never be spent through this path.
create or replace function public.free_try_cap(p_action text)
returns integer
language sql
immutable
set search_path = ''
as $$
    select case p_action
               when 'nearby_free_lifetime' then 1
               when 'audit_free_lifetime' then 1
               else 0
           end
$$;

revoke all on function public.free_try_cap(text) from public, anon;
grant execute on function public.free_try_cap(text) to authenticated, service_role;

-- 2. What the app shows: the caller's own remaining free tries, keyed on
--    auth.uid() (never a parameter, so nobody can read another user's row).
--    One row for any signed-in caller, no row when auth.uid() is null. Every
--    column is 0 when the caller has no profiles row, the rule consume_free_try
--    fails closed on, so the app and the server agree.
--    statement_scan_remaining: the literal 1 mirrors FREE_STATEMENT_SCANS in
--    supabase/functions/analyze-bank-statement/freeScan.ts, whose counter is
--    profiles.onboarding_scan_count. Change both together.
--    Informational only: the edge functions are the authority, and Pro is
--    decided client-side from the entitlement, not from this.
drop function if exists public.get_free_tries();

create function public.get_free_tries()
returns table (nearby_remaining integer, statement_scan_remaining integer, audit_remaining integer)
language sql
stable
security definer
set search_path = ''
as $$
    select case
               when pr.id is null then 0
               else greatest(public.free_try_cap('nearby_free_lifetime') - coalesce(fau.used, 0), 0)
           end::integer as nearby_remaining,
           case
               when pr.id is null then 0
               else greatest(1 - coalesce(pr.onboarding_scan_count, 0), 0)
           end::integer as statement_scan_remaining,
           case
               when pr.id is null then 0
               else greatest(public.free_try_cap('audit_free_lifetime') - coalesce(fau_audit.used, 0), 0)
           end::integer as audit_remaining
      from (select auth.uid() as uid) me
      left join public.profiles pr
        on pr.id = me.uid
      left join public.free_action_usage fau
        on fau.user_id = me.uid
       and fau.action = 'nearby_free_lifetime'
      left join public.free_action_usage fau_audit
        on fau_audit.user_id = me.uid
       and fau_audit.action = 'audit_free_lifetime'
     where me.uid is not null
$$;

revoke all on function public.get_free_tries() from public, anon;
grant execute on function public.get_free_tries() to authenticated;

-- 3a. The durable record of a free user's one audit. One row per user, ever.
--     'pending' = the try is spent and the model call is (or was) running;
--     'done' = `result` holds the validated reply (the same {score, grade,
--     headline, insights} envelope the edge function returned), replayed for
--     good. RLS on, NO policy, NO client grant: service_role only, like
--     free_action_usage. updated_at is set by the functions below (no trigger).
create table if not exists public.free_audit_results (
    user_id    uuid primary key references auth.users(id) on delete cascade,
    status     text not null check (status in ('pending', 'done')),
    result     jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint free_audit_results_done_has_result check (status <> 'done' or result is not null)
);

alter table public.free_audit_results enable row level security;
revoke all on table public.free_audit_results from public, anon, authenticated;
grant all on table public.free_audit_results to service_role;

-- 3b. Start (or resume, or replay) the caller's one free audit. See the header.
--     p_stale_secs: a 'pending' row not touched for this long is an abandoned
--     request (the edge function was killed) and is taken over without
--     spending the try again.
create or replace function public.begin_free_audit(p_user_id uuid, p_stale_secs integer default 180)
returns table (outcome text, audit_result jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_row     public.free_audit_results%rowtype;
    v_allowed boolean;
begin
    if p_user_id is null then
        return query select 'used'::text, null::jsonb;
        return;
    end if;

    -- Row lock: two requests for one account are serialised on the row.
    select * into v_row
      from public.free_audit_results r
     where r.user_id = p_user_id
       for update;

    if found then
        if v_row.status = 'done' then
            return query select 'replay'::text, v_row.result;
            return;
        end if;
        if v_row.updated_at > now() - make_interval(secs => greatest(coalesce(p_stale_secs, 180), 1)) then
            return query select 'in_progress'::text, null::jsonb;
            return;
        end if;
        -- Abandoned: the try was spent for this reservation already.
        update public.free_audit_results r
           set updated_at = now()
         where r.user_id = p_user_id;
        return query select 'resumed'::text, null::jsonb;
        return;
    end if;

    -- No row: spend the try. consume_free_try holds the ledger row lock until
    -- this transaction ends, so a concurrent first request waits here and then
    -- finds the 'pending' row inserted below.
    select c.allowed into v_allowed
      from public.consume_free_try(p_user_id, 'audit_free_lifetime') c;

    if v_allowed is not true then
        select * into v_row
          from public.free_audit_results r
         where r.user_id = p_user_id;
        if found then
            if v_row.status = 'done' then
                return query select 'replay'::text, v_row.result;
            else
                return query select 'in_progress'::text, null::jsonb;
            end if;
            return;
        end if;
        -- Spent (or no profile / no cap) and never recorded: legacy or manual.
        return query select 'used'::text, null::jsonb;
        return;
    end if;

    insert into public.free_audit_results (user_id, status)
    values (p_user_id, 'pending');

    return query select 'started'::text, null::jsonb;
end;
$$;

revoke all on function public.begin_free_audit(uuid, integer) from public, anon, authenticated;
grant execute on function public.begin_free_audit(uuid, integer) to service_role;

-- 3c. Store the validated reply. An upsert, so a slow request whose reservation
--     was aborted meanwhile still leaves the user the one audit they were shown.
--     Also raises the ledger to used >= 1 (see the comment in the body): a stored
--     audit can never coexist with a refunded try.
--     IDEMPOTENT: a row that is already 'done' is left exactly as it is (the first
--     stored audit is the one replayed for good) and the call still succeeds, so
--     the edge function can safely retry it after an ambiguous failure (a lost
--     response for a write that did commit) and the retry is a no-op success.
create or replace function public.finish_free_audit(p_user_id uuid, p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_stored jsonb;
begin
    if p_user_id is null or p_result is null then
        return null;
    end if;

    insert into public.free_audit_results as r (user_id, status, result)
    values (p_user_id, 'done', p_result)
    on conflict (user_id) do update
        set status = 'done',
            result = excluded.result,
            updated_at = now()
        where r.status <> 'done';

    -- A stored audit IS the spent try, whatever the ledger says. Without this, the
    -- sequence begin (spend) -> stale takeover by a second request -> that request's
    -- abort_free_audit (deletes the row, refunds to 0) -> the first, slow request's
    -- finish (a FRESH done row) left a stored audit with the try refunded, so the
    -- user could start a second one. greatest() so it never lowers a count, an upsert
    -- so it also heals a missing ledger row, and idempotent (a done row re-finished
    -- changes nothing). Runs on every finish: on a normal pending -> done it is a no-op.
    insert into public.free_action_usage as fau (user_id, action, used, reset_at)
    values (p_user_id, 'audit_free_lifetime', 1, null)
    on conflict (user_id, action) do update
        set used = greatest(fau.used, 1);

    -- What is stored is what the user gets: the reply just written on a pending ->
    -- done transition, or the FIRST audit when the row was already 'done' (the upsert
    -- above left it alone). The edge function returns THIS, never its own words.
    select r.result into v_stored
      from public.free_audit_results r
     where r.user_id = p_user_id
       and r.status = 'done';
    return v_stored;
end;
$$;

revoke all on function public.finish_free_audit(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.finish_free_audit(uuid, jsonb) to service_role;

-- 3d. The generation failed: drop the reservation and hand the try back, in one
--     transaction. Returns true when it refunded. A no-op (false) without a
--     'pending' row, so a stored 'done' audit is never refunded.
create or replace function public.abort_free_audit(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_user_id is null then
        return false;
    end if;

    delete from public.free_audit_results r
     where r.user_id = p_user_id
       and r.status = 'pending';

    if not found then
        return false;
    end if;

    perform public.refund_free_try(p_user_id, 'audit_free_lifetime');
    return true;
end;
$$;

revoke all on function public.abort_free_audit(uuid) from public, anon, authenticated;
grant execute on function public.abort_free_audit(uuid) to service_role;
