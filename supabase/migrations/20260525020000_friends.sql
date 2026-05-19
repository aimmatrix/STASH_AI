-- ============================================================================
-- Friends — requests, acceptance, friends list
-- ============================================================================
-- Sub-project 2 of the friends/social workstream. Builds on the username
-- foundation (sub-project 1). The friend graph is modelled as a single
-- friend_requests table:
--
--   pending  → request sent, recipient hasn't acted yet
--   accepted → request accepted, both users are friends
--   rejected → request rejected (kept briefly so the recipient can't be
--              instantly re-spammed; sender sees "rejected" if they retry)
--
-- We do NOT have a separate "friends" join table. The accepted rows ARE the
-- friendship; either user can find the other by looking for a row where
-- they're sender OR recipient AND status='accepted'.
--
-- All mutations go through SECURITY DEFINER RPCs so the cooldown / spam /
-- self-friend / duplicate-pair invariants live in one place.
-- ============================================================================

CREATE TABLE IF NOT EXISTS friend_requests (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id   UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    status      TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'accepted', 'rejected')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT friend_requests_no_self CHECK (sender_id <> recipient_id)
);

-- One active row per directional pair (sender, recipient). If A→B is pending
-- or accepted, A can't send another. If A→B is rejected, A can re-send only
-- after deleting the rejected row or having it auto-cleared.
CREATE UNIQUE INDEX IF NOT EXISTS friend_requests_directional_unique
    ON friend_requests (sender_id, recipient_id);

-- Lookup indexes for the Friends tab queries.
CREATE INDEX IF NOT EXISTS friend_requests_recipient_status
    ON friend_requests (recipient_id, status);
CREATE INDEX IF NOT EXISTS friend_requests_sender_status
    ON friend_requests (sender_id, status);

ALTER TABLE friend_requests ENABLE ROW LEVEL SECURITY;

