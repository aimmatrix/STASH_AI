-- A hidden account ("Hide from totals") is still the user's account. Both
-- balance RPCs refused it (`AND is_hidden = false`), and they are also the
-- reversal path for editing or deleting a spend (lib/transactionEdit.ts) and
-- for settling a queued offline spend (lib/offlineQueue.ts). So once an
-- account was hidden, its spends could no longer be edited or deleted, and a
-- spend queued against it never settled. New spends can't pick a hidden
-- account anyway (lib/accountOptions.ts filters is_hidden). Ownership is
-- still checked. Bodies are the live definitions (pulled 2026-09-28) minus
-- that one filter; CREATE OR REPLACE keeps the existing grants.
-- pay_debt_from_source keeps its filter: paying a debt is always a new action.

CREATE OR REPLACE FUNCTION public.apply_transaction_to_account(p_account_id uuid, p_amount_minor bigint, OUT new_balance_minor bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_owner_id uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;
    IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Amount must be greater than zero';
    END IF;

    SELECT user_id INTO v_owner_id
    FROM bank_accounts
    WHERE id = p_account_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Bank account not found';
    END IF;
    IF v_owner_id <> auth.uid() THEN
        RAISE EXCEPTION 'Bank account not found';
    END IF;

    UPDATE bank_accounts
    SET balance_minor = COALESCE(balance_minor, 0) - p_amount_minor,
        last_balance_at = NOW()
    WHERE id = p_account_id
    RETURNING balance_minor INTO new_balance_minor;
END;
$function$;

CREATE OR REPLACE FUNCTION public.add_income_to_account(p_account_id uuid, p_amount_minor bigint, OUT new_balance_minor bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_owner_id uuid;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;
    IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Amount must be greater than zero';
    END IF;

    SELECT user_id INTO v_owner_id
    FROM bank_accounts
    WHERE id = p_account_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Bank account not found';
    END IF;
    IF v_owner_id <> auth.uid() THEN
        RAISE EXCEPTION 'Bank account not found';
    END IF;

    UPDATE bank_accounts
    SET balance_minor = COALESCE(balance_minor, 0) + p_amount_minor,
        last_balance_at = NOW()
    WHERE id = p_account_id
    RETURNING balance_minor INTO new_balance_minor;
END;
$function$;
