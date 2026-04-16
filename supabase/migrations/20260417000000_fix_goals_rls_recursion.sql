-- ============================================================================
-- Migration: Fix Goals RLS Infinite Recursion
-- ============================================================================
--
-- Problem:
--   goals_select policy subqueries goal_contributors, whose
--   goal_contributors_select policy subqueries goals — creating an infinite
--   recursion loop detected by Postgres.
--
-- Solution:
--   Replace the cross-table subqueries with SECURITY DEFINER helper functions.
--   SECURITY DEFINER functions execute as the function owner (superuser),
--   bypassing RLS on the tables they read. This breaks the circular
--   policy evaluation chain while preserving identical access semantics.
--
-- Safe to re-run: all DDL uses DROP IF EXISTS / CREATE OR REPLACE.
-- ============================================================================


-- ============================================================================
-- 1. Helper functions (SECURITY DEFINER — bypass RLS)
-- ============================================================================

-- Returns all goal IDs the current user has joined as a contributor.
CREATE OR REPLACE FUNCTION my_contributed_goal_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT goal_id FROM goal_contributors WHERE user_id = auth.uid();
$$;

COMMENT ON FUNCTION my_contributed_goal_ids() IS
    'Returns goal_ids the calling user is a contributor of. '
    'SECURITY DEFINER to bypass goal_contributors RLS and break the '
    'circular dependency with the goals SELECT policy.';

-- Returns all goal IDs the current user owns.
CREATE OR REPLACE FUNCTION my_owned_goal_ids()
RETURNS SETOF UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT id FROM goals WHERE user_id = auth.uid();
$$;

COMMENT ON FUNCTION my_owned_goal_ids() IS
    'Returns goal IDs owned by the calling user. '
    'SECURITY DEFINER to bypass goals RLS and break the '
    'circular dependency with the goal_contributors SELECT policy.';


-- ============================================================================
-- 2. Replace goals SELECT policy
-- ============================================================================

DROP POLICY IF EXISTS "goals_select" ON goals;
DROP POLICY IF EXISTS "goals_owner_select" ON goals;

CREATE POLICY "goals_select"
    ON goals
    FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid()
        OR (
            is_shared = true
            AND id IN (SELECT my_contributed_goal_ids())
        )
    );

COMMENT ON POLICY "goals_select" ON goals IS
    'Goal owners see all their own goals. Contributors see shared goals '
    'they joined. Uses my_contributed_goal_ids() (SECURITY DEFINER) to '
    'avoid infinite recursion with goal_contributors RLS.';


-- ============================================================================
-- 3. Replace goal_contributors SELECT and DELETE policies
-- ============================================================================

DROP POLICY IF EXISTS "goal_contributors_select" ON goal_contributors;

CREATE POLICY "goal_contributors_select"
    ON goal_contributors
    FOR SELECT
    TO authenticated
    USING (
        -- Your own membership row
        user_id = auth.uid()
        -- Goal creator can see all contributors
        OR goal_id IN (SELECT my_owned_goal_ids())
        -- Co-contributors can see each other
        OR goal_id IN (SELECT my_contributed_goal_ids())
    );

COMMENT ON POLICY "goal_contributors_select" ON goal_contributors IS
    'Members see their own rows. Goal owners and co-contributors see the '
    'full member list. Uses helper functions to avoid RLS recursion.';

DROP POLICY IF EXISTS "goal_contributors_delete" ON goal_contributors;

CREATE POLICY "goal_contributors_delete"
    ON goal_contributors
    FOR DELETE
    TO authenticated
    USING (
        user_id = auth.uid()
        OR goal_id IN (SELECT my_owned_goal_ids())
    );

COMMENT ON POLICY "goal_contributors_delete" ON goal_contributors IS
    'Contributors can leave (delete own row). Goal owners can kick members.';


-- ============================================================================
-- 4. Replace goal_contributions SELECT policy
-- ============================================================================

DROP POLICY IF EXISTS "goal_contributions_select" ON goal_contributions;

CREATE POLICY "goal_contributions_select"
    ON goal_contributions
    FOR SELECT
    TO authenticated
    USING (
        contributor_id = auth.uid()
        OR goal_id IN (SELECT my_owned_goal_ids())
        OR goal_id IN (SELECT my_contributed_goal_ids())
    );

COMMENT ON POLICY "goal_contributions_select" ON goal_contributions IS
    'Contributors see their own rows. Goal owners and co-contributors '
    'see the full contribution history. Uses helper functions to avoid recursion.';
