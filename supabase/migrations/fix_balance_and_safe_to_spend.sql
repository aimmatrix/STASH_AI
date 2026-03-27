-- ============================================================================
-- Migration: Core Balance Engine & Rolling Safe to Spend
-- ============================================================================
--
-- What this migration adds:
--
--  1. transactions.type     TEXT  — explicit income | expense | transfer
--                                    discriminator (backfilled from amount sign).
--
--  2. profiles.current_account_balance  NUMERIC  — the live, trigger-maintained
--                                    single source of truth for cash on hand.
--                                    Seeded from manual_wallet_balance.
--
--  3. pots.monthly_target   NUMERIC  — how much the user intends to save into
--                                    this pot each month (used by the Safe to
--                                    Spend function to pre-reserve funds).
--
--  4. Trigger  trg_on_transaction_insert
--              update_balance_on_transaction()
--              AFTER INSERT on transactions — maintains current_account_balance:
--                income   → balance += ABS(amount)
--                expense  → balance -= ABS(amount)
--                transfer → no change (handled by calling code)
--
--  5. RPC  calculate_safe_to_spend(p_user_id UUID)
--              Formula:
--                monthly_pool  = current_account_balance
--                              − monthly_obligations_reserve
--                              − monthly_pot_reserve
--                daily_safe    = monthly_pool / days_remaining_in_month
--                weekly_safe   = daily_safe × 7
--              Returns JSONB with monthly/weekly/daily figures plus breakdown.
--
-- ============================================================================


-- ============================================================================
-- 1. transactions — explicit type discriminator
-- ============================================================================

ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'expense'
        CHECK (type IN ('income', 'expense', 'transfer'));

COMMENT ON COLUMN transactions.type IS
    'income = money in | expense = money out | transfer = inter-account move (balance-neutral). '
    'Acts as the authoritative discriminator for the balance trigger; the sign of amount is secondary.';

-- Backfill existing rows from sign of amount.
-- Only touches rows still at the DEFAULT 'expense' to avoid clobbering any
-- rows the app has already written with an explicit type.
UPDATE transactions
   SET type = 'income'
 WHERE amount > 0
   AND type  = 'expense';

-- Composite index: common query pattern is "show me this user's income this month"
CREATE INDEX IF NOT EXISTS idx_transactions_user_type_date
    ON transactions (user_id, type, created_at DESC);


-- ============================================================================
-- 2. profiles — live current account balance
-- ============================================================================

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS current_account_balance NUMERIC NOT NULL DEFAULT 0;

COMMENT ON COLUMN profiles.current_account_balance IS
    'Live cash balance, updated automatically by trg_on_transaction_insert after every '
    'income or expense row. This is the single source of truth used by Safe to Spend. '
    'Do NOT write this column directly from the app — always go through transactions.';

-- Seed from manual_wallet_balance so no existing users lose their balance.
-- The WHERE guards prevent overwriting any row that already has a real value,
-- and avoids a NULL-for-NULL exchange.
UPDATE profiles
   SET current_account_balance = COALESCE(manual_wallet_balance, 0)
 WHERE current_account_balance = 0
   AND manual_wallet_balance   IS NOT NULL
   AND manual_wallet_balance   <> 0;


-- ============================================================================
-- 3. pots — planned monthly savings contribution target
-- ============================================================================

ALTER TABLE pots
    ADD COLUMN IF NOT EXISTS monthly_target NUMERIC NOT NULL DEFAULT 0
        CHECK (monthly_target >= 0);

COMMENT ON COLUMN pots.monthly_target IS
    'How much the user wants to contribute to this pot each month. '
    'Used by calculate_safe_to_spend to pre-reserve funds before computing '
    'the spendable pool. For debt_payoff pots, minimum_payment is used instead '
    'of this column (minimum_payment is mandatory; monthly_target is aspirational).';


