-- 20260614000000_solon_free_call.sql
--
-- GROWTH PLAN #7 — give every NEW user ONE free Solon (AI voice call) in their
-- first 7 days, so the headline differentiator is no longer 100% Pro-locked.
--
-- Solon access is decided SERVER-SIDE: created_at is authoritative (never trust
-- client time). A free user may place exactly one Solon call within 7 days of
-- signup; Pro users are unlimited. consume_solon_call() is the single
-- authoritative consumer — the gemini-proxy edge function calls it per voice
-- turn. It is idempotent within a short grant window so the many turns of one
-- call don't each burn the allowance, while a SECOND call (after the grant
-- lapses) is blocked.
--
-- ⚠️ SERVER-COUPLED: the gemini-proxy Solon gate that calls this RPC must ship
-- WITH the pro-tier client that exposes the free-call button. This migration is
-- additive + inert until that pair lands (nothing calls the RPC before then),
-- so it is safe to apply ahead.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.consume_solon_call(uuid);
--   ALTER TABLE public.profiles
--     DROP COLUMN IF EXISTS solon_free_call_used,
--     DROP COLUMN IF EXISTS solon_free_call_used_at;
--   (and restore guard_profile_entitlement_columns to its prior column list)

-- 1. Server-only entitlement columns. No client UPDATE grant is added (profiles
--    has column-level grants and no table-level UPDATE grant), and the guard
--    trigger below neutralises any client write — so these are server-owned.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS solon_free_call_used    boolean     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS solon_free_call_used_at timestamptz;

-- 2. Extend the entitlement guard so a tampered client write to the new columns
--    is silently reverted (defense-in-depth alongside the withheld grant). The
--    consume_solon_call() RPC is SECURITY DEFINER owned by postgres, so
--    current_user is 'postgres' inside it and this guard does not touch its
--    writes. (Mirrors 20260610000000_secure_subscription_columns.sql.)
CREATE OR REPLACE FUNCTION public.guard_profile_entitlement_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.is_pro                          := OLD.is_pro;
    NEW.subscription_status             := OLD.subscription_status;
    NEW.subscription_current_period_end := OLD.subscription_current_period_end;
    NEW.subscription_tier               := OLD.subscription_tier;
    NEW.subscription_expires_at         := OLD.subscription_expires_at;
    NEW.solon_free_call_used            := OLD.solon_free_call_used;
    NEW.solon_free_call_used_at         := OLD.solon_free_call_used_at;
  END IF;
  RETURN NEW;
END;
$$;

-- 3. The gate. Returns (allowed, reason, is_free_call). Pro → unlimited, no
--    writes. Free within 7 days of signup → consume the one free call on first
--    use; subsequent turns of THAT call pass via a 30-minute grant anchored to
--    the first use (so a multi-turn call isn't rejected after turn 1, but a new
--    call cannot be started once the grant lapses). FAILS CLOSED only on an
--    explicit spent/expired verdict — callers (gemini-proxy) fail OPEN on any
--    infra error so a hiccup never blocks a legitimate call.
CREATE OR REPLACE FUNCTION public.consume_solon_call(p_user_id uuid)
RETURNS TABLE(allowed boolean, reason text, is_free_call boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_is_pro        boolean;
    v_period_end    timestamptz;
    v_created_at    timestamptz;
    v_used          boolean;
    v_used_at       timestamptz;
    v_now           timestamptz := now();
    v_within_window boolean;
    v_signup_window constant interval := interval '7 days';
    v_grant_window  constant interval := interval '30 minutes';
BEGIN
    IF p_user_id IS NULL THEN
        RETURN QUERY SELECT false, 'no_user'::text, false;
        RETURN;
    END IF;

    SELECT COALESCE(is_pro, false),
           subscription_current_period_end,
           created_at,
           COALESCE(solon_free_call_used, false),
           solon_free_call_used_at
      INTO v_is_pro, v_period_end, v_created_at, v_used, v_used_at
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

    -- Free tier: must be within the signup window. A NULL created_at is treated
    -- as outside the window (conservative — never hand out a call we can't date).
    v_within_window := v_created_at IS NOT NULL AND v_created_at > (v_now - v_signup_window);
    IF NOT v_within_window THEN
        RETURN QUERY SELECT false, 'window_expired'::text, false;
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

    -- Already claimed: allow the in-progress call's remaining turns for a bounded
    -- window anchored to the first claim (not re-stamped, so it can't be
    -- extended). Once it lapses, the one free call is spent.
    IF v_used_at IS NOT NULL AND v_used_at > (v_now - v_grant_window) THEN
        RETURN QUERY SELECT true, 'free_call_active'::text, true;
        RETURN;
    END IF;

    RETURN QUERY SELECT false, 'free_call_spent'::text, false;
END;
$$;

-- Only the server (service_role) may consume — never the client directly, since
-- p_user_id is a parameter and a direct caller could grief another user's
-- allowance. Mirrors consume_atlas_message's grant set (postgres + service_role).
REVOKE ALL ON FUNCTION public.consume_solon_call(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.consume_solon_call(uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_solon_call(uuid) TO service_role;
