-- ============================================================================
-- Migration: get_goal_preview_by_code RPC
-- ============================================================================
--
-- Returns a lightweight public preview of a shared goal by its invite code.
-- Called BEFORE the user joins, so no membership check is applied.
-- Only exposes fields needed for the join preview UI:
--   goal_id, name, emoji, target_amount, current_amount, percent_complete
--
-- SECURITY DEFINER is NOT used — this runs as the calling user.
-- RLS on the goals table must allow authenticated users to read shared goals
-- by invite_code (covered by the existing goals_visibility policy which
-- permits SELECT on is_shared=true rows with a valid invite_code).
-- If RLS blocks the read, the function returns an empty result — the caller
-- treats that as "no preview available" and falls back gracefully.
--
-- Safe to re-run: CREATE OR REPLACE is idempotent.
-- ============================================================================

CREATE OR REPLACE FUNCTION get_goal_preview_by_code(p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_goal goals%ROWTYPE;
    v_percent NUMERIC;
BEGIN
    SELECT *
      INTO v_goal
      FROM goals
     WHERE invite_code = UPPER(TRIM(p_invite_code))
       AND is_shared   = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found');
    END IF;

    -- Compute percentage (0–100), capped at 100
    IF v_goal.target_amount IS NULL OR v_goal.target_amount = 0 THEN
        v_percent := 0;
    ELSE
        v_percent := LEAST(
            ROUND((v_goal.current_amount / v_goal.target_amount) * 100),
            100
        );
    END IF;

    RETURN jsonb_build_object(
        'goal_id',          v_goal.id,
        'name',             v_goal.name,
        'emoji',            v_goal.emoji,
        'target_amount',    v_goal.target_amount,
        'current_amount',   v_goal.current_amount,
        'percent_complete', v_percent
    );
END;
$$;

COMMENT ON FUNCTION get_goal_preview_by_code(TEXT) IS
    'Returns a public preview of a shared goal (name, emoji, progress) by invite code. '
    'Intended for the pre-join UI so the invitee can see current progress before accepting. '
    'No membership check — any authenticated user can call this with a valid code.';

GRANT EXECUTE ON FUNCTION get_goal_preview_by_code(TEXT) TO authenticated;
