-- ============================================================================
-- Migration: Sub-goal RPCs (Phase 02 D-02, D-12)
-- ============================================================================
--
-- Three SECURITY DEFINER RPCs gate sub-goal mutations:
--
--   create_sub_goal(p_parent_goal_id, p_name, p_target_amount)
--     Pro-only. Caller must be owner or contributor of the parent. Inserts a
--     new goals row with parent_goal_id set, inheriting currency_code/emoji
--     from the parent. target_amount is advisory (D-02) — no parent-sum
--     enforcement.
--
--   update_sub_goal(p_sub_goal_id, p_name, p_target_amount)
--     Pro-only. Caller must be owner or contributor of the parent. Updates
--     name and/or target_amount of an existing sub-goal.
--
--   delete_sub_goal(p_sub_goal_id)
--     NOT Pro-gated (any member can clean up). Caller must be owner or
--     contributor of the parent. Soft semantics: hard DELETE on the goals
--     row; contributions cascade to sub_goal_id = NULL by the FK rule from
--     migration 20260516000001.
--
-- Pro gate emits `pro_required` so the client EdgeFunctionError-style handler
-- can route to the paywall.
--
-- Safe to re-run.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper: is_member_of_goal(p_goal_id, p_user_id) -> boolean
--
-- Owner or contributor of a top-level goal. Intended for use INSIDE RLS
-- policies and other SECURITY DEFINER functions (not for direct client
-- invocation). The grants below restrict the direct-RPC surface to
-- authenticated callers only; SECURITY DEFINER callers still get to use it
-- via the planner because they execute with definer's rights.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION is_member_of_goal(p_goal_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM goals
        WHERE id = p_goal_id
          AND (
              user_id = p_user_id
              OR id IN (SELECT goal_id FROM goal_contributors WHERE user_id = p_user_id)
          )
    );
$$;

