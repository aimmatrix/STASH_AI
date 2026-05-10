-- ============================================================================
-- Migration: Goal Withdrawals — personal-goal slice
-- ============================================================================
--
-- Implements spec sections 1.1 + 1.2 (personal-goal parts only).
--
-- Spec reference: docs/superpowers/specs/2026-05-03-goal-withdrawals-design.md
--
-- What this migration adds (personal-goal parts):
--   1. goal_contributions: withdrawal-tracking columns + per-contributor index
--      (spec 1.1). `withdrawn_source_amount` is semantically in the
--      contribution's source_currency; for personal goals source_amount =
--      amount and rate = 1, so the two columns stay in lock-step.
--   2. goal_withdrawals table (spec 1.2) — audit log of every refund.
--   3. add_personal_goal_savings(...) RPC — the successor to the inline
--      UPDATE goals + INSERT transactions path; writes a contribution row so
--      the save is reversible.
--   4. withdraw_personal_goal(...) RPC — two modes:
--      (a) free-amount, FIFO across caller's contributions oldest-first;
--      (b) specific-row undo by contribution_id.
--
-- What this migration DEFERS to a later PR (shared-goal payout consent):
--   • goal_payout_requests / goal_payout_responses tables.
--   • withdraw_shared_contribution / initiate_goal_payout /
--     respond_to_goal_payout / cancel_goal_payout / remove_goal_contributor
--     RPCs.
--   • The `payout_request_id` column on goal_withdrawals is added here
--     (NULLable, no FK yet) so the next PR can attach the FK without a
--     destructive column add.
--
-- Ordering within this file (forward-ref safe):
--   1. goal_contributions ALTER
--   2. goal_withdrawals CREATE (+ RLS + indexes)
--   3. add_personal_goal_savings RPC
--   4. withdraw_personal_goal RPC
-- ============================================================================


-- ── 1. goal_contributions: withdrawal-tracking columns ─────────────────────

ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS withdrawn_amount        NUMERIC NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS withdrawn_source_amount NUMERIC NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS fully_withdrawn_at      TIMESTAMPTZ NULL;

COMMENT ON COLUMN goal_contributions.withdrawn_amount IS
    'Sum of goal-currency withdrawals against this contribution. '
    'Row is fully refunded when withdrawn_amount >= amount.';

COMMENT ON COLUMN goal_contributions.withdrawn_source_amount IS
    'Sum of source-currency withdrawals against this contribution. '
    'Mirror of withdrawn_amount in source_currency for round-trip accounting. '
    'For personal goals (rate=1) this column stays identical to withdrawn_amount.';

COMMENT ON COLUMN goal_contributions.fully_withdrawn_at IS
    'Stamped on the slice that brings withdrawn_amount up to amount. '
    'Lets the UI move fully-refunded rows under a "Show withdrawn" disclosure.';

CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal_contributor_created
    ON goal_contributions (goal_id, contributor_id, created_at);


