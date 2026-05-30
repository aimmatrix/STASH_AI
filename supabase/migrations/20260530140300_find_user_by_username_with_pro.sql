-- ============================================================================
-- find_user_by_username — add is_pro so the add-friend card can show the badge.
-- ============================================================================
-- Rebuilt from the LIVE deployed definition. We add ONLY the boolean is_pro to
-- the returned user object (display fields are left exactly as deployed).
-- SECURITY DEFINER bypasses profiles RLS; only the is_pro boolean is added.
-- ============================================================================
CREATE OR REPLACE FUNCTION find_user_by_username(p_username TEXT)
RETURNS JSONB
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
    IF v_clean !~ '^[A-Za-z0-9_]{3,20}$' THEN RETURN jsonb_build_object('found', false, 'reason', 'invalid'); END IF;
    SELECT id, username, full_name, is_pro INTO v_user FROM profiles WHERE username = v_clean::citext LIMIT 1;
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
            'is_pro', COALESCE(v_user.is_pro, false)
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

GRANT EXECUTE ON FUNCTION find_user_by_username(TEXT) TO authenticated;
