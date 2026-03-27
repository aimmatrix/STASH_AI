-- ============================================================================
-- Migration: Onboarding Schema Upgrade
-- ============================================================================
--
-- 1. Adds pay_frequency TEXT (weekly | bi_weekly | monthly | irregular | other)
-- 2. Adds next_payday DATE (safe no-op if it already exists)
-- 3. Documents that living_situation and primary_goal are unconstrained TEXT
--    and already accept 'other' — no schema change required.
-- 4. Adds trigger: trg_seed_balance_on_onboarding_complete
--    When has_completed_onboarding flips FALSE → TRUE, copies
--    manual_wallet_balance into current_account_balance so the dashboard
--    has a real starting balance on day one.
-- ============================================================================


-- ============================================================================
-- 1. pay_frequency
-- ============================================================================

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS pay_frequency TEXT
        CHECK (pay_frequency IN ('weekly', 'bi_weekly', 'monthly', 'irregular', 'other'));

COMMENT ON COLUMN profiles.pay_frequency IS
    'How often the user is paid. '
    'weekly | bi_weekly | monthly | irregular | other';


-- ============================================================================
-- 2. next_payday
-- ============================================================================

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS next_payday DATE;

COMMENT ON COLUMN profiles.next_payday IS
    'Date of the user''s next expected payday. Used for cash-flow projections.';


-- ============================================================================
-- 3. living_situation + primary_goal — no constraint change needed
--
--    Both columns are plain TEXT (no CHECK constraint, no enum) so they
--    already accept any string including 'other'. Updating comments only.
-- ============================================================================

COMMENT ON COLUMN profiles.living_situation IS
    'User''s housing situation. Free-text (unconstrained): '
    'Renting (Private) | Renting (Social) | Homeowner (Mortgage) | '
    'Homeowner (Outright) | Living with Family | Flatshare | '
    'Student Housing | other';

COMMENT ON COLUMN profiles.primary_goal IS
    'User''s #1 financial goal. Free-text (unconstrained): '
    'Saving Money | Build Emergency Fund | Save for a House | '
    'Clear Debt | Travel | other';


-- ============================================================================
-- 4. TRIGGER: seed current_account_balance on onboarding completion
--
-- Problem: current_account_balance is maintained going forward by
-- trg_on_transaction_insert, but it starts at 0 for every new user.
-- A new user who enters £1,200 during onboarding would see £0 on their
-- dashboard until they manually sync, which is broken.
--
-- Solution: when the onboarding UPDATE flips has_completed_onboarding from
-- FALSE → TRUE, copy manual_wallet_balance into current_account_balance.
-- This is a one-time seed — the transaction trigger owns all future updates.
--
-- Guard: only copies if manual_wallet_balance > 0, to avoid overwriting a
-- real balance in the edge case where the trigger fires unexpectedly.
-- ============================================================================

CREATE OR REPLACE FUNCTION seed_balance_on_onboarding_complete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Only fire when has_completed_onboarding flips FALSE → TRUE
    IF (OLD.has_completed_onboarding IS DISTINCT FROM TRUE)
       AND (NEW.has_completed_onboarding = TRUE)
       AND (NEW.manual_wallet_balance > 0)
    THEN
        NEW.current_account_balance := NEW.manual_wallet_balance;
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION seed_balance_on_onboarding_complete() IS
    'BEFORE UPDATE trigger on profiles. When has_completed_onboarding flips '
    'to TRUE for the first time, seeds current_account_balance from '
    'manual_wallet_balance so the dashboard has a real starting balance on day one.';

DROP TRIGGER IF EXISTS trg_seed_balance_on_onboarding_complete ON profiles;

CREATE TRIGGER trg_seed_balance_on_onboarding_complete
    BEFORE UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION seed_balance_on_onboarding_complete();
