-- STAGED — apply via supabase CLI after review (repo rule: not via MCP).
--
-- pay_debt_from_source hardcoded ROUND(actual_amount * 100) when converting the
-- major-unit payment into bank_accounts.balance_minor. For 3-decimal currencies
-- (OMR: 1 rial = 1000 baisa) that under-debits the account 10x. The client now
-- scales by currencyMinorUnitFactor (constants/Currencies.ts) — 1000 for OMR,
-- 100 otherwise — so this keeps the DB debt-payment path consistent with the
-- client's write/read scale. Behavior for every 2-decimal currency is unchanged.
--
-- Definition below is the LIVE prod function (pulled 2026-07-06) verbatim except:
--   * the account lookup also reads the account's currency into v_minor_factor
--   * v_clamped_minor scales by v_minor_factor instead of the hardcoded 100

CREATE OR REPLACE FUNCTION public.pay_debt_from_source(
    p_user_id uuid,
    p_pot_id uuid,
    p_amount numeric,
    p_account_id uuid DEFAULT NULL::uuid,
    OUT actual_amount numeric,
    OUT new_pot_amount numeric,
    OUT new_wallet_balance numeric,
    OUT new_account_minor bigint
)
RETURNS record
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller        uuid := auth.uid();
    v_pot_balance   numeric;
    v_wallet        numeric;
    v_account_owner uuid;
    v_account_curr  numeric;
    v_minor_factor  integer := 100;
    v_clamped_minor bigint;
BEGIN
    IF v_caller IS NULL OR v_caller <> p_user_id THEN
        RAISE EXCEPTION 'not_authenticated';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'amount_required';
    END IF;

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

    actual_amount := LEAST(p_amount, v_pot_balance);

    UPDATE pots
       SET amount_locked = GREATEST(0, amount_locked - actual_amount)
     WHERE id = p_pot_id
    RETURNING amount_locked INTO new_pot_amount;

    IF p_account_id IS NULL THEN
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
        SELECT user_id,
               COALESCE(balance_minor, 0),
               -- Minor-unit factor for the account's currency: 3-decimal OMR
               -- uses 1000 baisa/rial; every other supported currency uses 100.
               -- Mirrors currencyMinorUnitFactor in constants/Currencies.ts.
               CASE WHEN upper(COALESCE(currency, '')) = 'OMR' THEN 1000 ELSE 100 END
          INTO v_account_owner, v_account_curr, v_minor_factor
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

        v_clamped_minor := ROUND(actual_amount * v_minor_factor)::bigint;

        UPDATE bank_accounts
           SET balance_minor   = COALESCE(balance_minor, 0) - v_clamped_minor,
               last_balance_at = now()
         WHERE id = p_account_id
        RETURNING balance_minor INTO new_account_minor;

        new_wallet_balance := NULL;
    END IF;
END;
$function$;
