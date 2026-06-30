-- payment_handles: settle-up payable methods, one-to-many per user.
-- Link apps (paypal/monzo/revolut/wise/cashapp) store a shareable handle string.
-- Bank rows store country-specific payable details as AES-GCM ciphertext in
-- bank_fields (encrypted by edge fns via _shared/cryptoTokens.ts). bank_accounts
-- only holds masked last4/last2 and CANNOT supply payable details.
CREATE TABLE IF NOT EXISTS payment_handles (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind          TEXT NOT NULL
                  CHECK (kind IN ('paypal','monzo','revolut','wise','cashapp','bank')),
    label         TEXT,
    handle        TEXT,                       -- link apps; NULL for bank
    bank_country  TEXT,                       -- ISO alpha-2, bank only
    bank_fields   TEXT,                       -- AES-GCM ciphertext (base64), bank only
    currency_code TEXT,                       -- optional relevance tag
    is_default    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT payment_handles_shape_check CHECK (
        (kind = 'bank'
            AND bank_country IS NOT NULL
            AND bank_fields  IS NOT NULL
            AND handle       IS NULL)
        OR
        (kind <> 'bank'
            AND handle       IS NOT NULL
            AND bank_country IS NULL
            AND bank_fields  IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_payment_handles_user ON payment_handles (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_handles_one_default
    ON payment_handles (user_id) WHERE is_default = TRUE;

COMMENT ON COLUMN payment_handles.bank_fields IS
    'AES-GCM ciphertext (base64) of the country-specific bank-field JSON. Decrypt ONLY in edge functions via _shared/cryptoTokens.ts; never selected by clients.';

ALTER TABLE payment_handles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payment_handles_owner_select" ON payment_handles;
CREATE POLICY "payment_handles_owner_select" ON payment_handles
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_handles_owner_insert" ON payment_handles;
CREATE POLICY "payment_handles_owner_insert" ON payment_handles
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_handles_owner_update" ON payment_handles;
CREATE POLICY "payment_handles_owner_update" ON payment_handles
    FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_handles_owner_delete" ON payment_handles;
CREATE POLICY "payment_handles_owner_delete" ON payment_handles
    FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Defence-in-depth: clients NEVER read the ciphertext directly. Owner edit
-- re-enters bank details (lowest exposure); debtor reveal goes through the
-- SECURITY DEFINER RPC + edge-fn decrypt.
REVOKE SELECT (bank_fields) ON payment_handles FROM authenticated, anon;

DROP TRIGGER IF EXISTS trg_payment_handles_updated_at ON payment_handles;
CREATE TRIGGER trg_payment_handles_updated_at
    BEFORE UPDATE ON payment_handles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();
