-- ============================================================================
-- pay_debt_from_source — atomic debt payment from wallet OR a bank account
-- ============================================================================
-- Decrements the debt pot's amount_locked AND the source balance in one
-- transaction, with locking so concurrent payments can't double-spend.
--
--   Source = wallet  → p_account_id NULL. Validates manual_wallet_balance,
--                      decrements both wallet columns.
--   Source = account → p_account_id set. Validates ownership + non-hidden,
--                      decrements balance_minor.
--
-- Payment amount is CLAMPED to what's actually owed (never overpays the debt).
-- Returns the clamped amount + the new balances so the client can log it.
-- ============================================================================

CREATE OR REPLACE FUNCTION pay_debt_from_source(
    p_user_id    uuid,
    p_pot_id     uuid,
    p_amount     numeric,
    p_account_id uuid DEFAULT NULL,
    OUT actual_amount       numeric,
    OUT new_pot_amount      numeric,
    OUT new_wallet_balance  numeric,
    OUT new_account_minor   bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller        uuid := auth.uid();
    v_pot_balance   numeric;
    v_wallet        numeric;
    v_account_owner uuid;
    v_account_curr  numeric;
    v_clamped_minor bigint;
BEGIN
    IF v_caller IS NULL OR v_caller <> p_user_id THEN
        RAISE EXCEPTION 'not_authenticated';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'amount_required';
    END IF;

    -- Lock the debt pot and validate
    SELECT amount_locked
      INTO v_pot_balance
      FROM pots
     WHERE id = p_pot_id
       AND user_id = p_user_id
       AND goal_type = 'debt_payoff'
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'debt_not_found';
    END IF;

    IF v_pot_balance <= 0 THEN
        RAISE EXCEPTION 'debt_already_paid';
    END IF;

    -- Clamp the payment to what's actually owed
    actual_amount := LEAST(p_amount, v_pot_balance);

    -- Reduce the debt
    UPDATE pots
       SET amount_locked = GREATEST(0, amount_locked - actual_amount)
     WHERE id = p_pot_id
    RETURNING amount_locked INTO new_pot_amount;

    IF p_account_id IS NULL THEN
        -- Wallet source
        SELECT manual_wallet_balance
          INTO v_wallet
          FROM profiles
         WHERE id = p_user_id
         FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'profile_not_found';
        END IF;

        IF v_wallet < actual_amount THEN
            RAISE EXCEPTION 'insufficient_wallet';
        END IF;

        UPDATE profiles
           SET manual_wallet_balance = manual_wallet_balance - actual_amount,
               wallet_balance        = wallet_balance        - actual_amount
         WHERE id = p_user_id
        RETURNING manual_wallet_balance INTO new_wallet_balance;

        new_account_minor := NULL;
    ELSE
        -- Bank-account source: lock + validate ownership
        SELECT user_id, COALESCE(balance_minor, 0)
          INTO v_account_owner, v_account_curr
          FROM bank_accounts
         WHERE id = p_account_id
           AND is_hidden = false
         FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'account_not_found';
        END IF;

        IF v_account_owner <> p_user_id THEN
            RAISE EXCEPTION 'account_not_found';
        END IF;

        v_clamped_minor := ROUND(actual_amount * 100)::bigint;

        UPDATE bank_accounts
           SET balance_minor   = COALESCE(balance_minor, 0) - v_clamped_minor,
               last_balance_at = now()
         WHERE id = p_account_id
        RETURNING balance_minor INTO new_account_minor;

        new_wallet_balance := NULL;
    END IF;
END;
$$;

COMMENT ON FUNCTION pay_debt_from_source(uuid, uuid, numeric, uuid) IS
    'Atomically apply a debt payment: clamps to owed amount, decrements pot and source (wallet or bank_accounts row). RLS-safe via SECURITY DEFINER + auth.uid check.';

GRANT EXECUTE ON FUNCTION pay_debt_from_source(uuid, uuid, numeric, uuid) TO authenticated;
