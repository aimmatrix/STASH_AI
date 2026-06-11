-- SECURITY: transfer_to_pot / withdraw_from_pot took p_user_id and operated on it
-- (locking/mutating profiles.manual_wallet_balance and pots WHERE user_id=p_user_id)
-- with NO auth.uid() check — unlike the sibling pay_debt_from_source, which guards it.
-- A caller who knew a victim's user_id (exposed as goals.user_id / goal_contributors
-- .user_id in shared goals) plus one of their pot ids could force-move that victim's
-- funds between wallet and pots. Add an owner guard; backend (service_role/postgres)
-- callers are unaffected. Bodies are otherwise unchanged from the live definitions.

CREATE OR REPLACE FUNCTION public.transfer_to_pot(
    p_user_id uuid,
    p_pot_id uuid,
    p_amount numeric,
    OUT new_wallet_balance numeric,
    OUT new_pot_amount numeric
)
RETURNS record
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_current_balance numeric;
    v_rows            int;
BEGIN
    IF NOT (current_user IN ('service_role', 'supabase_admin', 'postgres')
            OR (SELECT auth.uid()) = p_user_id) THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    SELECT manual_wallet_balance
    INTO   v_current_balance
    FROM   profiles
    WHERE  id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found';
    END IF;

    IF v_current_balance < p_amount THEN
        RAISE EXCEPTION 'Insufficient funds';
    END IF;

    UPDATE profiles
    SET
        manual_wallet_balance = manual_wallet_balance - p_amount,
        wallet_balance        = wallet_balance        - p_amount
    WHERE  id = p_user_id
    RETURNING manual_wallet_balance INTO new_wallet_balance;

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
$function$;

CREATE OR REPLACE FUNCTION public.withdraw_from_pot(
    p_user_id uuid,
    p_pot_id uuid,
    p_amount numeric,
    OUT new_wallet_balance numeric,
    OUT new_pot_amount numeric,
    OUT actual_amount numeric
)
RETURNS record
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_amount_locked numeric;
BEGIN
    IF NOT (current_user IN ('service_role', 'supabase_admin', 'postgres')
            OR (SELECT auth.uid()) = p_user_id) THEN
        RAISE EXCEPTION 'Not authorized';
    END IF;

    SELECT amount_locked
    INTO   v_amount_locked
    FROM   pots
    WHERE  id = p_pot_id
      AND  user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pot not found or access denied';
    END IF;

    actual_amount := LEAST(p_amount, v_amount_locked);

    IF actual_amount <= 0 THEN
        RAISE EXCEPTION 'Pot is empty';
    END IF;

    UPDATE pots
    SET    amount_locked = amount_locked - actual_amount
    WHERE  id = p_pot_id
    RETURNING amount_locked INTO new_pot_amount;

    UPDATE profiles
    SET
        manual_wallet_balance = manual_wallet_balance + actual_amount,
        wallet_balance        = wallet_balance        + actual_amount
    WHERE  id = p_user_id
    RETURNING manual_wallet_balance INTO new_wallet_balance;
END;
$function$;
