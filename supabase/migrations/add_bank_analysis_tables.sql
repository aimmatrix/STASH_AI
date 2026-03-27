-- ============================================================================
-- Migration: Bank Statement Analysis Infrastructure
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================

-- ============================================================================
-- 1. PROFILES — add Pro flag & AI budget suggestions
-- ============================================================================

ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS is_pro BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS budget_limits JSONB DEFAULT '{}'::jsonb;

COMMENT ON COLUMN profiles.is_pro IS 'Whether the user has Stash Pro access';
COMMENT ON COLUMN profiles.budget_limits IS 'AI-suggested 50/30/20 budget breakdown (needs/wants/savings)';

-- ============================================================================
-- 2. RECURRING_PAYMENTS — identified subscriptions
-- ============================================================================

CREATE TABLE IF NOT EXISTS recurring_payments (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    amount      NUMERIC NOT NULL DEFAULT 0,
    frequency   TEXT NOT NULL DEFAULT 'monthly',   -- monthly | yearly | weekly
    next_due_date DATE,
    created_at  TIMESTAMPTZ DEFAULT NOW(),

    -- 'ai_detected' | 'manual'
    source      TEXT NOT NULL DEFAULT 'manual',

    -- Prevent duplicate subscriptions per user
    CONSTRAINT unique_user_payment_name UNIQUE (user_id, name)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_recurring_payments_user_id ON recurring_payments(user_id);

-- ============================================================================
-- 3. ROW-LEVEL SECURITY
-- ============================================================================

ALTER TABLE recurring_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own recurring payments" ON recurring_payments;
CREATE POLICY "Users can view their own recurring payments"
    ON recurring_payments FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own recurring payments" ON recurring_payments;
CREATE POLICY "Users can insert their own recurring payments"
    ON recurring_payments FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own recurring payments" ON recurring_payments;
CREATE POLICY "Users can update their own recurring payments"
    ON recurring_payments FOR UPDATE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own recurring payments" ON recurring_payments;
CREATE POLICY "Users can delete their own recurring payments"
    ON recurring_payments FOR DELETE
    USING (auth.uid() = user_id);

-- Service-role key bypasses RLS, so the Edge Function can also insert.
