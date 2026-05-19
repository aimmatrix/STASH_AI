-- Add persona column to conversations to support multi-persona chat
-- (Atlas, Aeolus, Solon).
--
-- - 'atlas'  : default — the existing Stash AI Financial Copilot
-- - 'aeolus' : Pro-only debt advisor persona (V2)
-- - 'solon'  : impulse-purchase guard (later phase, reserved here)
--
-- Existing rows backfill to 'atlas' so prior conversations keep working.

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS persona TEXT NOT NULL DEFAULT 'atlas'
    CHECK (persona IN ('atlas', 'aeolus', 'solon'));

CREATE INDEX IF NOT EXISTS idx_conversations_user_persona
    ON conversations (user_id, persona);

COMMENT ON COLUMN conversations.persona IS
    'Chat persona for this conversation. atlas (default) | aeolus (debt advisor, Pro-only) | solon (impulse guard, later).';