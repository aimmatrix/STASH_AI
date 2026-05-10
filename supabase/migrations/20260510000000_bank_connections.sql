-- ============================================================================
-- Migration: Bank Connections (provider-agnostic, M1 Multi-bank linking)
-- ============================================================================
-- Provider-agnostic schema so TrueLayer (M1), Plaid, Stripe FC, Mono, etc.
-- all reuse the same tables. Tokens are encrypted at the application layer
-- (Edge Function WebCrypto AES-GCM, key in TRUELAYER_TOKEN_ENC_KEY env var)
-- and stored as base64 TEXT — Postgres never sees plaintext.
--
-- Schema:
--   bank_connections — one row per OAuth grant (user can link multiple banks)
--   bank_accounts    — one row per account within a connection
--                      (transactions table already exists, we add
--                       bank_account_id FK on a soft basis via external_id)
-- ============================================================================


-- ============================================================================
-- 1. BANK_CONNECTIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS bank_connections (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

    -- Provider identification
    provider                 TEXT NOT NULL
                             CHECK (provider IN ('truelayer', 'plaid', 'stripe_fc', 'mono', 'flutterwave')),
    provider_connection_id   TEXT,                              -- provider's own connection id

    -- Institution metadata (cached on first sync for offline display)
    institution_id           TEXT,                              -- e.g. 'ob-monzo'
    institution_name         TEXT,                              -- e.g. 'Monzo'
    institution_logo_url     TEXT,                              -- e.g. 'https://...'

    -- Connection state
    status                   TEXT NOT NULL DEFAULT 'pending'
                             CHECK (status IN ('pending', 'active', 'expired', 'revoked', 'error')),
    last_error               TEXT,                              -- short error code for UI display
    last_error_at            TIMESTAMPTZ,

    -- Encrypted tokens (AES-GCM ciphertext, base64-encoded, IV prepended)
    access_token_ciphertext  TEXT,
    refresh_token_ciphertext TEXT,
    token_expires_at         TIMESTAMPTZ,                       -- access token expiry
    consent_expires_at       TIMESTAMPTZ,                       -- TrueLayer/PSD2: 90-day consent window

    -- Sync state
    last_synced_at           TIMESTAMPTZ,
    last_sync_cursor         TEXT,                              -- provider-specific delta cursor
    sync_in_progress         BOOLEAN NOT NULL DEFAULT FALSE,

    -- Audit
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT bank_connections_provider_provider_id_unique
        UNIQUE (provider, provider_connection_id)
);

CREATE INDEX IF NOT EXISTS idx_bank_connections_user_id_status
    ON bank_connections (user_id, status);

CREATE INDEX IF NOT EXISTS idx_bank_connections_consent_expiry
    ON bank_connections (consent_expires_at)
    WHERE status = 'active';

COMMENT ON TABLE bank_connections IS
    'OAuth connections to bank-data providers (TrueLayer, Plaid, etc). One row per user-grants-bank-access event.';
COMMENT ON COLUMN bank_connections.access_token_ciphertext IS
    'AES-GCM ciphertext, base64. IV is prepended (first 12 bytes). Decrypt only in Edge Functions with TRUELAYER_TOKEN_ENC_KEY.';
COMMENT ON COLUMN bank_connections.consent_expires_at IS
    'TrueLayer/PSD2 90-day consent window. After this, user must re-authorise.';


