-- TrueLayer OAuth token storage (server-side only, never exposed to client)
CREATE TABLE IF NOT EXISTS truelayer_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(user_id)
);

-- RLS: only the service role can read/write (never accessible from client)
ALTER TABLE truelayer_tokens ENABLE ROW LEVEL SECURITY;

-- No client-facing policies — service role bypasses RLS

-- Track bank connection status on profiles
ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS bank_connected BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS bank_connected_at TIMESTAMPTZ;
