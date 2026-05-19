-- 1) Mark messages as AI replies (sender_id remains the user who invoked the AI for RLS)
ALTER TABLE public.goal_chat_messages
    ADD COLUMN IF NOT EXISTS ai_persona text NULL
        CHECK (ai_persona IS NULL OR ai_persona IN ('atlas','solon'));

ALTER TABLE public.goal_chat_messages
    ADD COLUMN IF NOT EXISTS invoked_by_user_id uuid NULL
        REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2) Personal journal pages, per-user-per-goal.
-- "blocks" is an ordered JSONB array of { type: 'text'|'bullet'|'numbered', content: string }.
CREATE TABLE IF NOT EXISTS public.goal_journals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id uuid NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title text NOT NULL DEFAULT 'Journal',
    blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, goal_id)
);

CREATE INDEX IF NOT EXISTS idx_goal_journals_user_goal
    ON public.goal_journals(user_id, goal_id);

ALTER TABLE public.goal_journals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS goal_journals_select_own ON public.goal_journals;
CREATE POLICY goal_journals_select_own ON public.goal_journals
    FOR SELECT TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS goal_journals_insert_own ON public.goal_journals;
CREATE POLICY goal_journals_insert_own ON public.goal_journals
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS goal_journals_update_own ON public.goal_journals;
CREATE POLICY goal_journals_update_own ON public.goal_journals
    FOR UPDATE TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS goal_journals_delete_own ON public.goal_journals;
CREATE POLICY goal_journals_delete_own ON public.goal_journals
    FOR DELETE TO authenticated
    USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.set_goal_journals_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_goal_journals_updated_at ON public.goal_journals;
CREATE TRIGGER trg_goal_journals_updated_at
    BEFORE UPDATE ON public.goal_journals
    FOR EACH ROW EXECUTE FUNCTION public.set_goal_journals_updated_at();