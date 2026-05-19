-- ============================================================================
-- Migration: Goal-contribution earmarks (Phase 02 D-05, D-06)
-- ============================================================================
--
-- Adds `sub_goal_id` to `goal_contributions` so each contribution can be
-- optionally earmarked to a sub-goal. `null` = unallocated parent contribution.
--
-- Sub-goal `current_amount` is DERIVED — never materialised. The RPC
-- `get_sub_goal_progress(p_parent_goal_id)` returns one row per sub-goal with
-- the summed earmarked amount.
--
-- Safe to re-run.
-- ============================================================================

ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS sub_goal_id UUID
        REFERENCES goals(id) ON DELETE SET NULL;

COMMENT ON COLUMN goal_contributions.sub_goal_id IS
    'Optional earmark — when non-null, points to a sub-goal (goals row with '
    'parent_goal_id = this contribution''s goal_id). When the sub-goal is '
    'deleted, sub_goal_id is set to NULL and the contribution rolls back into '
    '"unallocated parent contribution". Phase 02 D-05.';

-- Fast lookup: "sum amounts earmarked to sub-goal X".
CREATE INDEX IF NOT EXISTS idx_goal_contributions_sub_goal_id
    ON goal_contributions (sub_goal_id)
    WHERE sub_goal_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- get_sub_goal_progress(p_parent_goal_id)
--
-- Returns one row per sub-goal of the given parent, with:
--   sub_goal_id            uuid
--   name                   text
--   target_amount          numeric  (advisory; may be null)
--   current_amount         numeric  (sum of goal_contributions.amount where
--                                    sub_goal_id = this sub-goal)
--
-- SECURITY DEFINER so the function can SELECT past RLS — callers who do not
-- have access to the parent goal will get an empty result because we filter
-- by parent ownership/membership inside the function.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION get_sub_goal_progress(p_parent_goal_id UUID)
RETURNS TABLE (
    sub_goal_id    UUID,
    name           TEXT,
    target_amount  NUMERIC,
    current_amount NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_can_read BOOLEAN;
BEGIN
    -- Authorise: caller must be owner OR contributor of the parent goal.
    SELECT EXISTS (
        SELECT 1 FROM goals
        WHERE id = p_parent_goal_id
          AND (
              user_id = v_caller
              OR id IN (
                  SELECT goal_id FROM goal_contributors WHERE user_id = v_caller
              )
          )
    ) INTO v_can_read;

    IF NOT v_can_read THEN
        RETURN;  -- empty result; do not leak whether the goal exists
    END IF;

    RETURN QUERY
    SELECT
        g.id            AS sub_goal_id,
        g.name          AS name,
        g.target_amount AS target_amount,
        COALESCE(
            (SELECT SUM(gc.amount)
             FROM goal_contributions gc
             WHERE gc.sub_goal_id = g.id),
            0
        )::NUMERIC      AS current_amount
    FROM goals g
    WHERE g.parent_goal_id = p_parent_goal_id
    ORDER BY g.created_at ASC NULLS LAST, g.id ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION get_sub_goal_progress(UUID) TO authenticated;

COMMENT ON FUNCTION get_sub_goal_progress IS
    'Returns derived current_amount per sub-goal for a parent goal. Phase 02 D-06. '
    'SECURITY DEFINER + internal authorisation check (owner or contributor of '
    'parent). Empty result for callers without access.';
