-- ============================================================================
-- Migration: Per-debt payoff strategy
-- ============================================================================
-- Adds a `strategy` column to `pots` so each debt_payoff pot can persist its
-- own payoff approach (avalanche vs snowball). NULL for non-debt rows.
--
-- Before this migration, the `calculate-debt-payoff` edge function received
-- the strategy in the request body and applied it globally. The Debt Card on
-- the dashboard now lets the user pick a strategy per-debt, which is stored
-- here. The edge function will fall back to the column when the body omits
-- a strategy.
-- ============================================================================

ALTER TABLE pots
    ADD COLUMN IF NOT EXISTS strategy TEXT
        CHECK (strategy IS NULL OR strategy IN ('avalanche', 'snowball'));

COMMENT ON COLUMN pots.strategy
    IS 'Payoff strategy for debt_payoff pots. Avalanche = highest APR first. Snowball = smallest balance first. NULL for non-debt pots.';

-- Backfill existing debt pots to 'avalanche' (the more cost-effective default).
UPDATE pots
   SET strategy = 'avalanche'
 WHERE goal_type = 'debt_payoff'
   AND strategy IS NULL;

-- Enforce: debt pots must have a strategy after this migration. Existing rows
-- are already backfilled above, so this is safe.
ALTER TABLE pots
    ADD CONSTRAINT chk_debt_strategy_required
        CHECK (
            goal_type <> 'debt_payoff'
            OR strategy IS NOT NULL
        );
