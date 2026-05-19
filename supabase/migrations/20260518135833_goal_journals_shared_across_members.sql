-- Pivot goal_journals from per-user-per-goal to ONE row per goal, shared
-- across all members of the group. Any goal owner or contributor can read
-- and edit the same journal — like a shared notebook.
--
-- Old schema: PRIMARY KEY (id), UNIQUE (user_id, goal_id) → one row per user per goal.
-- New schema: UNIQUE (goal_id) → one row per goal. `user_id` becomes the
-- last-editor pointer (informational only — every member can still write).

-- Drop the old per-user uniqueness constraint.
ALTER TABLE public.goal_journals
    DROP CONSTRAINT IF EXISTS goal_journals_user_id_goal_id_key;

-- If multiple per-user rows already exist for the same goal, collapse into
-- the most recently updated one. Other rows are dropped (their blocks were
-- private notes — but the user's spec says the journal is shared, so the
-- latest wins).
DELETE FROM public.goal_journals a
USING public.goal_journals b
WHERE a.goal_id = b.goal_id
  AND a.updated_at < b.updated_at;

-- Enforce uniqueness per goal.
ALTER TABLE public.goal_journals
    ADD CONSTRAINT goal_journals_goal_id_key UNIQUE (goal_id);

-- Replace per-user RLS policies with member-aware ones.
DROP POLICY IF EXISTS goal_journals_select_own ON public.goal_journals;
DROP POLICY IF EXISTS goal_journals_insert_own ON public.goal_journals;
DROP POLICY IF EXISTS goal_journals_update_own ON public.goal_journals;
DROP POLICY IF EXISTS goal_journals_delete_own ON public.goal_journals;

-- A user is a "member" of a goal if they own it OR contribute to it.
-- Wrap the membership check in a SECURITY DEFINER helper so policy
-- expressions stay readable and don't repeat the EXISTS clauses.
CREATE OR REPLACE FUNCTION public.is_goal_member(p_goal_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.goals g
        WHERE g.id = p_goal_id AND g.user_id = auth.uid()
    ) OR EXISTS (
        SELECT 1 FROM public.goal_contributors c
        WHERE c.goal_id = p_goal_id AND c.user_id = auth.uid()
    );
$$;

GRANT EXECUTE ON FUNCTION public.is_goal_member(uuid) TO authenticated;

CREATE POLICY goal_journals_select_members ON public.goal_journals
    FOR SELECT TO authenticated
    USING (public.is_goal_member(goal_id));

CREATE POLICY goal_journals_insert_members ON public.goal_journals
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_goal_member(goal_id)
        AND user_id = auth.uid()  -- last-editor must be the caller
    );

CREATE POLICY goal_journals_update_members ON public.goal_journals
    FOR UPDATE TO authenticated
    USING (public.is_goal_member(goal_id))
    WITH CHECK (
        public.is_goal_member(goal_id)
        AND user_id = auth.uid()  -- last-editor must be the caller
    );

CREATE POLICY goal_journals_delete_members ON public.goal_journals
    FOR DELETE TO authenticated
    USING (public.is_goal_member(goal_id));

-- Realtime — make sure the table is in the publication so peers see edits live.
ALTER PUBLICATION supabase_realtime ADD TABLE public.goal_journals;
NOTIFY pgrst, 'reload schema';