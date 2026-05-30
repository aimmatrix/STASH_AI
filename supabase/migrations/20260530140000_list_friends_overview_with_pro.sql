-- ============================================================================
-- list_friends_overview — add is_pro (Pro badge) AND restore avatar_url.
-- ============================================================================
-- Two things in one authoritative redefinition:
--   1. Surface profiles.is_pro on every friend / pending row so the friends UI
--      can render the gold Pro badge next to a friend's name. SECURITY DEFINER
--      bypasses the owner-only profiles RLS, so we expose ONLY the boolean
--      is_pro — never subscription_status / period_end / stripe ids / email.
--   2. Restore avatar_url, which a prior redefinition
--      (20260516131540_list_friends_overview_with_nickname.sql) accidentally
--      dropped even though the TS FriendRow type + friends list still read it —
--      so friend avatars regressed to initials. This brings nickname AND
--      avatar_url AND is_pro together so all three ship from one definition.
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

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', other.id,
            'username', other.username,
            'full_name', other.full_name,
            'nickname', other.nickname,
            'avatar_url', other.avatar_url,
            'is_pro', COALESCE(other.is_pro, false)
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

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', sender.id,
            'username', sender.username,
            'full_name', sender.full_name,
            'nickname', sender.nickname,
            'avatar_url', sender.avatar_url,
            'is_pro', COALESCE(sender.is_pro, false),
            'created_at', fr.created_at
        )
        ORDER BY fr.created_at DESC
    ), '[]'::jsonb)
      INTO v_incoming
      FROM friend_requests fr
      JOIN profiles sender ON sender.id = fr.sender_id
     WHERE fr.status = 'pending' AND fr.recipient_id = v_caller;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'request_id', fr.id,
            'user_id', recipient.id,
            'username', recipient.username,
            'full_name', recipient.full_name,
            'nickname', recipient.nickname,
            'avatar_url', recipient.avatar_url,
            'is_pro', COALESCE(recipient.is_pro, false),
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
