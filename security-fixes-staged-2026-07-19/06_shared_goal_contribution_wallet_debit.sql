-- Fix (money integrity, HIGH): add_shared_goal_contribution credits the goal
-- with a client-supplied p_amount and does NO server-side wallet debit — the
-- wallet deduction is a separate, non-fatal client step. So a member can call
-- rpc('add_shared_goal_contribution',{p_amount: 1e6}) directly and inflate the
-- goal (and distort every member's displayed share) without paying.
--
-- Fix: debit the caller's wallet server-side and atomically inside the RPC, and
-- bind the goal credit to the money paid so you can't credit more than you move.
--
-- COORDINATED CHANGE: the client must STOP its separate adjust_wallet_balance
-- debit or contributions will double-debit. See
-- 06_shared_goal_client_coordination.md — deploy this migration and that client
-- build together.
--
-- Residual (documented): p_exchange_rate is still client-supplied for
-- cross-currency contributions, so a spoofed rate can still credit more goal per
-- unit paid. Same-currency contributions are now forced to rate = 1 (the common
-- case). Fully closing cross-currency requires a trusted server FX source.
--
-- Pulled live 2026-07-19 (pg_get_functiondef) — this preserves the exact
-- membership/validation/return shape and only adds the debit + binding.

CREATE OR REPLACE FUNCTION public.add_shared_goal_contribution(
    p_goal_id uuid,
    p_amount numeric,
    p_note text DEFAULT NULL::text,
    p_source_amount numeric DEFAULT NULL::numeric,
    p_source_currency text DEFAULT NULL::text,
    p_exchange_rate numeric DEFAULT NULL::numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $function$
DECLARE
    v_caller            UUID    := auth.uid();
    v_goal              goals%ROWTYPE;
    v_is_member         BOOLEAN := false;
    v_new_total         NUMERIC;
    v_contribution_id   UUID;
    v_source_amount     NUMERIC;
    v_source_currency   TEXT;
    v_exchange_rate     NUMERIC;
    v_wallet            NUMERIC;
BEGIN
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND is_shared = true;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'goal_not_found', 'message', 'Shared goal not found.');
    END IF;

    IF v_goal.user_id = v_caller THEN
        v_is_member := true;
    ELSE
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('error', 'not_a_member', 'message', 'You are not a contributor of this goal.');
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Contribution amount must be greater than zero.');
    END IF;

    v_source_currency := COALESCE(NULLIF(UPPER(TRIM(p_source_currency)), ''), v_goal.currency_code);
    v_source_amount   := COALESCE(p_source_amount, p_amount);
    v_exchange_rate   := COALESCE(p_exchange_rate, 1);

    -- Can't spoof the rate for same-currency contributions (the common case).
    IF v_source_currency = v_goal.currency_code THEN
        v_exchange_rate := 1;
    END IF;

    IF v_exchange_rate <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_rate', 'message', 'Exchange rate must be positive.');
    END IF;
    IF v_source_amount <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Source amount must be positive.');
    END IF;

    -- Bind the goal credit (goal currency) to the money paid (source currency at
    -- the rate) so a caller can't credit a large p_amount while paying little.
    IF ABS(p_amount - (v_source_amount * v_exchange_rate)) > 0.01 THEN
        RETURN jsonb_build_object('error', 'amount_mismatch',
            'message', 'Contribution amount does not match the paid amount at the given rate.');
    END IF;

    -- Funds guard: adjust_wallet_balance has NO non-negative floor, so without this
    -- the debit is only cosmetic — a member could still credit an arbitrarily large
    -- p_amount (driving their tracked wallet negative) and inflate the shared goal,
    -- distorting every member's displayed share. Require the tracked wallet to cover
    -- the contribution. Lock the row so this serializes with the debit below.
    --
    -- UX TRADEOFF (decide before applying): the tracked wallet is a self-reported
    -- manual balance, so this blocks a contribution larger than that tracked figure
    -- even if the user really paid from a bank card. If that is too strict for your
    -- flow, drop this block and instead add a non-negative floor inside
    -- adjust_wallet_balance — but do NOT ship 06 with neither, or the debit does not
    -- constrain the credit.
    SELECT COALESCE(manual_wallet_balance, wallet_balance, 0) INTO v_wallet
      FROM profiles WHERE id = v_caller FOR UPDATE;
    IF v_wallet IS NULL OR v_wallet < v_source_amount THEN
        RETURN jsonb_build_object('error', 'insufficient_funds',
            'message', 'Not enough in your wallet to contribute this amount.');
    END IF;

    -- Debit the caller's wallet atomically (row-locked). This is what makes the
    -- goal credit require real money leaving the caller. v_source_amount is in the
    -- caller's own currency, matching their wallet. adjust_wallet_balance re-checks
    -- authorization and locks the profile row.
    PERFORM public.adjust_wallet_balance(v_caller, -v_source_amount);

    UPDATE goals SET current_amount = current_amount + p_amount
     WHERE id = p_goal_id RETURNING current_amount INTO v_new_total;

    INSERT INTO goal_contributions (
        goal_id, contributor_id, amount, note,
        source_amount, source_currency, exchange_rate
    )
    VALUES (
        p_goal_id, v_caller, p_amount, p_note,
        v_source_amount, v_source_currency, v_exchange_rate
    )
    RETURNING id INTO v_contribution_id;

    RETURN jsonb_build_object(
        'success', true,
        'new_total', v_new_total,
        'contribution_amount', p_amount,
        'goal_id', p_goal_id,
        'goal_currency', v_goal.currency_code,
        'source_amount', v_source_amount,
        'source_currency', v_source_currency,
        'exchange_rate', v_exchange_rate,
        'contribution_id', v_contribution_id
    );
END;
$function$;
