-- Allow members of a goal to SELECT any goal_chat_views row for that goal.
-- This lets the chat-list "Read by N" / "Delivered" iMessage-style logic see
-- when other members have opened the chat. Each user still can only
-- INSERT/UPDATE their own row.

DROP POLICY IF EXISTS "goal_chat_views_select_own" ON public.goal_chat_views;
DROP POLICY IF EXISTS "goal_chat_views_select_members" ON public.goal_chat_views;

CREATE POLICY "goal_chat_views_select_members"
    ON public.goal_chat_views
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.goals g
            WHERE g.id = goal_chat_views.goal_id AND g.user_id = auth.uid()
        )
        OR EXISTS (
            SELECT 1 FROM public.goal_contributors c
            WHERE c.goal_id = goal_chat_views.goal_id AND c.user_id = auth.uid()
        )
    );
