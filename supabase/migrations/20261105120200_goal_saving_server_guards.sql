-- Goal saving: the server now refuses what the app already refuses.
--
-- record_personal_goal_saving took the app's word for the balance and for the goal
-- still being open, so a stale second device or a direct call could push the wallet
-- negative or add to a reached goal. Same signature and same result shape, two new
-- refusals, both checked AFTER the replay check so a retry of a request that already
-- landed still answers duplicate = true:
--   goal_complete         saved >= target
--   insufficient_balance  typed amount > spendable wallet (returns `available`)
-- The wallet rule matches lib/walletMath: manual_wallet_balance, else wallet_balance.
--
-- Shared goals (record_shared_goal_contribution) are deliberately unchanged: that
-- flow has no balance rule in the app today, so refusing here would be a new product rule.
--
-- Apply by NAME (goal_saving_server_guards), never `supabase db push`, and only with
-- or after the app update that reads these refusals: an older app shows them as a
-- general failure. Grants carry over: CREATE OR REPLACE keeps them.
-- Rollback: re-run the function from 20261008220034_goal_plans.sql.

CREATE OR REPLACE FUNCTION public.record_personal_goal_saving(
    p_goal_id        uuid,
    p_goal_amount    numeric,
    p_source_amount  numeric,
    p_source_currency text,
    p_exchange_rate  numeric,
    p_request_id     uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_uid uuid := auth.uid();
    v_goal goals%ROWTYPE;
    v_profile_currency text;
    v_balance numeric;
    v_contribution_id uuid;
    v_existing goal_contributions%ROWTYPE;
    v_new_total numeric;
BEGIN
    IF v_uid IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
    IF p_request_id IS NULL THEN RETURN jsonb_build_object('error', 'request_id_required'); END IF;
    IF p_goal_amount IS NULL OR NOT (p_goal_amount = p_goal_amount) OR p_goal_amount <= 0 OR p_goal_amount > 10000000
       OR p_source_amount IS NULL OR NOT (p_source_amount = p_source_amount) OR p_source_amount <= 0 OR p_source_amount > 10000000
       OR p_exchange_rate IS NULL OR NOT (p_exchange_rate = p_exchange_rate) OR p_exchange_rate <= 0 THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Saving amount must be greater than zero.');
    END IF;

    -- Replay of a request that already landed: report it, change nothing.
    SELECT * INTO v_existing FROM goal_contributions
    WHERE contributor_id = v_uid AND request_id = p_request_id;
    IF FOUND THEN
        SELECT current_amount INTO v_new_total FROM goals WHERE id = v_existing.goal_id;
        RETURN jsonb_build_object('success', true, 'duplicate', true,
            'contribution_id', v_existing.id, 'recorded_amount', v_existing.amount, 'new_total', v_new_total);
    END IF;

    SELECT * INTO v_goal FROM goals
    WHERE id = p_goal_id AND user_id = v_uid AND COALESCE(is_shared, false) = false
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'goal_not_found', 'message', 'Personal goal not found or not owned by you.');
    END IF;
    IF v_goal.archived_at IS NOT NULL THEN
        RETURN jsonb_build_object('error', 'goal_archived', 'message', 'This goal is archived.');
    END IF;

    IF COALESCE(v_goal.target_amount, 0) > 0 AND COALESCE(v_goal.current_amount, 0) >= v_goal.target_amount THEN
        RETURN jsonb_build_object('error', 'goal_complete', 'message', 'This goal has already reached its target.');
    END IF;

    -- Locked here so two devices cannot both pass the balance check below.
    SELECT COALESCE(NULLIF(currency_code, ''), 'GBP'), COALESCE(manual_wallet_balance, wallet_balance, 0)
    INTO v_profile_currency, v_balance
    FROM profiles WHERE id = v_uid
    FOR UPDATE;
    IF upper(COALESCE(p_source_currency, '')) <> upper(COALESCE(v_profile_currency, '')) THEN
        RETURN jsonb_build_object('error', 'currency_mismatch', 'message', 'Your currency changed. Please review the amount again.');
    END IF;
    IF upper(p_source_currency) = upper(COALESCE(NULLIF(v_goal.currency_code, ''), v_profile_currency))
       AND (abs(p_goal_amount - p_source_amount) > 0.001 OR p_exchange_rate <> 1) THEN
        RETURN jsonb_build_object('error', 'invalid_amount', 'message', 'Amounts in the same currency must match.');
    END IF;

    IF p_source_amount > v_balance THEN
        RETURN jsonb_build_object('error', 'insufficient_balance', 'available', v_balance,
            'message', 'Not enough in your Stash balance.');
    END IF;

    INSERT INTO goal_contributions (goal_id, contributor_id, amount, note, source_amount, source_currency, exchange_rate, request_id)
    VALUES (p_goal_id, v_uid, p_goal_amount, NULL, p_source_amount, upper(p_source_currency), p_exchange_rate, p_request_id)
    ON CONFLICT (contributor_id, request_id) WHERE request_id IS NOT NULL DO NOTHING
    RETURNING id INTO v_contribution_id;

    IF v_contribution_id IS NULL THEN
        -- Lost a race with a concurrent replay of the same request.
        SELECT * INTO v_existing FROM goal_contributions WHERE contributor_id = v_uid AND request_id = p_request_id;
        RETURN jsonb_build_object('success', true, 'duplicate', true,
            'contribution_id', v_existing.id, 'recorded_amount', v_existing.amount, 'new_total', v_goal.current_amount);
    END IF;

    UPDATE goals SET current_amount = COALESCE(current_amount, 0) + p_goal_amount
    WHERE id = p_goal_id
    RETURNING current_amount INTO v_new_total;

    -- Wallet debit in the typed (profile) currency, with adjust_wallet_balance's locking.
    UPDATE profiles
    SET manual_wallet_balance = COALESCE(manual_wallet_balance, 0) - p_source_amount,
        wallet_balance        = COALESCE(wallet_balance, 0)        - p_source_amount
    WHERE id = v_uid;

    -- Audit mirror row (category 'Goal' is excluded from spend), deduped by external_id.
    INSERT INTO transactions (user_id, amount, merchant, category, type, created_at, external_id, currency_code)
    VALUES (v_uid, -p_source_amount, 'Saved to ' || COALESCE(NULLIF(v_goal.name, ''), 'Goal'), 'Goal', 'expense',
            now(), 'goalsave:' || p_request_id::text, upper(p_source_currency))
    ON CONFLICT (user_id, external_id) WHERE external_id IS NOT NULL DO NOTHING;

    RETURN jsonb_build_object(
        'success', true,
        'duplicate', false,
        'contribution_id', v_contribution_id,
        'recorded_amount', p_goal_amount,
        'new_total', v_new_total,
        'goal_reached', v_new_total >= v_goal.target_amount AND COALESCE(v_goal.current_amount, 0) < v_goal.target_amount
    );
END;
$function$;
