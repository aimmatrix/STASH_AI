-- Allow '.' in usernames alongside letters, numbers, and underscores.
-- Instagram-style: 3–20 chars, must start and end with a letter/number/
-- underscore, and consecutive periods ('..') are rejected.
--
-- Existing usernames already satisfy the new CHECK (it is a superset of
-- ^[A-Za-z0-9_]{3,20}$), so no backfill is required.
--
-- Brand handles that were previously impossible because of the no-dot rule
-- stay reserved out-of-band (nickname blocklist), not in this file.

CREATE OR REPLACE FUNCTION public.username_matches_format(p_username text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT p_username ~ '^[A-Za-z0-9_][A-Za-z0-9_.]{1,18}[A-Za-z0-9_]$'
       AND p_username !~ '\.\.';
$$;

REVOKE ALL ON FUNCTION public.username_matches_format(text) FROM PUBLIC;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_username_format;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_username_format CHECK (
        username IS NULL OR public.username_matches_format(username::text)
    );

-- ============================================================================
-- check_username_available
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_username_available(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('available', false, 'reason', 'unauthenticated');
    END IF;

    IF NOT public.username_matches_format(v_clean) THEN
        RETURN jsonb_build_object('available', false, 'reason', 'invalid');
    END IF;

    IF EXISTS (SELECT 1 FROM username_reserved WHERE name = v_clean::citext) THEN
        RETURN jsonb_build_object('available', false, 'reason', 'reserved');
    END IF;

    IF EXISTS (
        SELECT 1 FROM profiles
         WHERE username = v_clean::citext
           AND id <> v_caller
    ) THEN
        RETURN jsonb_build_object('available', false, 'reason', 'taken');
    END IF;

    RETURN jsonb_build_object('available', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_username_available(TEXT) TO authenticated;

-- ============================================================================
-- set_username
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_username(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
    v_existing TEXT;
    v_last_changed TIMESTAMPTZ;
    v_retry_after TIMESTAMPTZ;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message', 'Sign in first.');
    END IF;

    IF NOT public.username_matches_format(v_clean) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid', 'message', 'Use 3–20 letters, numbers, underscores, or periods.');
    END IF;

    IF EXISTS (SELECT 1 FROM username_reserved WHERE name = v_clean::citext) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'reserved', 'message', 'That name is reserved — pick another.');
    END IF;

    SELECT username, username_last_changed_at
      INTO v_existing, v_last_changed
      FROM profiles
     WHERE id = v_caller
     FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message', 'Profile not found.');
    END IF;

    IF v_existing IS NOT NULL AND v_existing::citext = v_clean::citext THEN
        RETURN jsonb_build_object('ok', true);
    END IF;

    IF v_last_changed IS NOT NULL AND v_last_changed + interval '7 days' > now() THEN
        v_retry_after := v_last_changed + interval '7 days';
        RETURN jsonb_build_object(
            'ok', false,
            'code', 'cooldown',
            'message', 'You can change your username again on ' || to_char(v_retry_after, 'Mon DD, YYYY') || '.',
            'retry_after', v_retry_after
        );
    END IF;

    BEGIN
        UPDATE profiles
           SET username = v_clean::citext,
               username_last_changed_at = CASE WHEN v_existing IS NULL THEN username_last_changed_at ELSE now() END
         WHERE id = v_caller;
    EXCEPTION WHEN unique_violation THEN
        RETURN jsonb_build_object('ok', false, 'code', 'taken', 'message', 'Already taken — try another.');
    END;

    RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_username(TEXT) TO authenticated;

-- ============================================================================
-- find_user_by_username (latest body from 20260605000001 + dotted format)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.find_user_by_username(p_username text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
    v_user RECORD;
    v_request_status TEXT;
    v_request_id UUID;
    v_is_outgoing BOOLEAN;
BEGIN
    IF v_caller IS NULL THEN RETURN jsonb_build_object('found', false, 'reason', 'unauthenticated'); END IF;
    IF NOT public.username_matches_format(v_clean) THEN RETURN jsonb_build_object('found', false, 'reason', 'invalid'); END IF;
    SELECT id, username, full_name, is_pro, is_verified INTO v_user FROM profiles WHERE username = v_clean::citext LIMIT 1;
    IF v_user.id IS NULL THEN RETURN jsonb_build_object('found', false, 'reason', 'not_found'); END IF;
    IF v_user.id = v_caller THEN RETURN jsonb_build_object('found', false, 'reason', 'self'); END IF;
    SELECT id, status, sender_id = v_caller INTO v_request_id, v_request_status, v_is_outgoing
      FROM friend_requests
     WHERE (sender_id = v_caller AND recipient_id = v_user.id) OR (sender_id = v_user.id AND recipient_id = v_caller)
     ORDER BY updated_at DESC LIMIT 1;
    RETURN jsonb_build_object('found', true,
        'user', jsonb_build_object(
            'id', v_user.id,
            'username', v_user.username,
            'full_name', v_user.full_name,
            'is_pro', COALESCE(v_user.is_pro, false),
            'is_verified', COALESCE(v_user.is_verified, false)
        ),
        'relationship', CASE
            WHEN v_request_status IS NULL THEN 'none'
            WHEN v_request_status = 'accepted' THEN 'friends'
            WHEN v_request_status = 'pending' AND v_is_outgoing THEN 'pending_sent'
            WHEN v_request_status = 'pending' AND NOT v_is_outgoing THEN 'pending_received'
            WHEN v_request_status = 'rejected' AND v_is_outgoing THEN 'rejected_sent'
            ELSE 'none' END,
        'request_id', v_request_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.find_user_by_username(TEXT) TO authenticated;

-- ============================================================================
-- send_friend_request
-- ============================================================================

CREATE OR REPLACE FUNCTION public.send_friend_request(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
    v_target_id UUID;
    v_existing_status TEXT;
    v_existing_id UUID;
    v_request_id UUID;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated');
    END IF;

    IF NOT public.username_matches_format(v_clean) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid_username');
    END IF;

    SELECT id INTO v_target_id
      FROM profiles
     WHERE username = v_clean::citext
     LIMIT 1;

    IF v_target_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;

    IF v_target_id = v_caller THEN
        RETURN jsonb_build_object('ok', false, 'code', 'self');
    END IF;

    SELECT id, status INTO v_existing_id, v_existing_status
      FROM friend_requests
     WHERE sender_id = v_target_id AND recipient_id = v_caller
     LIMIT 1
     FOR UPDATE;

    IF v_existing_status = 'pending' THEN
        UPDATE friend_requests
           SET status = 'accepted', updated_at = now()
         WHERE id = v_existing_id;
        RETURN jsonb_build_object('ok', true, 'request_id', v_existing_id, 'result', 'accepted_reciprocal');
    END IF;

    SELECT id, status INTO v_existing_id, v_existing_status
      FROM friend_requests
     WHERE sender_id = v_caller AND recipient_id = v_target_id
     LIMIT 1
     FOR UPDATE;

    IF v_existing_status = 'accepted' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'already_friends', 'request_id', v_existing_id);
    END IF;
    IF v_existing_status = 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'already_pending', 'request_id', v_existing_id);
    END IF;
    IF v_existing_status = 'rejected' THEN
        UPDATE friend_requests
           SET status = 'pending', updated_at = now()
         WHERE id = v_existing_id;
        RETURN jsonb_build_object('ok', true, 'request_id', v_existing_id, 'result', 'sent');
    END IF;

    INSERT INTO friend_requests (sender_id, recipient_id, status)
    VALUES (v_caller, v_target_id, 'pending')
    RETURNING id INTO v_request_id;

    RETURN jsonb_build_object('ok', true, 'request_id', v_request_id, 'result', 'sent');
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_friend_request(TEXT) TO authenticated;
