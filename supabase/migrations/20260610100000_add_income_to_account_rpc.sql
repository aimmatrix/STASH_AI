-- ============================================================================
-- Migration: Income → bank account support (irregular-income "I got paid")
-- ============================================================================
-- 1. add_income_to_account(): credit-side mirror of apply_transaction_to_account
--    (20260518000003). Same auth + row-lock pattern, but ADDS to balance_minor
--    so AddCashModal can land an irregular payment in a chosen bank account.
--    NOTE: the client excludes CREDIT_CARD accounts from the destination picker
--    (their balance_minor is debt owed, so a deposit means something different).
--
-- 2. Backfill: AddCashModal used to insert positive amounts WITHOUT `type`,
--    which defaults to 'expense' — so the balance trigger SUBTRACTED the cash
--    from profiles.current_account_balance. Re-label those rows as income
--    (expenses are stored negative everywhere in the app, so positive+expense
--    can only come from that path). Balances are NOT retroactively adjusted —
--    the trigger fires on INSERT only and users have long since corrected
--    their wallet manually; we just fix the categorisation going forward.
-- ============================================================================

CREATE OR REPLACE FUNCTION add_income_to_account(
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
        balance_minor = COALESCE(balance_minor, 0) + p_amount_minor,
        last_balance_at = NOW()
    WHERE id = p_account_id
    RETURNING balance_minor INTO new_balance_minor;
END;
$$;

GRANT EXECUTE ON FUNCTION add_income_to_account(uuid, bigint) TO authenticated;

-- Re-label mislabeled Add Cash rows (idempotent). Scoped to category='Income'
-- on purpose: prod also has positive 'Adjustment' / 'Manual Stash' / 'Goal'
-- rows from the wallet-edit and pot flows, which manage balances themselves
-- and shouldn't be counted as income.
UPDATE transactions
   SET type = 'income'
 WHERE amount > 0
   AND type     = 'expense'
   AND category = 'Income';
