-- ============================================================================
-- Migration: Smart Card Alerts (prefs + alert history/dedupe)
-- ============================================================================

ALTER TABLE user_notification_prefs
    ADD COLUMN IF NOT EXISTS notify_card_utilization BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS card_utilization_threshold INTEGER NOT NULL DEFAULT 90
        CHECK (card_utilization_threshold BETWEEN 50 AND 100),
    ADD COLUMN IF NOT EXISTS notify_sub_price_increase BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS sub_price_increase_pct INTEGER NOT NULL DEFAULT 10
        CHECK (sub_price_increase_pct BETWEEN 1 AND 100),
    ADD COLUMN IF NOT EXISTS notify_overdue_payment BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS card_alerts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    alert_type      TEXT NOT NULL CHECK (alert_type IN ('utilization', 'sub_price_increase', 'overdue_payment')),
    dedupe_key      TEXT NOT NULL,
    severity        TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    title           TEXT NOT NULL,
    body            TEXT NOT NULL,
    payload         JSONB,
    dismissed_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT card_alerts_dedupe_unique UNIQUE (bank_account_id, alert_type, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_card_alerts_user_active
    ON card_alerts (user_id, created_at DESC)
    WHERE dismissed_at IS NULL;

ALTER TABLE card_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "card_alerts_owner_select" ON card_alerts;
CREATE POLICY "card_alerts_owner_select"
    ON card_alerts FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "card_alerts_owner_update" ON card_alerts;
CREATE POLICY "card_alerts_owner_update"
    ON card_alerts FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- INSERT only via service-role (edge function).
