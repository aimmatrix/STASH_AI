-- ============================================================================
-- Migration: Achievement System (Badges)
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================

-- ============================================================================
-- 1. SCHEMA
-- ============================================================================

-- ── badges (global catalogue) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS badges (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        TEXT NOT NULL UNIQUE,          -- e.g. 'starter-stash'
    name        TEXT NOT NULL,
    description TEXT,
    icon_url    TEXT,
    criteria    JSONB DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ── user_badges (join table) ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_badges (
    id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id   UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    badge_id  UUID NOT NULL REFERENCES badges(id)   ON DELETE CASCADE,
    earned_at TIMESTAMPTZ DEFAULT NOW(),

    -- A user can never earn the same badge twice
    CONSTRAINT unique_user_badge UNIQUE (user_id, badge_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_badges_user_id  ON user_badges(user_id);
CREATE INDEX IF NOT EXISTS idx_user_badges_badge_id ON user_badges(badge_id);

-- ============================================================================
-- 2. ROW-LEVEL SECURITY
-- ============================================================================

-- badges are public / read-only for all authenticated users
ALTER TABLE badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view badges"
    ON badges FOR SELECT
    USING (true);

-- user_badges: users can only see their own
ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own badges"
    ON user_badges FOR SELECT
    USING (auth.uid() = user_id);

-- Inserts come from the trigger (runs as SECURITY DEFINER), so no INSERT
-- policy is needed for regular users. If you want the app to insert directly
-- in the future, add a WITH CHECK (auth.uid() = user_id) policy.

-- ============================================================================
-- 3. SEED DATA — Initial Badges
-- ============================================================================

INSERT INTO badges (slug, name, description, icon_url, criteria) VALUES
(
    'starter-stash',
    'The Starter Stash',
    'First £100/€100 saved in a Pot.',
    NULL,
    '{"type": "total_savings", "threshold": 100}'::jsonb
),
(
    'streak-master',
    'Streak Master',
    '3 consecutive months of hitting savings goals.',
    NULL,
    '{"type": "savings_streak", "months": 3}'::jsonb
),
(
    'budget-ninja',
    'Budget Ninja',
    'Ending the month with >10% of income left over.',
    NULL,
    '{"type": "budget_surplus", "min_percent": 10}'::jsonb
)
ON CONFLICT (slug) DO NOTHING;   -- safe re-run

-- ============================================================================
-- 4. TRIGGER FUNCTION — check_savings_milestones()
-- ============================================================================
-- Fires after INSERT or UPDATE on the `pots` table.
-- Awards "The Starter Stash" when a user's combined pot balance >= 100.
-- Treats 1 GBP ≈ 1 EUR for simplicity (as specified).
-- ============================================================================

CREATE OR REPLACE FUNCTION check_savings_milestones()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER          -- so it can INSERT into user_badges despite RLS
SET search_path = public  -- hardened against search_path attacks
AS $$
DECLARE
    v_total_balance NUMERIC;
    v_badge_id      UUID;
BEGIN
    -- ── 1. Calculate total balance across ALL of this user's pots ────────
    SELECT COALESCE(SUM(amount_locked), 0)
      INTO v_total_balance
      FROM pots
     WHERE user_id = NEW.user_id;

    -- ── 2. Check the "starter-stash" milestone ──────────────────────────
    IF v_total_balance >= 100 THEN
        -- Look up badge id
        SELECT id INTO v_badge_id
          FROM badges
         WHERE slug = 'starter-stash';

        -- Award it (ON CONFLICT = user already has it → do nothing)
        IF v_badge_id IS NOT NULL THEN
            INSERT INTO user_badges (user_id, badge_id)
            VALUES (NEW.user_id, v_badge_id)
            ON CONFLICT ON CONSTRAINT unique_user_badge DO NOTHING;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- ── Attach the trigger to the pots table ────────────────────────────────
DROP TRIGGER IF EXISTS trg_check_savings_milestones ON pots;

CREATE TRIGGER trg_check_savings_milestones
    AFTER INSERT OR UPDATE ON pots
    FOR EACH ROW
    EXECUTE FUNCTION check_savings_milestones();