-- ── 2. goal_withdrawals table ──────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS goal_withdrawals (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id            UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    withdrawer_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    contribution_id    UUID NOT NULL REFERENCES goal_contributions(id) ON DELETE CASCADE,
    -- Goal-currency amount coming OFF the goal total.
    amount             NUMERIC NOT NULL CHECK (amount > 0),
    -- Amount credited back to the withdrawer's wallet, in their source currency.
    source_amount      NUMERIC NOT NULL CHECK (source_amount > 0),
    source_currency    TEXT    NOT NULL,
    -- Frozen at the original contribution's rate (spec Q3). For personal
    -- goals this is always 1; the column is kept NOT NULL so the contract is
    -- the same for the future shared-goal withdrawals migration.
    exchange_rate      NUMERIC NOT NULL CHECK (exchange_rate > 0),
    -- NULLable forward-ref to goal_payout_requests.id. The referenced table
    -- ships in the shared-goal payout-consent PR; until then this column is
    -- unconstrained and always NULL.
    payout_request_id  UUID NULL,
    note               TEXT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE goal_withdrawals IS
    'Immutable audit log of every withdrawal/undo/auto-refund against a goal. '
    'Written exclusively by SECURITY DEFINER RPCs (withdraw_personal_goal, '
    'and shared-goal counterparts in a follow-up migration).';

COMMENT ON COLUMN goal_withdrawals.payout_request_id IS
    'NULL for per-member and personal withdrawals. Will point to '
    'goal_payout_requests.id once the shared-goal consent flow ships.';

CREATE INDEX IF NOT EXISTS idx_goal_withdrawals_goal
    ON goal_withdrawals (goal_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_goal_withdrawals_withdrawer
    ON goal_withdrawals (withdrawer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_goal_withdrawals_contribution
    ON goal_withdrawals (contribution_id);


ALTER TABLE goal_withdrawals ENABLE ROW LEVEL SECURITY;

-- SELECT: callers only see their own withdrawals. Shared-goal members viewing
-- another member's withdrawals is deferred to the same follow-up PR that
-- ships the payout-consent flow (alongside the wider visibility policy).
CREATE POLICY "goal_withdrawals_select_self"
    ON goal_withdrawals
    FOR SELECT
    TO authenticated
    USING (withdrawer_id = auth.uid());

COMMENT ON POLICY "goal_withdrawals_select_self" ON goal_withdrawals IS
    'Personal-goal slice: users see only their own refund history. '
    'Broader member visibility lands with the shared-goal payout flow.';

-- INSERT / UPDATE / DELETE: no policy → only SECURITY DEFINER functions can
-- write. This matches the pattern on goal_contributions where mutating the
-- audit log from the client would be a data-integrity hole.


-- ============================================================================
-- 3. add_personal_goal_savings(p_goal_id, p_amount) RPC
--
-- Successor to the inline `UPDATE goals + INSERT transactions` path for
-- personal goals. Writes a goal_contributions row in the same transaction as
-- the goal-total bump so the save is reversible. The client is still
-- responsible for writing the wallet `transactions` row (matches the existing
-- useGoals.addSavings contract and keeps the balance trigger pointed at the
-- user's profile, not the caller).
-- ============================================================================

CREATE OR REPLACE FUNCTION add_personal_goal_savings(
    p_goal_id UUID,
    p_amount  NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller          UUID := auth.uid();
    v_goal            goals%ROWTYPE;
    v_new_total       NUMERIC;
    v_contribution_id UUID;
    v_source_currency TEXT;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object(
            'error',   'invalid_amount',
            'message', 'Saving amount must be greater than zero.'
        );
    END IF;

    -- Validate ownership and personal-goal scope.
    SELECT * INTO v_goal
      FROM goals
     WHERE id = p_goal_id
       AND user_id = v_caller
       AND COALESCE(is_shared, false) = false;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'error',   'goal_not_found',
            'message', 'Personal goal not found or not owned by you.'
        );
    END IF;

    -- Derive the source_currency that the withdrawal RPC will need later.
    -- For personal goals the contributor's currency always matches the goal
    -- currency (rate=1). We read from profiles rather than goals because
    -- goals.currency_code is delivered by the multi-currency migration on a
    -- different track and is not guaranteed to exist here.
    SELECT COALESCE(NULLIF(currency_code, ''), 'USD')
      INTO v_source_currency
      FROM profiles
     WHERE id = v_caller;

    v_source_currency := COALESCE(v_source_currency, 'USD');

    -- Bump the goal total.
    UPDATE goals
       SET current_amount = COALESCE(current_amount, 0) + p_amount
     WHERE id = p_goal_id
    RETURNING current_amount INTO v_new_total;

    -- Write the contribution row. The withdrawn_* / fully_withdrawn_at
    -- columns default to 0 / 0 / NULL so the row is 100% refundable.
    INSERT INTO goal_contributions (goal_id, contributor_id, amount, note)
    VALUES (p_goal_id, v_caller, p_amount, NULL)
    RETURNING id INTO v_contribution_id;

    RETURN jsonb_build_object(
        'success',         true,
        'new_total',       v_new_total,
        'contribution_id', v_contribution_id,
        'source_currency', v_source_currency,
        'goal_reached',    v_new_total >= v_goal.target_amount
                           AND COALESCE(v_goal.current_amount, 0) < v_goal.target_amount
    );
END;
$$;

COMMENT ON FUNCTION add_personal_goal_savings(UUID, NUMERIC) IS
    'Atomically bumps a personal goal total and logs a goal_contributions '
    'row so the save is reversible via withdraw_personal_goal.';

GRANT EXECUTE ON FUNCTION add_personal_goal_savings(UUID, NUMERIC) TO authenticated;


-- ============================================================================
-- 4. withdraw_personal_goal(p_goal_id, p_amount, p_contribution_id) RPC
--
-- Two modes (spec section 2.2):
--   • Free-amount (p_contribution_id IS NULL):
--       FIFO-slice across the caller's contributions to this goal oldest
--       first. Each slice inserts a goal_withdrawals row and bumps the
--       contribution's withdrawn_amount.
--   • Specific-row (p_contribution_id IS NOT NULL):
--       Refund (amount - withdrawn_amount) on the supplied row. p_amount is
--       ignored in this mode so the client doesn't need to compute the
--       remaining available.
--
-- For personal goals exchange_rate is always 1 and source_currency is the
-- caller's profile currency.
-- ============================================================================

CREATE OR REPLACE FUNCTION withdraw_personal_goal(
    p_goal_id         UUID,
    p_amount          NUMERIC DEFAULT NULL,
    p_contribution_id UUID    DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller          UUID := auth.uid();
    v_goal            goals%ROWTYPE;
    v_source_currency TEXT;
    v_contrib         goal_contributions%ROWTYPE;
    v_avail           NUMERIC;
    v_take            NUMERIC;
    v_remaining       NUMERIC;
    v_refunded        NUMERIC := 0;
    v_new_total       NUMERIC;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    -- Validate ownership and personal-goal scope.
    SELECT * INTO v_goal
      FROM goals
     WHERE id = p_goal_id
       AND user_id = v_caller
       AND COALESCE(is_shared, false) = false;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'error',   'goal_not_found',
            'message', 'Personal goal not found or not owned by you.'
        );
    END IF;

    SELECT COALESCE(NULLIF(currency_code, ''), 'USD')
      INTO v_source_currency
      FROM profiles
     WHERE id = v_caller;

    v_source_currency := COALESCE(v_source_currency, 'USD');


    -- ── Mode A: specific-row undo ─────────────────────────────────────────
    IF p_contribution_id IS NOT NULL THEN
        SELECT * INTO v_contrib
          FROM goal_contributions
         WHERE id = p_contribution_id
           AND goal_id = p_goal_id
           AND contributor_id = v_caller
           FOR UPDATE;

        IF NOT FOUND THEN
            RETURN jsonb_build_object(
                'error',   'contribution_not_found',
                'message', 'Contribution not found, not yours, or not on this goal.'
            );
        END IF;

        v_remaining := v_contrib.amount - COALESCE(v_contrib.withdrawn_amount, 0);

        IF v_remaining <= 0 THEN
            RETURN jsonb_build_object(
                'error',   'already_withdrawn',
                'message', 'This contribution has already been fully refunded.'
            );
        END IF;

        UPDATE goal_contributions
           SET withdrawn_amount        = amount,
               withdrawn_source_amount = amount,
               fully_withdrawn_at      = now()
         WHERE id = v_contrib.id;

        INSERT INTO goal_withdrawals
            (goal_id, withdrawer_id, contribution_id,
             amount, source_amount, source_currency, exchange_rate)
        VALUES
            (p_goal_id, v_caller, v_contrib.id,
             v_remaining, v_remaining, v_source_currency, 1);

        UPDATE goals
           SET current_amount = COALESCE(current_amount, 0) - v_remaining
         WHERE id = p_goal_id
        RETURNING current_amount INTO v_new_total;

        RETURN jsonb_build_object(
            'success',                 true,
            'refunded_amount',         v_remaining,
            'refunded_source_amount',  v_remaining,
            'refunded_source_currency', v_source_currency,
            'new_total',               v_new_total
        );
    END IF;


    -- ── Mode B: free-amount FIFO ──────────────────────────────────────────
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object(
            'error',   'invalid_amount',
            'message', 'Withdraw amount must be greater than zero.'
        );
    END IF;

    IF p_amount > COALESCE(v_goal.current_amount, 0) THEN
        RETURN jsonb_build_object(
            'error',     'insufficient_balance',
            'message',   'Withdraw amount exceeds the goal balance.',
            'available', COALESCE(v_goal.current_amount, 0)
        );
    END IF;

    -- Guard against free-amount requests that exceed the total still
    -- refundable across the caller's contributions. Historically-saved
    -- goals created before this migration have no contribution rows, so
    -- p_amount might be valid against current_amount but unslicable.
    SELECT COALESCE(SUM(amount - COALESCE(withdrawn_amount, 0)), 0)
      INTO v_avail
      FROM goal_contributions
     WHERE goal_id = p_goal_id
       AND contributor_id = v_caller
       AND COALESCE(withdrawn_amount, 0) < amount;

    IF p_amount > v_avail THEN
        RETURN jsonb_build_object(
            'error',     'insufficient_available',
            'message',   'This amount exceeds your refundable contribution history. '
                         'Older saves made before this feature shipped are not undoable.',
            'available', v_avail
        );
    END IF;

    -- Walk contributions oldest-first, taking a slice from each until we've
    -- refunded p_amount. Row-locking with FOR UPDATE keeps concurrent
    -- withdrawals from double-spending the same contribution.
    FOR v_contrib IN
        SELECT *
          FROM goal_contributions
         WHERE goal_id = p_goal_id
           AND contributor_id = v_caller
           AND COALESCE(withdrawn_amount, 0) < amount
         ORDER BY created_at ASC
         FOR UPDATE
    LOOP
        EXIT WHEN v_refunded >= p_amount;

        v_remaining := v_contrib.amount - COALESCE(v_contrib.withdrawn_amount, 0);
        v_take      := LEAST(v_remaining, p_amount - v_refunded);

        -- Only stamp fully_withdrawn_at on the slice that closes the row.
        IF COALESCE(v_contrib.withdrawn_amount, 0) + v_take >= v_contrib.amount THEN
            UPDATE goal_contributions
               SET withdrawn_amount        = amount,
                   withdrawn_source_amount = amount,
                   fully_withdrawn_at      = now()
             WHERE id = v_contrib.id;
        ELSE
            UPDATE goal_contributions
               SET withdrawn_amount        = COALESCE(withdrawn_amount, 0)        + v_take,
                   withdrawn_source_amount = COALESCE(withdrawn_source_amount, 0) + v_take
             WHERE id = v_contrib.id;
        END IF;

        INSERT INTO goal_withdrawals
            (goal_id, withdrawer_id, contribution_id,
             amount, source_amount, source_currency, exchange_rate)
        VALUES
            (p_goal_id, v_caller, v_contrib.id,
             v_take, v_take, v_source_currency, 1);

        v_refunded := v_refunded + v_take;
    END LOOP;

    UPDATE goals
       SET current_amount = COALESCE(current_amount, 0) - v_refunded
     WHERE id = p_goal_id
    RETURNING current_amount INTO v_new_total;

    RETURN jsonb_build_object(
        'success',                 true,
        'refunded_amount',         v_refunded,
        'refunded_source_amount',  v_refunded,
        'refunded_source_currency', v_source_currency,
        'new_total',               v_new_total
    );
END;
$$;

COMMENT ON FUNCTION withdraw_personal_goal(UUID, NUMERIC, UUID) IS
    'Tracking-only withdraw from a personal goal. Pass p_contribution_id for '
    'a single-row undo, OR p_amount for FIFO free-amount slicing across the '
    'caller''s contribution history. Never performs a real bank transfer.';

GRANT EXECUTE ON FUNCTION withdraw_personal_goal(UUID, NUMERIC, UUID) TO authenticated;
