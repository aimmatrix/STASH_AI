-- ============================================================================
-- Migration: Pots — Advanced Goal Types (Capped Savings + Debt Payoff)
-- ============================================================================


-- ============================================================================
-- 1. ADD COLUMNS TO pots
-- ============================================================================

ALTER TABLE pots
    -- Discriminator: which flavour of pot is this?
    -- DEFAULT 'standard' keeps all existing rows untouched.
    ADD COLUMN IF NOT EXISTS goal_type        TEXT    NOT NULL DEFAULT 'standard'
        CHECK (goal_type IN ('standard', 'capped_savings', 'debt_payoff')),

    -- Debt-only fields (NULL on standard / capped pots)
    ADD COLUMN IF NOT EXISTS interest_rate    NUMERIC         -- Annual rate as a %  e.g. 23.49
        CHECK (interest_rate IS NULL OR interest_rate >= 0),
    ADD COLUMN IF NOT EXISTS minimum_payment  NUMERIC
        CHECK (minimum_payment IS NULL OR minimum_payment >= 0),

    -- Capped-savings ceiling
    ADD COLUMN IF NOT EXISTS cap_amount       NUMERIC
        CHECK (cap_amount IS NULL OR cap_amount > 0);

COMMENT ON COLUMN pots.goal_type
    IS 'standard = normal savings pot | capped_savings = closes when cap_amount is reached | debt_payoff = tracks a liability (balance decreases to zero)';
COMMENT ON COLUMN pots.interest_rate
    IS 'Annual interest rate as a percentage (e.g. 23.49 means 23.49%). Debt pots only.';
COMMENT ON COLUMN pots.minimum_payment
    IS 'Minimum monthly payment required by the lender. Debt pots only.';
COMMENT ON COLUMN pots.cap_amount
    IS 'Target ceiling for capped savings pots. Pot stops accepting contributions at this amount.';


-- ============================================================================
-- 2. CROSS-COLUMN CONSISTENCY CONSTRAINTS
-- ============================================================================

-- Debt pots must have both an interest_rate and a minimum_payment.
ALTER TABLE pots
    ADD CONSTRAINT chk_debt_fields_required
        CHECK (
            goal_type <> 'debt_payoff'
            OR (interest_rate IS NOT NULL AND minimum_payment IS NOT NULL)
        );

-- Capped savings pots must have a cap_amount.
ALTER TABLE pots
    ADD CONSTRAINT chk_cap_amount_required
        CHECK (
            goal_type <> 'capped_savings'
            OR cap_amount IS NOT NULL
        );


-- ============================================================================
-- 3. INDEXES
-- ============================================================================

-- Fast lookup of all debt pots for a user (primary path for the edge function)
CREATE INDEX IF NOT EXISTS idx_pots_user_goal_type
    ON pots (user_id, goal_type);


-- ============================================================================
-- 4. GUARD THE SAVINGS MILESTONE TRIGGER
--
-- The existing check_savings_milestones() trigger sums ALL amount_locked values.
-- For debt pots, amount_locked represents the remaining DEBT (a liability), so
-- adding it to a savings total is semantically wrong.
-- We replace the trigger function to exclude debt_payoff pots.
-- ============================================================================

CREATE OR REPLACE FUNCTION check_savings_milestones()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_total_balance NUMERIC;
    v_badge_id      UUID;
BEGIN
    -- Sum only genuine savings pots (exclude debt pots whose balance is a liability)
    SELECT COALESCE(SUM(amount_locked), 0)
      INTO v_total_balance
      FROM pots
     WHERE user_id   = NEW.user_id
       AND goal_type <> 'debt_payoff';   -- ← guard added here

    IF v_total_balance >= 100 THEN
        SELECT id INTO v_badge_id FROM badges WHERE slug = 'starter-stash';

        IF v_badge_id IS NOT NULL THEN
            INSERT INTO user_badges (user_id, badge_id)
            VALUES (NEW.user_id, v_badge_id)
            ON CONFLICT ON CONSTRAINT unique_user_badge DO NOTHING;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;
