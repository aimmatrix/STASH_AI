-- Chat list read-state tracking
-- Powers the Snapchat-style "New Chat / Received / Opened" status on the chat list.
--
-- Two pieces of state:
--   conversations.last_opened_at  — when the user last opened an Atlas/Solon assistant chat
--   goal_chat_views               — per-user, per-goal last-viewed timestamp for shared-goal chats
--
-- Status derivation (client-side):
--   new_chat = no conversation row yet for this assistant, OR no goal_chat_views row yet
--   received = latest_message.created_at > last_opened_at|last_viewed_at
--   opened   = latest_message.created_at <= last_opened_at|last_viewed_at

ALTER TABLE public.conversations
    ADD COLUMN IF NOT EXISTS last_opened_at timestamptz;

COMMENT ON COLUMN public.conversations.last_opened_at IS
    'When the owning user last opened this conversation in the assistant chat screen. NULL until first open.';

CREATE TABLE IF NOT EXISTS public.goal_chat_views (
    user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    goal_id        uuid NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
    last_viewed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, goal_id)
);

COMMENT ON TABLE public.goal_chat_views IS
    'Per-user, per-goal last-viewed timestamp for the shared-goal chat. Upserted whenever the user opens the goal chat screen. Used by the chat list to compute Received vs Opened status.';

ALTER TABLE public.goal_chat_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "goal_chat_views_select_own" ON public.goal_chat_views;
CREATE POLICY "goal_chat_views_select_own"
    ON public.goal_chat_views
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS "goal_chat_views_upsert_own" ON public.goal_chat_views;
CREATE POLICY "goal_chat_views_upsert_own"
    ON public.goal_chat_views
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "goal_chat_views_update_own" ON public.goal_chat_views;
CREATE POLICY "goal_chat_views_update_own"
    ON public.goal_chat_views
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());
