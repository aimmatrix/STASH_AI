-- ============================================================================
-- Statement-import → bank_account linkage
-- ============================================================================
-- The Data Import screen now asks the user which bank_account each uploaded
-- statement is from (with an inline "create new account" option). Persist
-- that selection so:
--   • subscriptions / recurring_payments rows know which account they were
--     detected from — useful for filtering on the credit-card / account
--     detail screens and for future analytics.
--   • the linkage survives across imports and shows up on subsequent
--     summaries.
-- Nullable column, ON DELETE SET NULL: deleting an account must not nuke the
-- subscription history, just unlink it.
-- ============================================================================

ALTER TABLE recurring_payments
    ADD COLUMN IF NOT EXISTS source_bank_account_id UUID
        REFERENCES bank_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_recurring_payments_source_account
    ON recurring_payments (source_bank_account_id)
    WHERE source_bank_account_id IS NOT NULL;

ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS source_bank_account_id UUID
        REFERENCES bank_accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_source_account
    ON subscriptions (source_bank_account_id)
    WHERE source_bank_account_id IS NOT NULL;

COMMENT ON COLUMN recurring_payments.source_bank_account_id IS
    'bank_accounts.id of the statement this recurring payment was extracted from. Nullable: NULL for legacy / manually-entered rows.';

COMMENT ON COLUMN subscriptions.source_bank_account_id IS
    'bank_accounts.id of the statement this subscription was extracted from. Nullable: NULL for legacy / manually-entered rows.';
