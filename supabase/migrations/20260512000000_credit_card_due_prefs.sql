-- ============================================================================
-- Migration: Credit Card Payment Notification Preferences
-- ============================================================================
-- Adds per-user card payment reminder settings and a system-only dedupe table
-- so each (card, due date, lead day) reminder fires at most once.
-- ============================================================================


-- ============================================================================
-- 1. USER NOTIFICATION PREFS
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_notification_prefs (
    user_id                       UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    large_txn_threshold_minor     BIGINT NOT NULL DEFAULT 10000
                                  CHECK (large_txn_threshold_minor > 0),
    notify_large_txn              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE user_notification_prefs
    ADD COLUMN IF NOT EXISTS notify_card_due BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS card_due_lead_days INTEGER[] NOT NULL DEFAULT ARRAY[7, 3, 1]
        CHECK (
            COALESCE(array_length(card_due_lead_days, 1), 0) BETWEEN 1 AND 5
            AND array_position(card_due_lead_days, NULL) IS NULL
            AND card_due_lead_days <@ ARRAY[
                0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
                10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
                20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30
            ]::INTEGER[]
        );

COMMENT ON COLUMN user_notification_prefs.card_due_lead_days IS
    'Days-before-due to fire reminders. Default [7,3,1] = three pushes.';

ALTER TABLE user_notification_prefs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_notification_prefs_owner_select" ON user_notification_prefs;
CREATE POLICY "user_notification_prefs_owner_select"
    ON user_notification_prefs FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_notification_prefs_owner_insert" ON user_notification_prefs;
CREATE POLICY "user_notification_prefs_owner_insert"
    ON user_notification_prefs FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_notification_prefs_owner_update" ON user_notification_prefs;
CREATE POLICY "user_notification_prefs_owner_update"
    ON user_notification_prefs FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_notification_prefs_owner_delete" ON user_notification_prefs;
CREATE POLICY "user_notification_prefs_owner_delete"
    ON user_notification_prefs FOR DELETE TO authenticated
    USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_user_notification_prefs_updated_at ON user_notification_prefs;
CREATE TRIGGER trg_user_notification_prefs_updated_at
    BEFORE UPDATE ON user_notification_prefs
    FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();


-- ============================================================================
-- 2. NOTIFIED CARD PAYMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS notified_card_payments (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    bank_account_id  UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    payment_due_date DATE NOT NULL,
    lead_days        INTEGER NOT NULL,
    notified_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT notified_card_payments_unique
        UNIQUE (bank_account_id, payment_due_date, lead_days)
);

COMMENT ON TABLE notified_card_payments IS
    'System idempotency table for credit-card payment due push notifications.';
COMMENT ON COLUMN notified_card_payments.lead_days IS
    'Number of days before payment_due_date that this notification was sent.';

CREATE INDEX IF NOT EXISTS idx_notified_card_payments_user
    ON notified_card_payments (user_id, notified_at DESC);

ALTER TABLE notified_card_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notified_card_payments_owner_select" ON notified_card_payments;
CREATE POLICY "notified_card_payments_owner_select"
    ON notified_card_payments FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

-- INSERTs come from the Edge Function via service-role; no client policy.
