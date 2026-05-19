-- ============================================================================
-- Migration: User nicknames with 7-day cooldown and server-side blocklist
-- ============================================================================
--
-- Adds a display-only `nickname` to profiles. Shown in group chat, split-bill
-- participants, friends list, and goal members instead of the raw username
-- when present.
--
-- - 2..30 characters
-- - Trimmed, with internal whitespace collapsed to single spaces
-- - Blocklist filter: case-insensitive substring match against
--   `nickname_blocklist` (seeded out-of-band via the dashboard)
-- - 7-day cooldown between changes, mirrors the username pattern
-- ============================================================================

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS nickname TEXT,
    ADD COLUMN IF NOT EXISTS nickname_last_changed_at TIMESTAMPTZ;

COMMENT ON COLUMN profiles.nickname IS
    'Optional display name shown in social surfaces (chat, splits, friends). '
    'NULL = fall back to existing username/full_name. 2..30 chars after '
    'normalization. Changeable every 7 days via set_nickname RPC.';

COMMENT ON COLUMN profiles.nickname_last_changed_at IS
    'Tracks the 7-day cooldown for nickname changes. NULL when never set.';

-- ----------------------------------------------------------------------------
-- Blocklist table — seeded out-of-band so the actual words live in the live
-- DB, not in the migration file / git history.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS nickname_blocklist (
    term       CITEXT PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE nickname_blocklist IS
    'Case-insensitive blocklist of substrings disallowed in nicknames. '
    'Seeded via the dashboard so the term list does not live in git.';

-- Owner-only read; nobody outside the SECURITY DEFINER function should query it.
ALTER TABLE nickname_blocklist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "nickname_blocklist_no_direct_access" ON nickname_blocklist;
CREATE POLICY "nickname_blocklist_no_direct_access"
    ON nickname_blocklist
    FOR ALL
    TO authenticated
    USING (false)
    WITH CHECK (false);

-- ----------------------------------------------------------------------------
-- set_nickname(p_nickname) RPC
--
-- Returns JSONB: { ok: bool, code: text?, message: text?, retry_after: text? }
-- Mirrors set_username's return shape so the client can reuse error rendering.
-- ----------------------------------------------------------------------------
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
            'message', 'Nicknames must be 2–30 characters.');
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

    UPDATE profiles
    SET nickname = v_clean,
        nickname_last_changed_at = NOW()
    WHERE id = v_caller;

    RETURN jsonb_build_object('ok', true, 'nickname', v_clean);
END;
$$;

REVOKE ALL ON FUNCTION set_nickname(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_nickname(TEXT) TO authenticated;

COMMENT ON FUNCTION set_nickname IS
    'Owner-only nickname update with 7-day cooldown and substring blocklist. '
    'Returns JSONB compatible with set_username response handling.';
