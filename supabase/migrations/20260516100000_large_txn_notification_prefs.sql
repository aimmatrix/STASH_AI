-- ============================================================================
-- Migration: Large Transaction Notification Preferences
-- ============================================================================
-- user_notification_prefs stores per-user notification preferences that are
-- safe for the client to read/write under RLS.
--
-- notified_transactions is a system-only idempotency table. Edge Functions use
-- service role to insert claims before pushing, preventing duplicate alerts.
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

COMMENT ON TABLE user_notification_prefs IS
    'Per-user notification preferences. Large transaction thresholds are stored in minor units.';
COMMENT ON COLUMN user_notification_prefs.large_txn_threshold_minor IS
    'Minimum absolute outflow amount, in minor units, that should trigger a large transaction push notification. Default 10000 = £100.';
COMMENT ON COLUMN user_notification_prefs.notify_large_txn IS
    'Whether the user wants large transaction push notifications.';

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


-- ============================================================================
-- 2. UPDATED_AT TRIGGER
-- ============================================================================

CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_user_notification_prefs_updated_at ON user_notification_prefs;
CREATE TRIGGER trg_user_notification_prefs_updated_at
    BEFORE UPDATE ON user_notification_prefs
    FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();


-- ============================================================================
-- 3. NOTIFIED TRANSACTIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS notified_transactions (
    transaction_id UUID PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
    notified_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE notified_transactions IS
    'System-only idempotency table for large transaction push notifications.';
COMMENT ON COLUMN notified_transactions.transaction_id IS
    'Transaction already claimed for large transaction notification fanout.';

ALTER TABLE notified_transactions DISABLE ROW LEVEL SECURITY;
REVOKE ALL ON notified_transactions FROM anon, authenticated;
GRANT ALL ON notified_transactions TO service_role;
