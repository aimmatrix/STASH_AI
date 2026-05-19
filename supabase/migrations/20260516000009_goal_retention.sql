-- ============================================================================
-- Migration: Goal retention after completion
-- ============================================================================
--
-- When a goal hits its target (current_amount >= target_amount > 0), it
-- automatically gets archived (hard-deleted, cascading to sub-goals,
-- contributions, and chat messages) after a configurable number of days.
--
-- Default: 30 days. Options exposed in the UI: 7 / 30 / 90 / 365 / NULL (forever).
--
-- Safety: completion is reset if a withdrawal drops current_amount back below
-- target_amount — taking the money out cancels the countdown so the user does
-- not accidentally lose a goal they're still actively using.
--
-- Safe to re-run.
-- ============================================================================

ALTER TABLE goals
    ADD COLUMN IF NOT EXISTS retention_after_completion_days INT NOT NULL DEFAULT 30,
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

COMMENT ON COLUMN goals.retention_after_completion_days IS
    'Days to keep this goal after it is marked completed. NULL = keep forever. '
    'Default 30. Phase 02 retention.';

COMMENT ON COLUMN goals.completed_at IS
    'Set automatically when current_amount first reaches target_amount (and '
    'target_amount > 0). Cleared if current_amount drops back below target. '
    'Drives the auto-archive cron. Phase 02 retention.';

-- Constrain retention to the picker options + forever.
ALTER TABLE goals DROP CONSTRAINT IF EXISTS goals_retention_valid;
ALTER TABLE goals ADD CONSTRAINT goals_retention_valid
    CHECK (retention_after_completion_days IS NULL
        OR retention_after_completion_days IN (7, 30, 90, 365));

-- ----------------------------------------------------------------------------
-- Trigger: maintain `completed_at` based on current_amount vs target_amount.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_goals_maintain_completed_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_target NUMERIC := COALESCE(NEW.target_amount, 0);
    v_current NUMERIC := COALESCE(NEW.current_amount, 0);
    v_was_complete BOOLEAN := (OLD.completed_at IS NOT NULL);
    v_is_complete BOOLEAN := (v_target > 0 AND v_current >= v_target);
BEGIN
    IF v_is_complete AND NOT v_was_complete THEN
        NEW.completed_at := NOW();
    ELSIF NOT v_is_complete AND v_was_complete THEN
        NEW.completed_at := NULL;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_goals_completed_at ON goals;
CREATE TRIGGER trg_goals_completed_at
    BEFORE UPDATE OF current_amount, target_amount ON goals
    FOR EACH ROW
    EXECUTE FUNCTION trg_goals_maintain_completed_at();

-- Backfill existing goals: any goal already at-or-past target gets completed_at = NOW().
UPDATE goals
SET completed_at = NOW()
WHERE completed_at IS NULL
  AND target_amount > 0
  AND current_amount >= target_amount;

-- ----------------------------------------------------------------------------
-- RPC: set_goal_retention(goal_id, days_or_null)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_goal_retention(
    p_goal_id UUID,
    p_days    INT  -- 7, 30, 90, 365, OR NULL (forever)
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_owner  UUID;
BEGIN
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'auth_required' USING ERRCODE = 'P0001';
    END IF;

    IF p_days IS NOT NULL AND p_days NOT IN (7, 30, 90, 365) THEN
        RAISE EXCEPTION 'validation_failed: days must be one of 7, 30, 90, 365, or NULL'
            USING ERRCODE = 'P0001';
    END IF;

    -- Only the owner can change retention. (Shared-goal contributors can use
    -- the goal but not change its lifecycle settings.)
    SELECT user_id INTO v_owner FROM goals WHERE id = p_goal_id;
    IF v_owner IS NULL THEN
        RAISE EXCEPTION 'goal_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF v_owner <> v_caller THEN
        RAISE EXCEPTION 'forbidden: only the goal owner can change retention'
            USING ERRCODE = 'P0001';
    END IF;

    UPDATE goals
    SET retention_after_completion_days = p_days
    WHERE id = p_goal_id;
END;
$$;
REVOKE ALL ON FUNCTION set_goal_retention(UUID, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_goal_retention(UUID, INT) TO authenticated;

COMMENT ON FUNCTION set_goal_retention IS
    'Update a goal''s post-completion retention. Owner-only. NULL = keep forever. '
    'Phase 02 retention.';

-- ----------------------------------------------------------------------------
-- Sweep: daily pg_cron job that deletes goals past their retention.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sweep_completed_goals()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deleted INT := 0;
BEGIN
    WITH del AS (
        DELETE FROM goals
        WHERE completed_at IS NOT NULL
          AND retention_after_completion_days IS NOT NULL
          AND NOW() - completed_at > (retention_after_completion_days * INTERVAL '1 day')
          AND parent_goal_id IS NULL  -- only sweep top-level goals; sub-goals cascade via parent FK
        RETURNING id
    )
    SELECT COUNT(*) INTO v_deleted FROM del;
    RETURN v_deleted;
END;
$$;

COMMENT ON FUNCTION sweep_completed_goals IS
    'Hard-deletes top-level goals whose retention window has elapsed. '
    'Cascades to sub-goals, contributions, chat messages. Phase 02 retention.';

-- Schedule daily at 03:15 UTC (idempotent).
SELECT cron.unschedule('sweep_completed_goals')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'sweep_completed_goals');

SELECT cron.schedule(
    'sweep_completed_goals',
    '15 3 * * *',
    $cron$ SELECT public.sweep_completed_goals(); $cron$
);
