
-- ============================================================================
-- Migration: Stripe Subscription & Financial Connections Infrastructure
-- ============================================================================

-- 1. stripe_customers — Maps Supabase user_id ↔ Stripe customer_id
CREATE TABLE IF NOT EXISTS stripe_customers (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    stripe_customer_id TEXT NOT NULL UNIQUE,
    created_at         TIMESTAMPTZ DEFAULT now()
);

-- RLS: users can read their own row; writes happen via service-role only
ALTER TABLE stripe_customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own stripe_customers row" ON stripe_customers;
CREATE POLICY "Users can read own stripe_customers row"
    ON stripe_customers FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- No INSERT/UPDATE/DELETE policies for authenticated — only service_role writes.

-- 2. profiles — Add subscription tracking columns
ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
    ADD COLUMN IF NOT EXISTS subscription_status TEXT DEFAULT 'inactive'
        CHECK (subscription_status IN ('active', 'trialing', 'past_due', 'canceled', 'inactive')),
    ADD COLUMN IF NOT EXISTS subscription_current_period_end TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS stripe_fc_account_id TEXT;

-- 3. transactions — Add external_id for Stripe import deduplication
ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS external_id TEXT;

-- Partial unique index: prevents duplicate Stripe-imported transactions
-- while allowing multiple NULL external_id rows (manual entries)
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_user_external_id
    ON transactions (user_id, external_id)
    WHERE external_id IS NOT NULL;