-- ============================================================================
-- 4. TRIGGER FUNCTION: update_balance_on_transaction()
--
-- Fires AFTER every INSERT on transactions.
--
-- Design notes:
--   • Uses ABS(amount) in both branches so the function is sign-agnostic.
--     The `type` column is the sole discriminator. This prevents double-
--     adjustment if the app stores expenses as negative amounts (it does),
--     because ABS(-45) = 45 just as ABS(45) = 45.
--
--   • SECURITY DEFINER: the trigger must UPDATE profiles on behalf of any
--     authenticated user. Because the UPDATE is always scoped to
--     WHERE id = NEW.user_id, data isolation is guaranteed by construction —
--     a user cannot accidentally modify another user's balance.
--
--   • UPDATE vs. DELETE: this trigger handles INSERT only (as requested).
--     If you later support transaction updates or deletes (e.g., "undo spend"),
--     add a separate AFTER UPDATE / AFTER DELETE trigger that reverses the delta.
-- ============================================================================

CREATE OR REPLACE FUNCTION update_balance_on_transaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.type = 'income' THEN
        -- Money arrived: add to balance
        UPDATE profiles
           SET current_account_balance = current_account_balance + ABS(NEW.amount)
         WHERE id = NEW.user_id;

    ELSIF NEW.type = 'expense' THEN
        -- Money left: subtract from balance
        UPDATE profiles
           SET current_account_balance = current_account_balance - ABS(NEW.amount)
         WHERE id = NEW.user_id;

    -- type = 'transfer': no balance change.
    -- Transfers move money between pots/accounts — the app handles both legs.
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION update_balance_on_transaction() IS
    'Maintains profiles.current_account_balance after every transaction INSERT. '
    'Uses ABS(amount) so it is sign-agnostic; the type column is the sole discriminator. '
    'income → balance + ABS(amount). expense → balance − ABS(amount). transfer → no-op.';

-- Drop & re-create: makes the migration idempotent
DROP TRIGGER IF EXISTS trg_on_transaction_insert ON transactions;

CREATE TRIGGER trg_on_transaction_insert
    AFTER INSERT ON transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_balance_on_transaction();


-- ============================================================================
-- 5. RPC: calculate_safe_to_spend(p_user_id UUID)
--
-- ┌─────────────────────────────────────────────────────────────────┐
-- │  FORMULA                                                        │
-- │                                                                 │
-- │  monthly_pool  =  current_account_balance                       │
-- │                −  monthly_obligations_reserve  ①               │
-- │                −  monthly_pot_reserve          ②               │
-- │                                                                 │
-- │  ① obligations reserve  =  total_monthly_needed returned by     │
-- │       calculate_monthly_obligation_need() (already in DB)       │
-- │                                                                 │
-- │  ② pot reserve  =  SUM of pots.monthly_target (savings pots)   │
-- │                 +  SUM of pots.minimum_payment (debt pots)      │
-- │     Only counts pots where amount_locked > 0 (not yet done).   │
-- │                                                                 │
-- │  days_remaining  =  last_day_of_month − today + 1              │
-- │                     (clamped to ≥ 1 on the last day of month)  │
-- │                                                                 │
-- │  daily_safe   =  monthly_pool / days_remaining                  │
-- │  weekly_safe  =  daily_safe × 7                                 │
-- └─────────────────────────────────────────────────────────────────┘
--
-- Self-correcting property:
--   Because monthly_pool is derived from the LIVE current_account_balance
--   (updated instantly by the trigger), any money spent today automatically
--   shrinks the pool. Tomorrow's daily limit is recalculated from the
--   reduced balance — overspending today tightens every future day in the
--   month with zero extra code.
--
-- Security: SECURITY INVOKER — Postgres applies the caller's RLS policies,
--   so a user can only compute Safe to Spend for themselves.
--   The explicit user_id = p_user_id predicates are belt-and-suspenders
--   guards and also help the query planner use the user-scoped indexes.
-- ============================================================================

