-- ============================================================================
-- Migration: the FIRST nickname does not start the 7-day cooldown
-- ============================================================================
--
-- NOT APPLIED by the branch that adds it. Staged for the owner to apply by
-- name; the app works with or without it.
--
-- Why: onboarding now offers an optional "What should we call you?" that is
-- written through set_nickname right after sign-up. The live function stamps
-- nickname_last_changed_at = NOW() on the very first set, so a typo made
-- during sign-up would lock the name for a week. The live set_username does
-- not stamp the first set; this makes set_nickname match it.
--
-- Only the final UPDATE changes: the cooldown timestamp stays NULL when the
-- profile had no nickname and no earlier change (v_existing IS NULL AND
-- v_last_changed IS NULL). Every later change, and every change that follows
-- a clear, still stamps NOW() exactly as before. Validation, blocklist,
-- cooldown check, return shapes, SECURITY DEFINER and grants are identical to
-- the live definition (which differs from 20260516000010 only by the ASCII
-- hyphen in the length message).
--
-- Client behaviour with or without this migration: unchanged. Before it, a
-- new user's first set simply starts a cooldown, which the UI already
-- explains in Personal details.
--
-- Rollback: re-run the previous definition (20260516000010_nickname.sql with
-- the ASCII hyphen) - CREATE OR REPLACE restores it.
-- ============================================================================

CREATE OR REPLACE FUNCTION set_nickname(p_nickname TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    -- Trim outer whitespace and collapse internal runs to single spaces.
    v_clean  TEXT := regexp_replace(btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
    v_existing TEXT;
    v_last_changed TIMESTAMPTZ;
    v_retry_after TIMESTAMPTZ;
    v_hit  CITEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message', 'Sign in first.');
    END IF;

    -- Allow empty string to mean "clear my nickname".
    IF v_clean = '' THEN
        UPDATE profiles
        SET nickname = NULL,
            nickname_last_changed_at = NOW()
        WHERE id = v_caller;
        RETURN jsonb_build_object('ok', true, 'cleared', true);
    END IF;

    IF length(v_clean) < 2 OR length(v_clean) > 30 THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid_length',
            'message', 'Nicknames must be 2-30 characters.');
    END IF;

    -- Disallow control chars / newlines / leading-trailing punctuation.
    IF v_clean ~ '[\x00-\x1F]' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid_chars',
            'message', 'No control characters in your nickname.');
    END IF;

    -- Blocklist check: any term in nickname_blocklist that appears as a
    -- case-insensitive substring of the nickname disqualifies it.
    SELECT term INTO v_hit
    FROM nickname_blocklist
    WHERE v_clean ILIKE '%' || term::text || '%'
    LIMIT 1;

    IF v_hit IS NOT NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'inappropriate',
            'message', 'Please pick a different nickname.');
    END IF;

    -- 7-day cooldown check.
    SELECT nickname, nickname_last_changed_at
      INTO v_existing, v_last_changed
      FROM profiles
     WHERE id = v_caller
     FOR UPDATE;

    -- Same nickname? No-op success (no cooldown burn).
    IF v_existing IS NOT NULL AND v_existing = v_clean THEN
        RETURN jsonb_build_object('ok', true, 'unchanged', true);
    END IF;

    IF v_last_changed IS NOT NULL THEN
        v_retry_after := v_last_changed + INTERVAL '7 days';
        IF v_retry_after > NOW() THEN
            RETURN jsonb_build_object(
                'ok', false,
                'code', 'cooldown',
                'message', 'You can change your nickname again on ' ||
                    to_char(v_retry_after, 'FMMonth FMDD, YYYY') || '.',
                'retry_after', to_char(v_retry_after AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
            );
        END IF;
    END IF;

    -- The first-ever set (no nickname, no earlier change) leaves the cooldown
    -- unstamped, mirroring set_username; every later change stamps NOW().
    UPDATE profiles
    SET nickname = v_clean,
        nickname_last_changed_at = CASE
            WHEN v_existing IS NULL AND v_last_changed IS NULL THEN NULL
            ELSE NOW()
        END
    WHERE id = v_caller;

    RETURN jsonb_build_object('ok', true, 'nickname', v_clean);
END;
$$;

REVOKE ALL ON FUNCTION set_nickname(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_nickname(TEXT) TO authenticated;

COMMENT ON FUNCTION set_nickname IS
    'Owner-only nickname update with 7-day cooldown (not started by the first set) and substring blocklist. '
    'Returns JSONB compatible with set_username response handling.';
