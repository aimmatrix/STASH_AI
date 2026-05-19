-- ============================================================================
-- Migration: list_friends_overview returns avatar_url on every row
-- ============================================================================
--
-- The Friends tab (and reusing components like the friends search dropdown)
-- needs the avatar_url for each row so we can render the new
-- `<Avatar avatarUrl={...} username={...}/>` component without a second
-- round-trip per friend.
--
-- Re-defines `list_friends_overview()` to add `avatar_url` to all three
-- arrays (friends / incoming_pending / outgoing_pending). Signature and
-- return shape are otherwise identical to the previous version in
-- `20260525020000_friends.sql`.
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
            'full_name', other.full_name,
            'avatar_url', other.avatar_url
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
            'avatar_url', sender.avatar_url,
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
            'avatar_url', recipient.avatar_url,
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
