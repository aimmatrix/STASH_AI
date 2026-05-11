-- ============================================================================
-- Migration: Bank Accounts Credit Cards (Option A single-table extension)
-- ============================================================================
-- Extends bank_accounts so TrueLayer cards can be represented alongside
-- depository accounts. Existing RLS policies and updated_at trigger continue
-- to apply to these columns because access is row-scoped by user_id.
-- ============================================================================

ALTER TABLE bank_accounts
    ADD COLUMN IF NOT EXISTS credit_limit_minor BIGINT,
    ADD COLUMN IF NOT EXISTS available_credit_minor BIGINT,
    ADD COLUMN IF NOT EXISTS last_statement_balance_minor BIGINT,
    ADD COLUMN IF NOT EXISTS last_statement_date DATE,
    ADD COLUMN IF NOT EXISTS minimum_payment_minor BIGINT,
    ADD COLUMN IF NOT EXISTS payment_due_date DATE,
    ADD COLUMN IF NOT EXISTS apr NUMERIC(5,2),
    ADD COLUMN IF NOT EXISTS card_network TEXT,
    ADD COLUMN IF NOT EXISTS card_name TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'bank_accounts_credit_card_currency_check'
          AND conrelid = 'bank_accounts'::regclass
    ) THEN
        ALTER TABLE bank_accounts
            ADD CONSTRAINT bank_accounts_credit_card_currency_check
            CHECK (account_type <> 'CREDIT_CARD' OR currency IS NOT NULL);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bank_accounts_payment_due
    ON bank_accounts (user_id, payment_due_date)
    WHERE payment_due_date IS NOT NULL;
