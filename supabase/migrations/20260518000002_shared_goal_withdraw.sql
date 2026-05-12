-- ============================================================================
-- Shared Goal Member Withdrawals
-- ============================================================================
-- Adds a goal-currency shared withdrawal RPC for the mobile detail screen.
-- It only lets a member withdraw their own remaining contribution slices, logs
-- the immutable goal_withdrawals rows, and adds a negative goal_contributions
-- history row so get_shared_goal_detail renders the withdrawal immediately.
-- ============================================================================

CREATE OR REPLACE FUNCTION withdraw_shared_goal_contribution(
    p_goal_id UUID,
    p_amount NUMERIC DEFAULT NULL,
    p_contribution_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_goal goals%ROWTYPE;
    v_is_member BOOLEAN := false;
    v_contrib goal_contributions%ROWTYPE;
    v_available NUMERIC := 0;
    v_remaining NUMERIC := 0;
    v_take NUMERIC := 0;
    v_withdrawn NUMERIC := 0;
    v_source_withdrawn NUMERIC := 0;
    v_source_currency TEXT := 'GBP';
    v_exchange_rate NUMERIC := 1;
    v_new_total NUMERIC;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT *
      INTO v_goal
      FROM goals
     WHERE id = p_goal_id
       AND is_shared = true
     FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'error', 'goal_not_found',
            'message', 'Shared goal not found.'
        );
    END IF;

    IF v_goal.user_id = v_caller THEN
        v_is_member := true;
    ELSE
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors
             WHERE goal_id = p_goal_id
               AND user_id = v_caller
        ) INTO v_is_member;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object(
            'error', 'not_a_member',
            'message', 'You are not a member of this goal.'
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM goal_payout_requests r
         WHERE r.goal_id = p_goal_id
           AND r.status = 'pending'
    ) THEN
        RETURN jsonb_build_object(
            'error', 'pending_payout',
            'message', 'Withdrawals are blocked while a group payout is pending.'
        );
    END IF;

    SELECT COALESCE(SUM(amount - COALESCE(withdrawn_amount, 0)), 0)
      INTO v_available
      FROM goal_contributions
     WHERE goal_id = p_goal_id
       AND contributor_id = v_caller
       AND amount > 0
       AND COALESCE(withdrawn_amount, 0) < amount;

    IF p_contribution_id IS NOT NULL THEN
        SELECT *
          INTO v_contrib
          FROM goal_contributions
         WHERE id = p_contribution_id
           AND goal_id = p_goal_id
           AND contributor_id = v_caller
           AND amount > 0
         FOR UPDATE;

        IF NOT FOUND THEN
            RETURN jsonb_build_object(
                'error', 'contribution_not_found',
                'message', 'Contribution not found, not yours, or already unavailable.'
            );
        END IF;

        v_remaining := v_contrib.amount - COALESCE(v_contrib.withdrawn_amount, 0);
        IF v_remaining <= 0 THEN
            RETURN jsonb_build_object(
                'error', 'already_withdrawn',
                'message', 'This contribution has already been fully withdrawn.'
            );
        END IF;

        v_take := v_remaining;
        v_withdrawn := v_take;
        v_source_withdrawn := v_take / v_contrib.exchange_rate;
        v_source_currency := v_contrib.source_currency;
        v_exchange_rate := v_contrib.exchange_rate;

        UPDATE goal_contributions
           SET withdrawn_amount = amount,
               withdrawn_source_amount = source_amount,
               fully_withdrawn_at = now()
         WHERE id = v_contrib.id;

        INSERT INTO goal_withdrawals (
            goal_id, withdrawer_id, contribution_id,
            amount, source_amount, source_currency, exchange_rate
        )
        VALUES (
            p_goal_id, v_caller, v_contrib.id,
            v_take, v_source_withdrawn, v_source_currency, v_exchange_rate
        );
    ELSE
        IF p_amount IS NULL OR p_amount <= 0 THEN
            RETURN jsonb_build_object(
                'error', 'invalid_amount',
                'message', 'Withdraw amount must be greater than zero.'
            );
        END IF;

        IF p_amount > COALESCE(v_goal.current_amount, 0) THEN
            RETURN jsonb_build_object(
                'error', 'insufficient_balance',
                'message', 'Withdraw amount exceeds the goal balance.',
                'available', COALESCE(v_goal.current_amount, 0)
            );
        END IF;

        IF p_amount > v_available THEN
            RETURN jsonb_build_object(
                'error', 'insufficient_available',
                'message', 'You can only withdraw your own net contributions.',
                'available', v_available
            );
        END IF;

        FOR v_contrib IN
            SELECT *
              FROM goal_contributions
             WHERE goal_id = p_goal_id
               AND contributor_id = v_caller
               AND amount > 0
               AND COALESCE(withdrawn_amount, 0) < amount
             ORDER BY created_at ASC
             FOR UPDATE
        LOOP
            EXIT WHEN v_withdrawn >= p_amount;

            v_remaining := v_contrib.amount - COALESCE(v_contrib.withdrawn_amount, 0);
            v_take := LEAST(v_remaining, p_amount - v_withdrawn);

            IF COALESCE(v_contrib.withdrawn_amount, 0) + v_take >= v_contrib.amount THEN
                UPDATE goal_contributions
                   SET withdrawn_amount = amount,
                       withdrawn_source_amount = source_amount,
                       fully_withdrawn_at = now()
                 WHERE id = v_contrib.id;
            ELSE
                UPDATE goal_contributions
                   SET withdrawn_amount = COALESCE(withdrawn_amount, 0) + v_take,
                       withdrawn_source_amount = COALESCE(withdrawn_source_amount, 0) + (v_take / v_contrib.exchange_rate)
                 WHERE id = v_contrib.id;
            END IF;

            INSERT INTO goal_withdrawals (
                goal_id, withdrawer_id, contribution_id,
                amount, source_amount, source_currency, exchange_rate
            )
            VALUES (
                p_goal_id, v_caller, v_contrib.id,
                v_take, v_take / v_contrib.exchange_rate, v_contrib.source_currency, v_contrib.exchange_rate
            );

            v_withdrawn := v_withdrawn + v_take;
            v_source_withdrawn := v_source_withdrawn + (v_take / v_contrib.exchange_rate);
            v_source_currency := v_contrib.source_currency;
            v_exchange_rate := v_contrib.exchange_rate;
        END LOOP;
    END IF;

    UPDATE goals
       SET current_amount = GREATEST(0, COALESCE(current_amount, 0) - v_withdrawn)
     WHERE id = p_goal_id
    RETURNING current_amount INTO v_new_total;

    INSERT INTO goal_contributions (
        goal_id,
        contributor_id,
        amount,
        note,
        source_amount,
        source_currency,
        exchange_rate
    )
    VALUES (
        p_goal_id,
        v_caller,
        -ABS(v_withdrawn),
        'Withdrawal',
        -ABS(v_source_withdrawn),
        v_source_currency,
        v_exchange_rate
    );

    RETURN jsonb_build_object(
        'success', true,
        'new_total', v_new_total,
        'withdrawn', v_withdrawn,
        'refunded_source_amount', v_source_withdrawn,
        'refunded_source_currency', v_source_currency
    );
END;
$$;

COMMENT ON FUNCTION withdraw_shared_goal_contribution(UUID, NUMERIC, UUID) IS
    'Withdraws the caller''s own net contribution from a shared goal and logs a negative history row.';

GRANT EXECUTE ON FUNCTION withdraw_shared_goal_contribution(UUID, NUMERIC, UUID) TO authenticated;
