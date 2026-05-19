-- ============================================================================
-- Migration: Safe client-side sub_goal_id follow-up on goal_contributions
-- (Phase 02 D-18 — revision)
-- ============================================================================
--
-- Background: the existing add_shared_goal_contribution / add_personal_goal_savings
-- RPCs are non-trivial and span multiple prior migrations. Rather than redefine
-- them, we keep them as-is and let the client do a tiny follow-up UPDATE to set
-- sub_goal_id on the row it just inserted via the RPC. This trigger keeps that
-- pattern safe.
--
-- Constraints enforced:
--   1. Only the row's own contributor_id may set sub_goal_id via UPDATE.
--   2. Only within 60 seconds of created_at (i.e. immediately after the
--      contribution write — not a back-dated re-earmark months later).
--   3. Only when the previous value was NULL (you can earmark an
--      unallocated contribution, but you cannot reroute an already-earmarked
--      contribution from sub-goal A to sub-goal B via this path).
--   4. Defence-in-depth: the new sub-goal MUST belong to the same parent
--      goal as the contribution.
--
-- Any OTHER column change in the same UPDATE statement is unaffected (the
-- trigger only fires logic when sub_goal_id is being changed).
--
-- NOTE: this project's goal_contributions table uses `contributor_id` (not
-- `user_id`) as the FK to profiles. See 20260409000000_shared_goals.sql.
--
-- Safe to re-run.
-- ============================================================================

CREATE OR REPLACE FUNCTION trg_goal_contributions_sub_goal_followup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_parent UUID;
BEGIN
    -- Fast path: nothing to do unless sub_goal_id is being changed.
    IF NEW.sub_goal_id IS NOT DISTINCT FROM OLD.sub_goal_id THEN
        RETURN NEW;
    END IF;

    -- Caller must be the row's contributor.
    IF auth.uid() IS NULL OR auth.uid() <> OLD.contributor_id THEN
        RAISE EXCEPTION 'forbidden: sub_goal_id may only be set by the contribution''s own contributor'
            USING ERRCODE = 'P0001';
    END IF;

    -- Only allow setting NULL -> non-NULL (cannot reroute already-earmarked rows).
    IF OLD.sub_goal_id IS NOT NULL THEN
        RAISE EXCEPTION 'forbidden: sub_goal_id is immutable once set'
            USING ERRCODE = 'P0001';
    END IF;

    -- Time window: must happen within 60 seconds of the original insert.
    IF OLD.created_at IS NULL OR NOW() - OLD.created_at > INTERVAL '60 seconds' THEN
        RAISE EXCEPTION 'forbidden: sub_goal_id follow-up window has expired (60s after created_at)'
            USING ERRCODE = 'P0001';
    END IF;

    -- Defence-in-depth: the new sub-goal must belong to the same parent goal as
    -- the contribution. Without this, a malicious client could earmark a
    -- contribution against an arbitrary sub-goal of a different goal entirely.
    IF NEW.sub_goal_id IS NOT NULL THEN
        SELECT parent_goal_id INTO v_parent FROM goals WHERE id = NEW.sub_goal_id;
        IF v_parent IS NULL OR v_parent <> NEW.goal_id THEN
            RAISE EXCEPTION 'validation_failed: sub_goal_id does not belong to this contribution''s goal'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_goal_contributions_sub_goal_followup ON goal_contributions;
CREATE TRIGGER trg_goal_contributions_sub_goal_followup
    BEFORE UPDATE ON goal_contributions
    FOR EACH ROW
    EXECUTE FUNCTION trg_goal_contributions_sub_goal_followup();

COMMENT ON FUNCTION trg_goal_contributions_sub_goal_followup IS
    'Guards client-side follow-up writes that set goal_contributions.sub_goal_id '
    'immediately after add_shared_goal_contribution / add_personal_goal_savings '
    'returns. Phase 02 D-18 (revision: avoids redefining the RPCs).';

-- ----------------------------------------------------------------------------
-- RLS: ensure the UPDATE path is permitted for the row's own contributor_id.
-- Many projects already have a permissive own-row UPDATE policy on
-- goal_contributions; this DO block adds one only if no such policy exists,
-- so it is safe to re-run regardless of whether the project's earlier
-- migrations already covered it.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'goal_contributions'
          AND cmd = 'UPDATE'
          AND policyname = 'goal_contributions_own_update'
    ) THEN
        EXECUTE $POL$
            CREATE POLICY "goal_contributions_own_update"
                ON goal_contributions
                FOR UPDATE
                TO authenticated
                USING (contributor_id = auth.uid())
                WITH CHECK (contributor_id = auth.uid());
        $POL$;
    END IF;
END$$;
