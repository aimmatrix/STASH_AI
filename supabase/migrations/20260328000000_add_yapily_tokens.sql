-- Yapily OAuth consent token storage (server-side only, never exposed to client)
CREATE TABLE IF NOT EXISTS yapily_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    consent_token TEXT NOT NULL,
    yapily_user_uuid TEXT,
    institution_id TEXT,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(user_id)
);

-- RLS: only the service role can read/write (never accessible from client)
ALTER TABLE yapily_tokens ENABLE ROW LEVEL SECURITY;

-- No client-facing policies — service role bypasses RLS