-- Lock down the direct-RPC surface. PUBLIC must NOT be able to call this.
REVOKE ALL ON FUNCTION is_member_of_goal(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_member_of_goal(UUID, UUID) TO authenticated;

COMMENT ON FUNCTION is_member_of_goal IS
    'Membership predicate used INSIDE RLS policies and other SECURITY DEFINER '
    'functions. Direct client use is discouraged — clients should call the '
    'feature-specific RPCs (create_sub_goal, etc.) which call this internally. '
    'Phase 02.';

-- ----------------------------------------------------------------------------
-- create_sub_goal
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_sub_goal(
    p_parent_goal_id UUID,
    p_name           TEXT,
    p_target_amount  NUMERIC DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller        UUID := auth.uid();
    v_is_pro        BOOLEAN;
    v_parent_owner  UUID;
    v_parent_emoji  TEXT;
    v_parent_curr   TEXT;
    v_parent_parent UUID;
    v_new_id        UUID;
    v_name          TEXT := btrim(coalesce(p_name, ''));
BEGIN
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'auth_required' USING ERRCODE = 'P0001';
    END IF;

    IF v_name = '' THEN
        RAISE EXCEPTION 'validation_failed: name required' USING ERRCODE = 'P0001';
    END IF;

    IF p_target_amount IS NOT NULL AND p_target_amount < 0 THEN
        RAISE EXCEPTION 'validation_failed: target_amount must be >= 0' USING ERRCODE = 'P0001';
    END IF;

    -- Pro gate (D-12).
    SELECT COALESCE(is_pro, FALSE) INTO v_is_pro FROM profiles WHERE id = v_caller;
    IF NOT v_is_pro THEN
        RAISE EXCEPTION 'pro_required' USING ERRCODE = 'P0001';
    END IF;

    -- Membership + ensure parent is top-level (defence-in-depth on top of the
    -- single-level trigger from 20260516000000).
    SELECT user_id, emoji, currency_code, parent_goal_id
    INTO v_parent_owner, v_parent_emoji, v_parent_curr, v_parent_parent
    FROM goals WHERE id = p_parent_goal_id;

    IF v_parent_owner IS NULL THEN
        RAISE EXCEPTION 'goal_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF v_parent_parent IS NOT NULL THEN
        RAISE EXCEPTION 'validation_failed: parent is itself a sub-goal' USING ERRCODE = 'P0001';
    END IF;
    IF NOT is_member_of_goal(p_parent_goal_id, v_caller) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO goals (
        user_id, parent_goal_id, name, emoji, target_amount, current_amount,
        currency_code, is_shared
    )
    VALUES (
        v_parent_owner,            -- sub-goal inherits parent's owner row
        p_parent_goal_id,
        v_name,
        v_parent_emoji,
        p_target_amount,           -- nullable; advisory (D-02)
        0,
        v_parent_curr,
        FALSE                      -- sub-goals are NOT independent shared goals (D-03)
    )
    RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$;
REVOKE ALL ON FUNCTION create_sub_goal(UUID, TEXT, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION create_sub_goal(UUID, TEXT, NUMERIC) TO authenticated;

-- ----------------------------------------------------------------------------
-- update_sub_goal
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_sub_goal(
    p_sub_goal_id   UUID,
    p_name          TEXT    DEFAULT NULL,
    p_target_amount NUMERIC DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller   UUID := auth.uid();
    v_is_pro   BOOLEAN;
    v_parent   UUID;
    v_new_name TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'auth_required' USING ERRCODE = 'P0001';
    END IF;

    SELECT COALESCE(is_pro, FALSE) INTO v_is_pro FROM profiles WHERE id = v_caller;
    IF NOT v_is_pro THEN
        RAISE EXCEPTION 'pro_required' USING ERRCODE = 'P0001';
    END IF;

    SELECT parent_goal_id INTO v_parent FROM goals WHERE id = p_sub_goal_id;
    IF v_parent IS NULL THEN
        RAISE EXCEPTION 'sub_goal_not_found' USING ERRCODE = 'P0001';
    END IF;
    IF NOT is_member_of_goal(v_parent, v_caller) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = 'P0001';
    END IF;

    IF p_name IS NOT NULL THEN
        v_new_name := btrim(p_name);
        IF v_new_name = '' THEN
            RAISE EXCEPTION 'validation_failed: name cannot be empty' USING ERRCODE = 'P0001';
        END IF;
        UPDATE goals SET name = v_new_name WHERE id = p_sub_goal_id;
    END IF;

    IF p_target_amount IS NOT NULL THEN
        IF p_target_amount < 0 THEN
            RAISE EXCEPTION 'validation_failed: target_amount must be >= 0' USING ERRCODE = 'P0001';
        END IF;
        UPDATE goals SET target_amount = p_target_amount WHERE id = p_sub_goal_id;
    END IF;
END;
$$;
REVOKE ALL ON FUNCTION update_sub_goal(UUID, TEXT, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION update_sub_goal(UUID, TEXT, NUMERIC) TO authenticated;

-- ----------------------------------------------------------------------------
-- delete_sub_goal
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION delete_sub_goal(p_sub_goal_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_parent UUID;
BEGIN
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'auth_required' USING ERRCODE = 'P0001';
    END IF;

    SELECT parent_goal_id INTO v_parent FROM goals WHERE id = p_sub_goal_id;
    IF v_parent IS NULL THEN
        -- already gone; idempotent
        RETURN;
    END IF;
    IF NOT is_member_of_goal(v_parent, v_caller) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = 'P0001';
    END IF;

    -- Contributions stay; sub_goal_id flips to NULL via ON DELETE SET NULL
    -- from migration 20260516000001.
    DELETE FROM goals WHERE id = p_sub_goal_id;
END;
$$;
REVOKE ALL ON FUNCTION delete_sub_goal(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION delete_sub_goal(UUID) TO authenticated;
