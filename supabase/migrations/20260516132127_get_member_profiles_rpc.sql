-- ============================================================================
-- get_member_profiles(p_user_ids) — fetch safe public display fields for
-- users the caller shares a social context with (goal members, accepted
-- friends, or split-bill participants).
--
-- Returns ONLY: id, nickname, username, avatar_url.
-- Deliberately excludes full_name to avoid leaking legal names — users who
-- want to be addressed by their real name set it as their nickname.
-- ============================================================================

CREATE OR REPLACE FUNCTION get_member_profiles(p_user_ids UUID[])
RETURNS TABLE (
    id         UUID,
    nickname   TEXT,
    username   TEXT,
    avatar_url TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
BEGIN
    IF v_caller IS NULL OR p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
        RETURN;
    END IF;

    -- The caller can always see their own row.
    -- For everyone else, they must share at least one of:
    --   1. Membership in the same goal (goal_contributors)
    --   2. Co-ownership of a goal (goals.user_id)
    --   3. Accepted friend relationship
    --   4. Participation in the same split_bill
    RETURN QUERY
    SELECT p.id, p.nickname, p.username, p.avatar_url
    FROM profiles p
    WHERE p.id = ANY(p_user_ids)
      AND (
          p.id = v_caller
          OR EXISTS (
              -- Share a goal as contributors
              SELECT 1
              FROM goal_contributors gc1
              JOIN goal_contributors gc2 ON gc2.goal_id = gc1.goal_id
              WHERE gc1.user_id = v_caller AND gc2.user_id = p.id
          )
          OR EXISTS (
              -- Caller owns a goal that target user contributes to
              SELECT 1 FROM goals g
              JOIN goal_contributors gc ON gc.goal_id = g.id
              WHERE g.user_id = v_caller AND gc.user_id = p.id
          )
          OR EXISTS (
              -- Target owns a goal the caller contributes to
              SELECT 1 FROM goals g
              JOIN goal_contributors gc ON gc.goal_id = g.id
              WHERE g.user_id = p.id AND gc.user_id = v_caller
          )
          OR EXISTS (
              -- Accepted friendship in either direction
              SELECT 1 FROM friend_requests fr
              WHERE fr.status = 'accepted'
                AND (
                    (fr.sender_id = v_caller AND fr.recipient_id = p.id)
                    OR (fr.sender_id = p.id AND fr.recipient_id = v_caller)
                )
          )
          OR EXISTS (
              -- Both in the same split_bill (either as creator or participant)
              SELECT 1 FROM split_bill_participants sp1
              JOIN split_bill_participants sp2 ON sp2.split_bill_id = sp1.split_bill_id
              WHERE sp1.user_id = v_caller AND sp2.user_id = p.id
          )
      );
END;
$$;

REVOKE ALL ON FUNCTION get_member_profiles(UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_member_profiles(UUID[]) TO authenticated;

COMMENT ON FUNCTION get_member_profiles IS
    'Safe public-fields fetch (id, nickname, username, avatar_url) for users '
    'the caller shares a social context with. Excludes full_name. '
    'Bypasses profiles RLS deliberately for legitimate cross-user display.';