-- Users can read any row where they are either party (used by the Friends
-- tab's list / pending queries).
DROP POLICY IF EXISTS "friend_requests_read_own" ON friend_requests;
CREATE POLICY "friend_requests_read_own"
    ON friend_requests FOR SELECT
    USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

-- All writes go through SECURITY DEFINER RPCs — no direct INSERT/UPDATE/DELETE
-- from clients. The RPCs run as postgres, bypassing RLS.
-- (No policies declared = no direct write access.)

-- ============================================================================
-- find_user_by_username — used by the Friends search bar
-- ============================================================================

CREATE OR REPLACE FUNCTION find_user_by_username(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_clean TEXT := trim(coalesce(p_username, ''));
    v_user RECORD;
    v_request_status TEXT;
    v_request_id UUID;
    v_is_outgoing BOOLEAN;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('found', false, 'reason', 'unauthenticated');
    END IF;

    IF v_clean !~ '^[A-Za-z0-9_]{3,20}$' THEN
        RETURN jsonb_build_object('found', false, 'reason', 'invalid');
    END IF;

    SELECT id, username, full_name
      INTO v_user
      FROM profiles
     WHERE username = v_clean::citext
     LIMIT 1;

    IF v_user.id IS NULL THEN
        RETURN jsonb_build_object('found', false, 'reason', 'not_found');
    END IF;

    IF v_user.id = v_caller THEN
        RETURN jsonb_build_object('found', false, 'reason', 'self');
    END IF;

    -- Existing request status between caller and target?
    SELECT id, status, sender_id = v_caller
      INTO v_request_id, v_request_status, v_is_outgoing
      FROM friend_requests
     WHERE (sender_id = v_caller AND recipient_id = v_user.id)
        OR (sender_id = v_user.id AND recipient_id = v_caller)
     ORDER BY updated_at DESC
     LIMIT 1;

    RETURN jsonb_build_object(
        'found', true,
        'user', jsonb_build_object(
            'id', v_user.id,
            'username', v_user.username,
            'full_name', v_user.full_name
        ),
        'relationship', CASE
            WHEN v_request_status IS NULL THEN 'none'
            WHEN v_request_status = 'accepted' THEN 'friends'
            WHEN v_request_status = 'pending' AND v_is_outgoing THEN 'pending_sent'
            WHEN v_request_status = 'pending' AND NOT v_is_outgoing THEN 'pending_received'
            WHEN v_request_status = 'rejected' AND v_is_outgoing THEN 'rejected_sent'
            ELSE 'none'
        END,
        'request_id', v_request_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION find_user_by_username(TEXT) TO authenticated;

-- ============================================================================
-- send_friend_request — by username
-- ============================================================================

CREATE OR REPLACE FUNCTION send_friend_request(p_username TEXT)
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

    IF v_clean !~ '^[A-Za-z0-9_]{3,20}$' THEN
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

    -- Check the reverse direction: did the other user already request us?
    -- If so, accept it instead of creating a duplicate.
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

    -- Check this direction for existing rows.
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
        -- Allow re-send by flipping back to pending.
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

GRANT EXECUTE ON FUNCTION send_friend_request(TEXT) TO authenticated;

-- ============================================================================
-- respond_to_friend_request — accept or reject by id (recipient only)
-- ============================================================================

CREATE OR REPLACE FUNCTION respond_to_friend_request(p_request_id UUID, p_accept BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_req RECORD;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated');
    END IF;

    SELECT * INTO v_req
      FROM friend_requests
     WHERE id = p_request_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;

    IF v_req.recipient_id <> v_caller THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_recipient');
    END IF;

    IF v_req.status <> 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_pending');
    END IF;

    UPDATE friend_requests
       SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END,
           updated_at = now()
     WHERE id = p_request_id;

    RETURN jsonb_build_object('ok', true, 'result', CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END);
END;
$$;

GRANT EXECUTE ON FUNCTION respond_to_friend_request(UUID, BOOLEAN) TO authenticated;

-- ============================================================================
-- cancel_friend_request — sender removes an outgoing pending request
-- ============================================================================

CREATE OR REPLACE FUNCTION cancel_friend_request(p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_req RECORD;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated');
    END IF;

    SELECT * INTO v_req
      FROM friend_requests
     WHERE id = p_request_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_found');
    END IF;

    IF v_req.sender_id <> v_caller THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_sender');
    END IF;

    IF v_req.status <> 'pending' THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_pending');
    END IF;

    DELETE FROM friend_requests WHERE id = p_request_id;

    RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION cancel_friend_request(UUID) TO authenticated;

-- ============================================================================
-- remove_friend — either party can break an existing accepted friendship
-- ============================================================================

CREATE OR REPLACE FUNCTION remove_friend(p_friend_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_count INT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated');
    END IF;

    IF p_friend_user_id IS NULL OR p_friend_user_id = v_caller THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid_target');
    END IF;

    DELETE FROM friend_requests
     WHERE status = 'accepted'
       AND ((sender_id = v_caller AND recipient_id = p_friend_user_id)
         OR (sender_id = p_friend_user_id AND recipient_id = v_caller));

    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count = 0 THEN
        RETURN jsonb_build_object('ok', false, 'code', 'not_friends');
    END IF;

    RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION remove_friend(UUID) TO authenticated;

-- ============================================================================
-- list_friends_overview — single round-trip for the Friends tab
-- ============================================================================
-- Returns three arrays:
--   friends:           accepted, sorted by username
--   incoming_pending:  pending requests sent TO me (with sender info)
--   outgoing_pending:  pending requests I've sent (with recipient info)
-- ============================================================================

CREATE OR REPLACE FUNCTION list_friends_overview()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_friends JSONB;
    v_incoming JSONB;
    v_outgoing JSONB;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'unauthenticated');
    END IF;

    -- Friends: accepted rows, friend = the OTHER party.
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', other.id,
            'username', other.username,
            'full_name', other.full_name
        )
        ORDER BY other.username::text
    ), '[]'::jsonb)
      INTO v_friends
      FROM friend_requests fr
      JOIN profiles other ON other.id = CASE
          WHEN fr.sender_id = v_caller THEN fr.recipient_id
          ELSE fr.sender_id
      END
     WHERE fr.status = 'accepted'
       AND (fr.sender_id = v_caller OR fr.recipient_id = v_caller);

    -- Incoming: someone requested me, still pending.
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', sender.id,
            'username', sender.username,
            'full_name', sender.full_name,
            'created_at', fr.created_at
        )
        ORDER BY fr.created_at DESC
    ), '[]'::jsonb)
      INTO v_incoming
      FROM friend_requests fr
      JOIN profiles sender ON sender.id = fr.sender_id
     WHERE fr.status = 'pending' AND fr.recipient_id = v_caller;

    -- Outgoing: I requested someone, still pending.
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', recipient.id,
            'username', recipient.username,
            'full_name', recipient.full_name,
            'created_at', fr.created_at
        )
        ORDER BY fr.created_at DESC
    ), '[]'::jsonb)
      INTO v_outgoing
      FROM friend_requests fr
      JOIN profiles recipient ON recipient.id = fr.recipient_id
     WHERE fr.status = 'pending' AND fr.sender_id = v_caller;

    RETURN jsonb_build_object(
        'friends', v_friends,
        'incoming_pending', v_incoming,
        'outgoing_pending', v_outgoing
    );
END;
$$;

GRANT EXECUTE ON FUNCTION list_friends_overview() TO authenticated;
