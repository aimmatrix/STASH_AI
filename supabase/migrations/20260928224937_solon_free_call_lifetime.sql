-- APPLIED 2026-09-28 to prod (inilmwnucqhxdnznlidt) as 20260928224937 solon_free_call_lifetime, with whisper-stt + tts-stream redeployed. Staged on feat/free-tries-creator-tracking (U1).
-- Apply by NAME through MCP apply_migration (name: solon_free_call_lifetime),
-- never `supabase db push`. INDEPENDENT of 20260928224618_free_tries.sql:
-- either file can be applied, held or dropped without the other.
--
-- !! Apply TOGETHER with redeploying whisper-stt AND tts-stream carrying a
-- supabase/functions/_shared/auth.ts whose requireSolonVoiceAccess has NO
-- 7-day window (SOLON_SIGNUP_WINDOW_MS gone). Otherwise a free user older
-- than 7 days starts a call in gemini-proxy (consume_solon_call now allows it
-- and SPENDS their one free call) and then gets 402 from STT/TTS: a dead call
-- and a burned allowance. Order: redeploy whisper-stt + tts-stream first
-- (while this file is unapplied, the new auth.ts still gets the old DB's
-- 'window_expired' refusal, so nothing opens early), then apply this file
-- straight after. The window removal in _shared/auth.ts is ON HOLD pending an
-- owner decision (2026-09-28): do not apply this file until it lands.
-- The client's own 7-day check (lib/solonFreeCall.ts SOLON_FREE_WINDOW_DAYS)
-- changes in the same branch and reaches users only through an OTA. Until
-- then the app simply does not offer the call to older accounts.
--
-- Why: owner decision 2026-09-28. After the all-Pro promo ends on 1 Oct,
-- every free user gets ONE lifetime free try of each Pro action. For Solon:
--   * consume_solon_call keeps its one free call, but the 7-day signup window
--     is gone. The call is lifetime-once for an account of ANY age, existing
--     accounts included (owner accepted that). A NULL created_at no longer
--     blocks either. Pro branch, row lock, the 30-minute grant for the turns
--     of one call, signature, return type, SECURITY DEFINER, search_path and
--     every reason string are unchanged, except 'window_expired', which can no
--     longer be returned.
-- This is a LOOSENING: it can only turn a signup-window refusal into an allow.
-- Nothing else in the database changes. has_active_solon_grant is
-- deliberately left with its 7-day window because nothing calls it.
--
-- ── Pulled live, read-only, 2026-09-28 (project inilmwnucqhxdnznlidt) ────────
-- consume_solon_call: live definition quoted verbatim in the Rollback section
-- below. Grants follow 20260614000000_solon_free_call.sql: REVOKE ALL FROM
-- PUBLIC, anon, authenticated; GRANT EXECUTE TO service_role (re-stated
-- below; CREATE OR REPLACE keeps the ACL anyway).
--
-- ── Before applying: execute this file in PGlite (required, not optional) ──
-- The jest text guards cannot catch a syntax or plpgsql runtime error, and the
-- PGlite smoke in __tests__/solonFreeCallLifetimeMigration.test.ts is skipped
-- unless PGLITE_MODULE is set. REQUIRE_SQL_SMOKE=1 turns that skip into a
-- failure, so the run below cannot pass without actually executing the SQL:
--   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
--   REQUIRE_SQL_SMOKE=1 \
--   PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
--     npx jest __tests__/solonFreeCallLifetimeMigration.test.ts
--   # PASS = every test passed and 0 skipped. Do not apply on a skip.
--
-- ── Verify after applying (read-only) ──────────────────────────────────────
--   select version, name from supabase_migrations.schema_migrations
--    where name = 'solon_free_call_lifetime';
--   select position('window_expired' in pg_get_functiondef('public.consume_solon_call(uuid)'::regprocedure)) as w,
--          position('signup_window'  in pg_get_functiondef('public.consume_solon_call(uuid)'::regprocedure)) as s;
--   -- both 0
--   select p.oid::regprocedure::text, p.proacl::text from pg_proc p
--     join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and p.proname = 'consume_solon_call';
--   -- postgres + service_role only (no anon, no authenticated, no PUBLIC).
--
-- ── Rollback ────────────────────────────────────────────────────────────────
-- Restore consume_solon_call to the live definition pulled 2026-09-28 FIRST
-- (verbatim below; its ACL is kept by CREATE OR REPLACE), then redeploy
-- whisper-stt / tts-stream with the previous _shared/auth.ts if the window is
-- coming back there too. That order never leaves the DB allowing a call that
-- STT/TTS refuses. Accounts that spent their free call while the window was
-- off keep solon_free_call_used = true; no data change is needed.
--   CREATE OR REPLACE FUNCTION public.consume_solon_call(p_user_id uuid)
--    RETURNS TABLE(allowed boolean, reason text, is_free_call boolean)
--    LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
--   AS $function$
--   DECLARE
--       v_is_pro boolean; v_period_end timestamptz; v_created_at timestamptz; v_used boolean; v_used_at timestamptz;
--       v_now timestamptz := now(); v_within_window boolean;
--       v_signup_window constant interval := interval '7 days';
--       v_grant_window  constant interval := interval '30 minutes';
--   BEGIN
--       IF p_user_id IS NULL THEN RETURN QUERY SELECT false, 'no_user'::text, false; RETURN; END IF;
--       SELECT COALESCE(is_pro, false), subscription_current_period_end, created_at, COALESCE(solon_free_call_used, false), solon_free_call_used_at
--         INTO v_is_pro, v_period_end, v_created_at, v_used, v_used_at
--       FROM profiles WHERE id = p_user_id FOR UPDATE;
--       IF NOT FOUND THEN RETURN QUERY SELECT false, 'no_profile'::text, false; RETURN; END IF;
--       IF v_is_pro AND (v_period_end IS NULL OR v_period_end > v_now) THEN RETURN QUERY SELECT true, 'pro'::text, false; RETURN; END IF;
--       v_within_window := v_created_at IS NOT NULL AND v_created_at > (v_now - v_signup_window);
--       IF NOT v_within_window THEN RETURN QUERY SELECT false, 'window_expired'::text, false; RETURN; END IF;
--       IF NOT v_used THEN
--           UPDATE profiles SET solon_free_call_used = true, solon_free_call_used_at = v_now WHERE id = p_user_id;
--           RETURN QUERY SELECT true, 'free_call_started'::text, true; RETURN;
--       END IF;
--       IF v_used_at IS NOT NULL AND v_used_at > (v_now - v_grant_window) THEN RETURN QUERY SELECT true, 'free_call_active'::text, true; RETURN; END IF;
--       RETURN QUERY SELECT false, 'free_call_spent'::text, false;
--   END;
--   $function$