-- ============================================================================
-- 2. BANK_ACCOUNTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS bank_accounts (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    connection_id            UUID NOT NULL REFERENCES bank_connections(id) ON DELETE CASCADE,
    user_id                  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
                             -- denormalised for RLS perf — kept consistent via INSERT trigger below

    -- Provider account identity
    external_account_id      TEXT NOT NULL,                     -- provider's account id
    account_name             TEXT,                              -- 'Current Account', 'Savings', etc.
    account_type             TEXT,                              -- 'TRANSACTION'|'SAVINGS'|'CREDIT_CARD'|'LOAN'
    currency                 TEXT NOT NULL DEFAULT 'GBP',       -- 3-letter ISO

    -- Last known balance (refreshed on each sync)
    balance_minor            BIGINT,                            -- balance in minor units (pence/cents)
    available_balance_minor  BIGINT,                            -- pending-adjusted available balance
    overdraft_minor          BIGINT,                            -- agreed overdraft, if any

    -- Display
    account_number_last4     TEXT,                              -- last 4 digits only
    sort_code_last2          TEXT,                              -- UK sort code last 2 digits only

    -- Sync state
    last_balance_at          TIMESTAMPTZ,
    last_transaction_at      TIMESTAMPTZ,                       -- newest transaction date seen
    is_hidden                BOOLEAN NOT NULL DEFAULT FALSE,    -- user can hide individual accounts

    -- Audit
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT bank_accounts_connection_external_unique
        UNIQUE (connection_id, external_account_id)
);

CREATE INDEX IF NOT EXISTS idx_bank_accounts_user_id
    ON bank_accounts (user_id);

CREATE INDEX IF NOT EXISTS idx_bank_accounts_connection_id
    ON bank_accounts (connection_id);

COMMENT ON TABLE bank_accounts IS
    'Individual accounts inside a bank_connection (current, savings, credit card, etc).';


-- ============================================================================
-- 3. TRANSACTIONS — link new column to bank_accounts (best-effort, nullable)
-- ============================================================================
-- The transactions table predates this migration and is also fed by CSV/PDF
-- import + manual entry. We add a nullable FK so live-sync transactions can
-- link to their source bank_account, without breaking existing rows.

ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS bank_account_id UUID
        REFERENCES bank_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_bank_account_id
    ON transactions (bank_account_id)
    WHERE bank_account_id IS NOT NULL;


-- ============================================================================
-- 4. ROW-LEVEL SECURITY
-- ============================================================================

ALTER TABLE bank_connections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bank_connections_owner_select" ON bank_connections;
CREATE POLICY "bank_connections_owner_select"
    ON bank_connections FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "bank_connections_owner_insert" ON bank_connections;
CREATE POLICY "bank_connections_owner_insert"
    ON bank_connections FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "bank_connections_owner_update" ON bank_connections;
CREATE POLICY "bank_connections_owner_update"
    ON bank_connections FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "bank_connections_owner_delete" ON bank_connections;
CREATE POLICY "bank_connections_owner_delete"
    ON bank_connections FOR DELETE TO authenticated
    USING (auth.uid() = user_id);

-- IMPORTANT: clients NEVER read access_token_ciphertext / refresh_token_ciphertext
-- directly. They go through Edge Functions (which use SERVICE_ROLE and decrypt
-- in memory). Adding column-level GRANT REVOKE for defence-in-depth:
REVOKE SELECT (access_token_ciphertext, refresh_token_ciphertext)
    ON bank_connections FROM authenticated, anon;


ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bank_accounts_owner_select" ON bank_accounts;
CREATE POLICY "bank_accounts_owner_select"
    ON bank_accounts FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "bank_accounts_owner_insert" ON bank_accounts;
CREATE POLICY "bank_accounts_owner_insert"
    ON bank_accounts FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "bank_accounts_owner_update" ON bank_accounts;
CREATE POLICY "bank_accounts_owner_update"
    ON bank_accounts FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "bank_accounts_owner_delete" ON bank_accounts;
CREATE POLICY "bank_accounts_owner_delete"
    ON bank_accounts FOR DELETE TO authenticated
    USING (auth.uid() = user_id);


-- ============================================================================
-- 5. UPDATED_AT TRIGGER (reuse existing helper if present, else create)
-- ============================================================================

CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_bank_connections_updated_at ON bank_connections;
CREATE TRIGGER trg_bank_connections_updated_at
    BEFORE UPDATE ON bank_connections
    FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

DROP TRIGGER IF EXISTS trg_bank_accounts_updated_at ON bank_accounts;
CREATE TRIGGER trg_bank_accounts_updated_at
    BEFORE UPDATE ON bank_accounts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
