-- ============================================================================
-- Manual Credit Cards
-- ============================================================================
-- Manual cards reuse the existing bank_connections / bank_accounts shape:
--   • one sentinel bank_connections row per user with provider='manual'
--   • one bank_accounts row per card with account_type='CREDIT_CARD'
--   • bank_accounts.is_manual gates future sync code away from user-entered rows
-- ============================================================================

DO $$
DECLARE
    v_constraint_name TEXT;
BEGIN
    SELECT conname
      INTO v_constraint_name
      FROM pg_constraint
     WHERE conrelid = 'bank_connections'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%provider%'
       AND pg_get_constraintdef(oid) LIKE '%truelayer%'
     LIMIT 1;

    IF v_constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE bank_connections DROP CONSTRAINT %I', v_constraint_name);
    END IF;
END $$;

ALTER TABLE bank_connections
    ADD CONSTRAINT bank_connections_provider_check
    CHECK (provider IN ('truelayer', 'plaid', 'stripe_fc', 'mono', 'flutterwave', 'manual'));

ALTER TABLE bank_accounts
    ADD COLUMN IF NOT EXISTS is_manual BOOLEAN NOT NULL DEFAULT false;

UPDATE bank_accounts a
   SET is_manual = true
  FROM bank_connections c
 WHERE a.connection_id = c.id
   AND c.provider = 'manual'
   AND a.is_manual = false;

CREATE INDEX IF NOT EXISTS idx_bank_accounts_manual_cards
    ON bank_accounts (user_id, is_manual)
    WHERE account_type = 'CREDIT_CARD';

CREATE OR REPLACE FUNCTION ensure_manual_bank_connection(p_user_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_connection_id UUID;
BEGIN
    IF v_caller IS NULL OR v_caller <> p_user_id THEN
        RAISE EXCEPTION 'not_authenticated';
    END IF;

    SELECT id
      INTO v_connection_id
      FROM bank_connections
     WHERE user_id = p_user_id
       AND provider = 'manual'
       AND status <> 'revoked'
     ORDER BY created_at ASC
     LIMIT 1;

    IF v_connection_id IS NOT NULL THEN
        RETURN v_connection_id;
    END IF;

    INSERT INTO bank_connections (
        user_id,
        provider,
        provider_connection_id,
        institution_id,
        institution_name,
        institution_logo_url,
        status,
        sync_in_progress,
        last_synced_at
    )
    VALUES (
        p_user_id,
        'manual',
        'manual:' || p_user_id::TEXT,
        'manual',
        'Manual cards',
        NULL,
        'active',
        false,
        NULL
    )
    RETURNING id INTO v_connection_id;

    RETURN v_connection_id;
END;
$$;

COMMENT ON FUNCTION ensure_manual_bank_connection(UUID) IS
    'Returns or creates the caller-owned sentinel bank_connections row for manually tracked credit cards.';

GRANT EXECUTE ON FUNCTION ensure_manual_bank_connection(UUID) TO authenticated;