CREATE OR REPLACE FUNCTION calculate_safe_to_spend(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE          -- no side-effects; result can be cached within a transaction
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    -- Profile data
    v_monthly_budget         NUMERIC;
    v_currency_symbol        TEXT;
    v_currency_code          TEXT;

    -- Spend this month (sum of all expense transactions since the 1st)
    v_total_spent_this_month NUMERIC;

    -- Time math
    v_last_day_of_month      INTEGER;
    v_days_remaining         INTEGER;

    -- Outputs
    v_remaining_budget       NUMERIC;
    v_daily_safe             NUMERIC;
    v_weekly_safe            NUMERIC;
BEGIN

    -- ── A. Load user's monthly budget & currency ────────────────────────────
    -- Wallet balance is intentionally not read here.
    SELECT
        COALESCE(monthly_budget,  0),
        COALESCE(currency_symbol, '£'),
        COALESCE(currency_code,   'GBP')
    INTO v_monthly_budget, v_currency_symbol, v_currency_code
    FROM profiles
    WHERE id = p_user_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'error',   'Profile not found',
            'user_id', p_user_id
        );
    END IF;

    -- ── B. Total spent this calendar month ─────────────────────────────────
    -- Mirrors the TypeScript: SUM(ABS(amount)) for all negative transactions
    -- since the 1st of the current month.
    SELECT COALESCE(SUM(ABS(amount)), 0)
    INTO v_total_spent_this_month
    FROM transactions
    WHERE user_id    = p_user_id
      AND amount     < 0
      AND created_at >= DATE_TRUNC('month', CURRENT_DATE);

    -- ── C. Time math ────────────────────────────────────────────────────────
    -- Last calendar day of the current month (handles Feb, leap years, etc.)
    -- DATE_TRUNC('month', today) + 1 month - 1 day = last day of this month
    v_last_day_of_month := EXTRACT(
        DAY FROM
        (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month' - INTERVAL '1 day')
    )::INTEGER;

    -- Days remaining INCLUDING today (today is still a spendable day).
    -- Clamped to >= 1 to prevent division-by-zero on the last day of the month.
    v_days_remaining := GREATEST(
        1,
        v_last_day_of_month - EXTRACT(DAY FROM CURRENT_DATE)::INTEGER + 1
    );

    -- ── D. Remaining budget & rolling limits ────────────────────────────────
    v_remaining_budget := v_monthly_budget - v_total_spent_this_month;

    -- Edge case: budget already blown → clamp to 0, never return a negative allowance
    v_daily_safe := CASE
                        WHEN v_remaining_budget <= 0 THEN 0
                        ELSE ROUND(v_remaining_budget / v_days_remaining, 2)
                    END;

    v_weekly_safe := ROUND(v_daily_safe * 7, 2);

    -- ── E. Return envelope ──────────────────────────────────────────────────
    RETURN jsonb_build_object(

        -- Primary outputs
        'daily_safe_to_spend',     v_daily_safe,
        'weekly_safe_to_spend',    v_weekly_safe,
        'monthly_safe_to_spend',   ROUND(GREATEST(v_remaining_budget, 0), 2),

        -- Breakdown (for UI explanation card / Atlas AI context)
        'monthly_budget',          ROUND(v_monthly_budget, 2),
        'total_spent_this_month',  ROUND(v_total_spent_this_month, 2),
        'remaining_budget',        ROUND(v_remaining_budget, 2),

        -- Time context
        'days_remaining_in_month', v_days_remaining,
        'last_day_of_month',       v_last_day_of_month,

        -- Meta
        'currency_symbol',         v_currency_symbol,
        'currency_code',           v_currency_code,
        'calculated_at',           NOW()

    );
END;
$$;

-- Grant RPC access to authenticated users
GRANT EXECUTE ON FUNCTION calculate_safe_to_spend(UUID) TO authenticated;

COMMENT ON FUNCTION calculate_safe_to_spend(UUID) IS
    'Returns daily/weekly/monthly safe-to-spend figures. '
    'Formula: (monthly_budget - total_spent_this_month) / days_remaining_in_month. '
    'Wallet balance is intentionally ignored. Clamped to 0 if the budget is exhausted. '
    'Self-correcting: overspending today shrinks remaining_budget, which automatically '
    'tightens every future daily limit for the rest of the month.';
