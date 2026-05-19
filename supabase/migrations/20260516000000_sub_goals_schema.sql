-- ============================================================================
-- Migration: Sub-goals schema (Phase 02 D-01, D-03, D-04)
-- ============================================================================
--
-- Adds a self-referencing `parent_goal_id` column to `goals` so sub-goals can
-- live on the same table. Sub-goals inherit all RLS, contribution, withdrawal,
-- payout, invite, and realtime machinery from the parent.
--
-- Constraints enforced here:
--   1. parent_goal_id references goals(id) ON DELETE CASCADE — deleting a
--      parent removes all sub-goals.
--   2. Single-level nesting only (no sub-sub-goals) via the
--      `chk_goals_no_grand_children` check constraint.
--
-- Safe to re-run: all DDL uses IF NOT EXISTS / IF EXISTS guards.
-- ============================================================================

ALTER TABLE goals
    ADD COLUMN IF NOT EXISTS parent_goal_id UUID
        REFERENCES goals(id) ON DELETE CASCADE;

COMMENT ON COLUMN goals.parent_goal_id IS
    'When non-null, this row is a SUB-GOAL whose parent is the referenced goal. '
    'Sub-goals are flexible earmarks — their target_amount is advisory and does '
    'not have to sum to the parent target (Phase 02 D-02). Sub-goals inherit '
    'access from the parent via the existing goals RLS policies (owner or '
    'contributor of the parent can see/edit). Sub-goals MUST NOT have their own '
    'sub-goals (enforced by chk_goals_no_grand_children).';

-- Fast lookup: "list the sub-goals of parent X".
CREATE INDEX IF NOT EXISTS idx_goals_parent_goal_id
    ON goals (parent_goal_id)
    WHERE parent_goal_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- Single-level nesting check.
--
-- A row may only set parent_goal_id to a goal that is ITSELF a top-level goal
-- (i.e. whose parent_goal_id is NULL). Enforced via a trigger because CHECK
-- constraints cannot reference other rows.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_single_level_sub_goals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_parent_parent_id UUID;
BEGIN
    -- Nothing to check if this row is a top-level goal.
    IF NEW.parent_goal_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- Disallow self-reference.
    IF NEW.parent_goal_id = NEW.id THEN
        RAISE EXCEPTION 'A goal cannot be its own parent (id=%).', NEW.id
            USING ERRCODE = 'check_violation';
    END IF;

    -- Look up the parent row's parent_goal_id.
    SELECT parent_goal_id INTO v_parent_parent_id
    FROM goals
    WHERE id = NEW.parent_goal_id;

    IF v_parent_parent_id IS NOT NULL THEN
        RAISE EXCEPTION
            'Sub-goals cannot have their own sub-goals. Parent goal % is itself a sub-goal.',
            NEW.parent_goal_id
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_goals_single_level_sub_goals ON goals;

CREATE TRIGGER trg_goals_single_level_sub_goals
    BEFORE INSERT OR UPDATE OF parent_goal_id ON goals
    FOR EACH ROW
    EXECUTE FUNCTION enforce_single_level_sub_goals();

COMMENT ON FUNCTION enforce_single_level_sub_goals IS
    'Enforces Phase 02 D-04: a sub-goal (parent_goal_id IS NOT NULL) cannot '
    'itself have sub-goals. Raises check_violation on attempt to nest two levels.';
