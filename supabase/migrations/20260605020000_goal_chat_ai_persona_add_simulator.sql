-- Allow the group-chat @simulator (Time Travel Simulator) persona to post AI
-- replies. The ai_persona CHECK previously permitted only 'atlas'/'solon';
-- widen it additively to include 'simulator'. Purely additive — existing rows
-- and the atlas/solon flow are unaffected.
ALTER TABLE public.goal_chat_messages
    DROP CONSTRAINT IF EXISTS goal_chat_messages_ai_persona_check;

ALTER TABLE public.goal_chat_messages
    ADD CONSTRAINT goal_chat_messages_ai_persona_check
    CHECK (ai_persona IS NULL OR ai_persona = ANY (ARRAY['atlas'::text, 'solon'::text, 'simulator'::text]));
