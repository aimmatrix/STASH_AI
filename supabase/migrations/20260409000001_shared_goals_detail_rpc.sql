-- ============================================================================
-- Migration: Shared Goals — Detail RPC
-- ============================================================================
--
-- Adds get_shared_goal_detail(p_goal_id UUID) — a SECURITY DEFINER RPC that
-- returns everything the shared goal detail screen needs in a single round trip:
--
--   goal          — core goal fields
--   contributors  — creator + joined members, each with a display name derived
--                   from auth.users (full_name meta → name meta → email prefix)
--   contributions — group contribution history (newest first), same display
--                   name resolution, filtered to contributions made AFTER
--                   goals.share_history_start_at (pre-share solo history hidden)
--   caller_is_creator — whether the calling user owns the goal
--   caller_id     — the caller's UUID (convenience for the client)
--
-- Why SECURITY DEFINER?
--   The profiles SELECT policy is "own row only", so the caller cannot query
--   other users' profiles directly. This function runs as the DB owner and
--   reads from auth.users (which stores email + raw_user_meta_data for all
--   auth providers) to resolve display names, then returns only the minimum
--   fields needed. It enforces membership itself before touching any data,
--   so the elevated privilege is fully contained.
--
-- Safe to re-run: CREATE OR REPLACE is idempotent.
-- ============================================================================

CREATE OR REPLACE FUNCTION get_shared_goal_detail(p_goal_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller            UUID := auth.uid();
    v_goal              goals%ROWTYPE;
    v_caller_is_creator BOOLEAN;
    v_is_member         BOOLEAN;
    v_contributors      JSONB;
    v_contributions     JSONB;
BEGIN

    -- ── A. Load goal ────────────────────────────────────────────────────────
    SELECT *
      INTO v_goal
      FROM goals
     WHERE id        = p_goal_id
       AND is_shared = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'goal_not_found');
    END IF;

    -- ── B. Authorisation check ──────────────────────────────────────────────
    v_caller_is_creator := (v_goal.user_id = v_caller);

    IF NOT v_caller_is_creator THEN
        SELECT EXISTS (
            SELECT 1
              FROM goal_contributors
             WHERE goal_id = p_goal_id
               AND user_id = v_caller
        ) INTO v_is_member;
    ELSE
        v_is_member := true;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('error', 'not_a_member');
    END IF;

    -- ── C. Build contributors list ──────────────────────────────────────────
    -- Creator row first (is_creator = true), then joined members ordered by
    -- joined_at ASC. Display name: full_name → name → email prefix (before @).
    SELECT jsonb_agg(
        jsonb_build_object(
            'user_id',      m.uid,
            'email',        u.email,
            'display_name', COALESCE(
                                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                                SPLIT_PART(u.email, '@', 1)
                            ),
            'is_creator',   (m.uid = v_goal.user_id),
            'joined_at',    m.joined_at
        )
        ORDER BY (m.uid = v_goal.user_id) DESC, m.joined_at ASC NULLS FIRST
    )
    INTO v_contributors
    FROM (
        -- Creator — joined_at is effectively goal.created_at
        SELECT v_goal.user_id        AS uid,
               v_goal.created_at    AS joined_at
        UNION ALL
        -- Joined contributors
        SELECT user_id, joined_at
          FROM goal_contributors
         WHERE goal_id = p_goal_id
    ) AS m(uid, joined_at)
    JOIN auth.users u ON u.id = m.uid;

    -- ── D. Build contribution history ───────────────────────────────────────
    -- Only contributions made on or after share_history_start_at (pre-share
    -- solo deposits are intentionally invisible to the group).
    SELECT jsonb_agg(
        jsonb_build_object(
            'id',             c.id,
            'contributor_id', c.contributor_id,
            'display_name',   COALESCE(
                                  NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                                  NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                                  SPLIT_PART(u.email, '@', 1)
                              ),
            'is_creator',     (c.contributor_id = v_goal.user_id),
            'amount',         c.amount,
            'note',           c.note,
            'created_at',     c.created_at
        )
        ORDER BY c.created_at DESC
    )
    INTO v_contributions
    FROM goal_contributions c
    JOIN auth.users u ON u.id = c.contributor_id
    WHERE c.goal_id    = p_goal_id
      AND c.created_at >= COALESCE(v_goal.share_history_start_at, v_goal.created_at);

    -- ── E. Return combined payload ──────────────────────────────────────────
    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id',                      v_goal.id,
            'user_id',                 v_goal.user_id,
            'name',                    v_goal.name,
            'emoji',                   v_goal.emoji,
            'target_amount',           v_goal.target_amount,
            'current_amount',          v_goal.current_amount,
            'invite_code',             v_goal.invite_code,
            'target_date',             v_goal.target_date,
            'created_at',              v_goal.created_at,
            'share_history_start_at',  v_goal.share_history_start_at
        ),
        'contributors',       COALESCE(v_contributors,  '[]'::JSONB),
        'contributions',      COALESCE(v_contributions, '[]'::JSONB),
        'caller_is_creator',  v_caller_is_creator,
        'caller_id',          v_caller
    );
END;
$$;

COMMENT ON FUNCTION get_shared_goal_detail(UUID) IS
    'Returns all data needed by the shared goal detail screen: '
    'goal fields, contributor list with display names from auth.users, '
    'contribution history filtered to post-share-start rows. '
    'Verifies the caller is the creator or a joined contributor before returning data. '
    'SECURITY DEFINER to read auth.users for display name resolution.';

GRANT EXECUTE ON FUNCTION get_shared_goal_detail(UUID) TO authenticated;
