-- SECURITY: make the free-Atlas cap ENFORCED at the AI call site, not just
-- tamper-resistant on the counter. gemini-proxy (service_role) calls this before
-- serving a free atlas_chat / group_chat message; auth.uid() is NULL under
-- service_role, so the consumer must take an explicit p_user_id (the id
-- gemini-proxy already verified from the request JWT).
--
-- Supersedes the no-arg consume_atlas_message() from 20260611120500: the server
-- is now the single consumer, so the client no longer calls it (incrementAtlasCount
-- is a no-op). Restricted to service_role so a normal user can't consume/forge on
-- behalf of another id.
DROP FUNCTION IF EXISTS public.consume_atlas_message();

CREATE OR REPLACE FUNCTION public.consume_atlas_message(p_user_id uuid)
RETURNS TABLE(allowed boolean, used integer, msg_limit integer, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_is_pro boolean;
    v_count  integer;
    v_reset  timestamptz;
    v_now    timestamptz := now();
    v_limit  constant integer  := 5;
    v_window constant interval := interval '24 hours';
BEGIN
    IF p_user_id IS NULL THEN
        -- No identified user → fail OPEN (allow). gemini-proxy only reaches here
        -- for an already-authenticated caller; a NULL id means a caller bug, and
        -- we must never hard-block a legitimate user on our own error.
        RETURN QUERY SELECT true, 0, v_limit, NULL::timestamptz;
        RETURN;
    END IF;

    SELECT COALESCE(is_pro, false),
           COALESCE(atlas_messages_this_month, 0),
           atlas_messages_reset_at
      INTO v_is_pro, v_count, v_reset
    FROM profiles
    WHERE id = p_user_id
    FOR UPDATE;

    -- Unknown profile → fail open (don't block on our own lookup miss).
    IF NOT FOUND THEN
        RETURN QUERY SELECT true, 0, v_limit, NULL::timestamptz;
        RETURN;
    END IF;

    -- Pro = unlimited; never touch the counter.
    IF v_is_pro THEN
        RETURN QUERY SELECT true, 0, 2147483647, NULL::timestamptz;
        RETURN;
    END IF;

    -- New or expired window → start a fresh 24h window, consume 1.
    IF v_reset IS NULL OR v_now >= v_reset THEN
        UPDATE profiles
        SET atlas_messages_this_month = 1,
            atlas_messages_reset_at   = v_now + v_window
        WHERE id = p_user_id;
        RETURN QUERY SELECT true, 1, v_limit, v_now + v_window;
        RETURN;
    END IF;

    -- Active window, quota exhausted → deny, no increment.
    IF v_count >= v_limit THEN
        RETURN QUERY SELECT false, v_count, v_limit, v_reset;
        RETURN;
    END IF;

    -- Active window with room → consume 1.
    UPDATE profiles
    SET atlas_messages_this_month = v_count + 1
    WHERE id = p_user_id;
    RETURN QUERY SELECT true, v_count + 1, v_limit, v_reset;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_atlas_message(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_atlas_message(uuid) TO service_role;
