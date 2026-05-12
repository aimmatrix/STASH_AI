-- ============================================================================
-- Migration: Manual expense account picker support
-- ============================================================================
-- transactions.bank_account_id already exists in the bank-connections migration;
-- keep this idempotent for environments restored from partial migration sets.
-- The RPC lets the app apply a manually logged expense to a selected account
-- with a row lock so concurrent spends cannot clobber balance_minor.
-- ============================================================================

ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS bank_account_id UUID
        REFERENCES bank_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_bank_account_id
    ON transactions(bank_account_id)
    WHERE bank_account_id IS NOT NULL;

CREATE OR REPLACE FUNCTION apply_transaction_to_account(
    p_account_id uuid,
    p_amount_minor bigint,
    OUT new_balance_minor bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_owner_id uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Amount must be greater than zero';
    END IF;

    SELECT user_id
    INTO v_owner_id
    FROM bank_accounts
    WHERE id = p_account_id
      AND is_hidden = false
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Bank account not found';
    END IF;

    IF v_owner_id <> auth.uid() THEN
        RAISE EXCEPTION 'Bank account not found';
    END IF;

    UPDATE bank_accounts
    SET
        balance_minor = COALESCE(balance_minor, 0) - p_amount_minor,
        last_balance_at = NOW()
    WHERE id = p_account_id
    RETURNING balance_minor INTO new_balance_minor;
END;
$$;

GRANT EXECUTE ON FUNCTION apply_transaction_to_account(uuid, bigint) TO authenticated;
