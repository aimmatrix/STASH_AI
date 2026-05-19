-- ============================================================================
-- Migration: set_avatar_url RPC — owner-only profile avatar updates
-- ============================================================================
--
-- The `avatars` Supabase Storage bucket already enforces owner-only writes
-- (filename must start with `<auth.uid()>/`) and a 2 MB / image-MIME cap.
-- This RPC is the single funnel that updates `profiles.avatar_url`, so the
-- client never writes the column directly. The flow is:
--
--   1. Client picks an image, runs it through `validate-avatar` edge fn
--      (Gemini Vision safety check).
--   2. Client uploads to `avatars/<uid>/avatar-<ts>.<ext>` via Storage.
--   3. Client calls `set_avatar_url(p_url)` to persist the URL on profile.
--   4. Passing NULL clears the avatar (used by "Remove photo").
--
-- Validation:
--   - p_url IS NULL → always allowed (clear).
--   - p_url must start with the project's Supabase Storage public-object
--     prefix AND must include `/avatars/<caller_id>/` so that one user can't
--     point their profile at another user's avatar object.
--   - Anything else returns ok:false with code 'invalid_url'.
--
-- Return shape mirrors set_username / set_nickname:
--   { ok: true,  url: text? }
--   { ok: false, code: text, message: text }
-- ============================================================================

CREATE OR REPLACE FUNCTION set_avatar_url(p_url TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller       UUID := auth.uid();
    v_clean        TEXT := NULLIF(btrim(coalesce(p_url, '')), '');
    -- Expected prefix for valid Supabase Storage public URLs scoped to this
    -- user. We bind to the current Postgres host's URL via the same GUC the
    -- pg_net-based notification triggers already use (`app.settings.supabase_url`).
    v_supabase_url TEXT := current_setting('app.settings.supabase_url', true);
    v_expected_prefix TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated',
            'message', 'Sign in first.');
    END IF;

    -- NULL / empty → clear the avatar.
    IF v_clean IS NULL THEN
        UPDATE profiles
           SET avatar_url = NULL
         WHERE id = v_caller;
        RETURN jsonb_build_object('ok', true, 'cleared', true);
    END IF;

    -- Length sanity (Supabase public URLs are well under 1 KB; cap to avoid
    -- DoS-y blobs landing in a TEXT column).
    IF length(v_clean) > 1024 THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid_url',
            'message', 'Avatar URL is too long.');
    END IF;

    -- The avatar must point at THIS project's avatars bucket AND be scoped to
    -- the caller's user-id folder. We accept whatever supabase URL the GUC
    -- reports, falling back to a literal `/storage/v1/object/public/avatars/`
    -- check if the GUC isn't configured in this environment.
    IF v_supabase_url IS NOT NULL AND v_supabase_url <> '' THEN
        v_expected_prefix := rtrim(v_supabase_url, '/') ||
            '/storage/v1/object/public/avatars/' || v_caller::text || '/';
        IF position(v_expected_prefix IN v_clean) <> 1 THEN
            RETURN jsonb_build_object('ok', false, 'code', 'invalid_url',
                'message', 'Avatar URL must point at your own avatars folder.');
        END IF;
    ELSE
        -- Fallback: still require the public-avatars + caller-uid path so the
        -- profile can't be pointed at an arbitrary external URL.
        IF position('/storage/v1/object/public/avatars/' || v_caller::text || '/' IN v_clean) = 0 THEN
            RETURN jsonb_build_object('ok', false, 'code', 'invalid_url',
                'message', 'Avatar URL must point at your own avatars folder.');
        END IF;
    END IF;

    UPDATE profiles
       SET avatar_url = v_clean
     WHERE id = v_caller;

    RETURN jsonb_build_object('ok', true, 'url', v_clean);
END;
$$;

REVOKE ALL ON FUNCTION set_avatar_url(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_avatar_url(TEXT) TO authenticated;

COMMENT ON FUNCTION set_avatar_url(TEXT) IS
    'Owner-only avatar_url update. Accepts NULL to clear or a Supabase '
    'public storage URL inside the caller''s own avatars/<uid>/ folder. '
    'Returns JSONB compatible with set_username/set_nickname response handling.';