-- 1. Solon: one free call per account, lifetime, any account age.
--    Returns (allowed, reason, is_free_call). Pro → unlimited, no writes. Free
--    → consume the one call on first use; later turns of THAT call pass for 30
--    minutes anchored to the first use (not re-stamped, so it can't be
--    extended). Called by gemini-proxy / _shared/auth.ts as service_role only.
CREATE OR REPLACE FUNCTION public.consume_solon_call(p_user_id uuid)
RETURNS TABLE(allowed boolean, reason text, is_free_call boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_is_pro        boolean;
    v_period_end    timestamptz;
    v_used          boolean;
    v_used_at       timestamptz;
    v_now           timestamptz := now();
    v_grant_window  constant interval := interval '30 minutes';
BEGIN
    IF p_user_id IS NULL THEN
        RETURN QUERY SELECT false, 'no_user'::text, false;
        RETURN;
    END IF;

    SELECT COALESCE(is_pro, false),
           subscription_current_period_end,
           COALESCE(solon_free_call_used, false),
           solon_free_call_used_at
      INTO v_is_pro, v_period_end, v_used, v_used_at
    FROM profiles
    WHERE id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'no_profile'::text, false;
        RETURN;
    END IF;

    -- Pro (honouring period end, like the rest of the entitlement stack) →
    -- unlimited voice, no consumption.
    IF v_is_pro AND (v_period_end IS NULL OR v_period_end > v_now) THEN
        RETURN QUERY SELECT true, 'pro'::text, false;
        RETURN;
    END IF;

    -- First claim → consume atomically and start the single-call grant.
    IF NOT v_used THEN
        UPDATE profiles
           SET solon_free_call_used    = true,
               solon_free_call_used_at = v_now
         WHERE id = p_user_id;
        RETURN QUERY SELECT true, 'free_call_started'::text, true;
        RETURN;
    END IF;

    -- Already claimed: allow the in-progress call's remaining turns for the
    -- bounded grant. Once it lapses, the one free call is spent.
    IF v_used_at IS NOT NULL AND v_used_at > (v_now - v_grant_window) THEN
        RETURN QUERY SELECT true, 'free_call_active'::text, true;
        RETURN;
    END IF;

    RETURN QUERY SELECT false, 'free_call_spent'::text, false;
END;
$$;

-- Only the server (service_role) may consume: p_user_id is a parameter, so a
-- direct client caller could burn another user's call.
REVOKE ALL ON FUNCTION public.consume_solon_call(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.consume_solon_call(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_solon_call(uuid) TO service_role;
