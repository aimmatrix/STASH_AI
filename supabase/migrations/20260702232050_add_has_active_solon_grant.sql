-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260702232050; name add_has_active_solon_grant; statements array length 1, joined with newlines

CREATE OR REPLACE FUNCTION public.has_active_solon_grant(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_is_pro        boolean;
    v_period_end    timestamptz;
    v_created_at    timestamptz;
    v_used          boolean;
    v_used_at       timestamptz;
    v_now           timestamptz := now();
    v_signup_window constant interval := interval '7 days';
    v_grant_window  constant interval := interval '30 minutes';
BEGIN
    -- Read-only mirror of consume_solon_call's allow/block decision — never
    -- writes solon_free_call_used, so STT/TTS can check the grant on every
    -- turn (including the very first, before gemini-proxy has consumed the
    -- allowance for this call) without burning it themselves.
    IF p_user_id IS NULL THEN
        RETURN false;
    END IF;

    SELECT COALESCE(is_pro, false),
           subscription_current_period_end,
           created_at,
           COALESCE(solon_free_call_used, false),
           solon_free_call_used_at
      INTO v_is_pro, v_period_end, v_created_at, v_used, v_used_at
    FROM profiles
    WHERE id = p_user_id;

    IF NOT FOUND THEN
        RETURN false;
    END IF;

    IF v_is_pro AND (v_period_end IS NULL OR v_period_end > v_now) THEN
        RETURN true;
    END IF;

    IF v_created_at IS NULL OR v_created_at <= (v_now - v_signup_window) THEN
        RETURN false;
    END IF;

    IF NOT v_used THEN
        RETURN true;
    END IF;

    RETURN v_used_at IS NOT NULL AND v_used_at > (v_now - v_grant_window);
END;
$function$;

REVOKE ALL ON FUNCTION public.has_active_solon_grant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_active_solon_grant(uuid) TO service_role;
