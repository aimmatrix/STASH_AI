-- ============================================================
-- Atomic wallet RPC functions
-- Replaces the client-side read-then-write pattern with
-- single-transaction SQL functions, eliminating the race
-- condition where two concurrent writes could corrupt balances.
-- ============================================================

-- ============================================================
-- transfer_to_pot
--   Atomically moves p_amount from the user's wallet into a pot.
--   Raises an exception (and rolls back) if funds are insufficient
--   or the pot doesn't belong to the user.
-- ============================================================
CREATE OR REPLACE FUNCTION transfer_to_pot(
    p_user_id uuid,
    p_pot_id  uuid,
    p_amount  numeric,
    OUT new_wallet_balance numeric,
    OUT new_pot_amount     numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_current_balance numeric;
    v_rows            int;
BEGIN
    -- 1. Lock the profile row for the duration of this transaction
    --    so no concurrent write can read a stale balance.
    SELECT manual_wallet_balance
    INTO   v_current_balance
    FROM   profiles
    WHERE  id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    -- 2. Reject if insufficient funds
    IF v_current_balance < p_amount THEN
        RAISE EXCEPTION 'Insufficient funds';
    END IF;

    -- 3. Deduct from both wallet columns in one atomic UPDATE
    UPDATE profiles
    SET
        manual_wallet_balance = manual_wallet_balance - p_amount,
        wallet_balance        = wallet_balance        - p_amount
    WHERE  id = p_user_id
    RETURNING manual_wallet_balance INTO new_wallet_balance;

    -- 4. Add to pot — WHERE includes user_id to enforce ownership
    UPDATE pots
    SET    amount_locked = amount_locked + p_amount
    WHERE  id = p_pot_id
      AND  user_id = p_user_id
    RETURNING amount_locked INTO new_pot_amount;

    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
        RAISE EXCEPTION 'Pot not found or access denied';
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION transfer_to_pot(uuid, uuid, numeric) TO authenticated;


-- ============================================================
-- withdraw_from_pot
--   Atomically moves funds from a pot back into the user's wallet.
--   The withdrawal amount is clamped to what's actually in the pot
--   (never goes negative). Raises if the pot is already empty.
--   Returns the clamped actual_amount so the caller can log it
--   accurately in the audit trail.
-- ============================================================
CREATE OR REPLACE FUNCTION withdraw_from_pot(
    p_user_id     uuid,
    p_pot_id      uuid,
    p_amount      numeric,
    OUT new_wallet_balance numeric,
    OUT new_pot_amount     numeric,
    OUT actual_amount      numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_amount_locked numeric;
BEGIN
    -- 1. Lock the pot row and verify ownership in a single SELECT
    SELECT amount_locked
    INTO   v_amount_locked
    FROM   pots
    WHERE  id = p_pot_id
      AND  user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pot not found or access denied';
    END IF;

    -- 2. Clamp withdrawal to what is actually available
    actual_amount := LEAST(p_amount, v_amount_locked);

    -- 3. Guard against an empty pot
    IF actual_amount <= 0 THEN
        RAISE EXCEPTION 'Pot is empty';
    END IF;

    -- 4. Subtract clamped amount from pot
    UPDATE pots
    SET    amount_locked = amount_locked - actual_amount
    WHERE  id = p_pot_id
    RETURNING amount_locked INTO new_pot_amount;

    -- 5. Add clamped amount to both wallet columns in one atomic UPDATE
    UPDATE profiles
    SET
        manual_wallet_balance = manual_wallet_balance + actual_amount,
        wallet_balance        = wallet_balance        + actual_amount
    WHERE  id = p_user_id
    RETURNING manual_wallet_balance INTO new_wallet_balance;
END;
$$;

GRANT EXECUTE ON FUNCTION withdraw_from_pot(uuid, uuid, numeric) TO authenticated;
