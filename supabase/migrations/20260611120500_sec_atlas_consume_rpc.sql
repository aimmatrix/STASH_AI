-- SECURITY (additive half of the atlas-quota fix): the free Atlas message cap is
-- tracked in profiles.atlas_messages_this_month / atlas_messages_reset_at, which
-- are in the client column-level UPDATE grant — so a free user could
-- `update profiles set atlas_messages_this_month = 0, atlas_messages_reset_at = ...`
-- to reset their own quota at will and get unlimited free AI.
--
-- This RPC makes the counter server-authoritative: it evaluates the rolling 24h
-- window, enforces the cap, and consumes one message — all as SECURITY DEFINER,
-- bound to auth.uid() (never a caller-supplied id). It is the single legitimate
-- write path. Additive and safe to apply now; the matching grant revocation
-- (20260611120700_*SHIP_WITH_CLIENT) must deploy WITH the pro-tier client that
-- calls this RPC instead of writing the columns directly.
CREATE OR REPLACE FUNCTION public.consume_atlas_message()
RETURNS TABLE(allowed boolean, used integer, msg_limit integer, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_uid    uuid := (SELECT auth.uid());
    v_is_pro boolean;
    v_count  integer;
    v_reset  timestamptz;
    v_now    timestamptz := now();
    v_limit  constant integer  := 5;
    v_window constant interval := interval '24 hours';
BEGIN
    IF v_uid IS NULL THEN
        RETURN QUERY SELECT false, 0, v_limit, NULL::timestamptz;
        RETURN;
    END IF;

    SELECT COALESCE(is_pro, false),
           COALESCE(atlas_messages_this_month, 0),
           atlas_messages_reset_at
      INTO v_is_pro, v_count, v_reset
    FROM profiles
    WHERE id = v_uid
    FOR UPDATE;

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
        WHERE id = v_uid;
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
    WHERE id = v_uid;
    RETURN QUERY SELECT true, v_count + 1, v_limit, v_reset;
END;
$function$;

REVOKE ALL ON FUNCTION public.consume_atlas_message() FROM public;
GRANT EXECUTE ON FUNCTION public.consume_atlas_message() TO authenticated;
