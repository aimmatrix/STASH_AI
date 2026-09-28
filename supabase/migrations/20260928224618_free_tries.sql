-- APPLIED 2026-09-28 to prod (inilmwnucqhxdnznlidt) as 20260928224618 free_tries. Staged on feat/free-tries-creator-tracking (U1).
-- Apply by NAME through MCP apply_migration (name: free_tries), never
-- `supabase db push`. Apply this BEFORE deploying the gemini-proxy and
-- analyze-bank-statement changes that call consume_free_try / refund_free_try
-- or rely on get_free_tries: a caller that reaches a missing function must fail
-- closed, and Pro traffic never touches any of these. INDEPENDENT of
-- 20260928224937_solon_free_call_lifetime.sql (Solon's free call): either
-- file can be applied, held or dropped without the other. This file does not
-- touch consume_solon_call or has_active_solon_grant.
--
-- Why: owner decision 2026-09-28. After the all-Pro promo ends on 1 Oct, every
-- free user gets ONE lifetime free try of each Pro action:
--   1. A generic lifetime free-try pair in the existing free_action_usage
--      ledger (reset_at NULL, never reset). free_try_cap(action) is the single
--      knob: 1 for 'nearby_free_lifetime', 0 for anything else, so
--      'scan_free_lifetime' (owned by consume_free_scan) and 'chat' (the
--      rolling consume_free_action meter) can never be spent or refunded
--      through this path. consume_free_try is a clone of consume_free_scan with
--      the action as a parameter: fail CLOSED, row lock, no Pro bypass (the
--      caller decides Pro first).
--   2. get_free_tries(): what the app shows. The caller's own remaining nearby
--      try and statement scan, keyed on auth.uid().
-- The statement-scan counter is profiles.onboarding_scan_count, a live,
-- service-role-only column that no repo migration creates (drift). get_free_
-- tries hard-codes the cap 1 to mirror FREE_STATEMENT_SCANS = 1 in
-- supabase/functions/analyze-bank-statement/freeScan.ts. Change both together;
-- __tests__/freeTriesMigration.test.ts fails when they differ.
--
-- ── Pulled live, read-only (project inilmwnucqhxdnznlidt) ────────────────────
-- public.free_action_usage (shape as pulled 2026-09-23 for 20260923100000):
--   user_id uuid NOT NULL, action text NOT NULL, used integer NOT NULL DEFAULT 0,
--   reset_at timestamptz NULL, PRIMARY KEY (user_id, action),
--   FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE.
--   RLS enabled, no policies. Table grants: postgres, service_role only.
--   Actions in use: 'chat' (rolling 24h meter), 'scan_free_lifetime'
--   (consume_free_scan). 'nearby_free_lifetime' is new here.
-- Default function ACL (role postgres, schema public) grants service_role
-- EXECUTE; each function below revokes the built-in PUBLIC EXECUTE.
--
-- ── Before applying: execute this file in PGlite (required, not optional) ──
-- The jest text guards cannot catch a syntax or plpgsql runtime error, and the
-- PGlite smoke in __tests__/freeTriesMigration.test.ts is skipped unless
-- PGLITE_MODULE is set. REQUIRE_SQL_SMOKE=1 turns that skip into a failure, so
-- the run below cannot pass without actually executing the SQL:
--   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
--   REQUIRE_SQL_SMOKE=1 \
--   PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
--     npx jest __tests__/freeTriesMigration.test.ts
--   # PASS = every test passed and 0 skipped. Do not apply on a skip.
--
-- ── Verify after applying (read-only) ──────────────────────────────────────
--   select version, name from supabase_migrations.schema_migrations
--    where name = 'free_tries';
--   select public.free_try_cap('nearby_free_lifetime') as nearby,   -- 1
--          public.free_try_cap('scan_free_lifetime')   as scan,     -- 0
--          public.free_try_cap('chat')                 as chat;     -- 0
--   select p.oid::regprocedure::text, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname in ('free_try_cap','consume_free_try','refund_free_try','get_free_tries');
--   -- consume_free_try, refund_free_try: postgres + service_role only.
--   -- free_try_cap: postgres + service_role + authenticated (no anon, no PUBLIC).
--   -- get_free_tries: postgres + service_role + authenticated (no anon, no
--   --   =X/ PUBLIC entry). service_role comes from the default ACL.
--   select count(*) from public.free_action_usage
--    where action = 'nearby_free_lifetime';                         -- 0 right after apply
--
-- ── Rollback ────────────────────────────────────────────────────────────────
-- Redeploy the previous gemini-proxy / analyze-bank-statement FIRST (they
-- never call these), then:
--   DROP FUNCTION IF EXISTS public.get_free_tries();
--   DROP FUNCTION IF EXISTS public.refund_free_try(uuid, text);
--   DROP FUNCTION IF EXISTS public.consume_free_try(uuid, text);
--   DROP FUNCTION IF EXISTS public.free_try_cap(text);
--   DELETE FROM public.free_action_usage WHERE action = 'nearby_free_lifetime';

-- 1a. The single knob. Lifetime free tries per auth user id, per action.
--     Anything not listed is 0, so it can never be spent through this path.
create or replace function public.free_try_cap(p_action text)
returns integer
language sql
immutable
set search_path = ''
as $$
    select case p_action
               when 'nearby_free_lifetime' then 1
               else 0
           end
$$;

revoke all on function public.free_try_cap(text) from public, anon;
grant execute on function public.free_try_cap(text) to authenticated, service_role;

-- 1b. Spends one lifetime free try of p_action. Called ONLY by edge functions
--     (service_role), and only for a user the caller has already found not Pro.
create or replace function public.consume_free_try(p_user_id uuid, p_action text)
returns table (allowed boolean, used_count integer, cap_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
    v_cap  integer := public.free_try_cap(p_action);
    v_used integer;
begin
    -- Fail CLOSED on bad input, an action with no free tries, or a missing
    -- profile: a plumbing miss must never become a free Pro action.
    -- get_free_tries reports 0 remaining for the same accounts, so the app
    -- never offers a try the server then refuses.
    if p_user_id is null or p_action is null or v_cap <= 0 then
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
    values (p_user_id, p_action, 0, null)
    on conflict (user_id, action) do nothing;

    -- Row lock: two concurrent tries from one account cannot both pass.
    select coalesce(fau.used, 0)
      into v_used
      from public.free_action_usage fau
     where fau.user_id = p_user_id
       and fau.action = p_action
       for update;

    -- Only a concurrent delete gets here; still never a free Pro action.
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
       and fau.action = p_action;

    return query select true, v_used + 1, v_cap;
end;
$$;

revoke all on function public.consume_free_try(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_free_try(uuid, text) to service_role;

-- 1c. Hands a spent try back (the action produced nothing the app shows, or
--     the provider call threw). Never below zero; a no-op when there is no
--     row, and for any action free_try_cap does not list (so this can never
--     refund 'scan_free_lifetime' or 'chat').
create or replace function public.refund_free_try(p_user_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
    if p_user_id is null or p_action is null or public.free_try_cap(p_action) <= 0 then
        return;
    end if;

    update public.free_action_usage fau
       set used = greatest(0, fau.used - 1)
     where fau.user_id = p_user_id
       and fau.action = p_action;
end;
$$;

revoke all on function public.refund_free_try(uuid, text) from public, anon, authenticated;
grant execute on function public.refund_free_try(uuid, text) to service_role;

-- 2. What the app shows: the caller's own remaining free tries, keyed on
--    auth.uid() (never a parameter, so nobody can read another user's row).
--    One row for any signed-in caller (anonymous Supabase sessions are role
--    authenticated too), no row when auth.uid() is null. Both are 0 when the
--    caller has no profiles row, the rule consume_free_try (and the statement
--    scan's `prof &&` check) fail closed on, so the app and the server agree.
--    statement_scan_remaining: the literal 1 mirrors FREE_STATEMENT_SCANS in
--    supabase/functions/analyze-bank-statement/freeScan.ts, whose counter is
--    profiles.onboarding_scan_count. Change both together.
--    Informational only: the edge functions are the authority, and Pro is
--    decided client-side from the entitlement, not from this.
create or replace function public.get_free_tries()
returns table (nearby_remaining integer, statement_scan_remaining integer)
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
           end::integer as statement_scan_remaining
      from (select auth.uid() as uid) me
      left join public.profiles pr
        on pr.id = me.uid
      left join public.free_action_usage fau
        on fau.user_id = me.uid
       and fau.action = 'nearby_free_lifetime'
     where me.uid is not null
$$;

revoke all on function public.get_free_tries() from public, anon;
grant execute on function public.get_free_tries() to authenticated;
