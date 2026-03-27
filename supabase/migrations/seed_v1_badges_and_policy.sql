-- ============================================================================
-- Migration: Seed all 8 V1 achievement badges + INSERT policy
-- Safe to re-run (all operations are idempotent)
-- ============================================================================

-- 1. Seed the 8 V1 badges (ON CONFLICT = safe re-run)
INSERT INTO badges (slug, name, description, icon_url, criteria) VALUES
(
    'first-step',
    'First Step',
    'Connected your first bank account.',
    NULL,
    '{"type": "bank_connected"}'::jsonb
),
(
    'inbox-zero',
    'Inbox Zero',
    'Cleared your transaction review queue for the first time.',
    NULL,
    '{"type": "queue_cleared"}'::jsonb
),
(
    'penny-pincher',
    'Penny Pincher',
    'Stayed under your daily budget for 3 days in a row.',
    NULL,
    '{"type": "budget_streak", "days": 3}'::jsonb
),
(
    'subscription-slayer',
    'Subscription Slayer',
    'Flagged or canceled your first recurring subscription.',
    NULL,
    '{"type": "subscription_action"}'::jsonb
),
(
    'consistent-stasher',
    'Consistent Stasher',
    'Checked your stash 7 days in a row.',
    NULL,
    '{"type": "login_streak", "days": 7}'::jsonb
),
(
    'goal-crusher',
    'Goal Crusher',
    'Fully funded your first Virtual Pot.',
    NULL,
    '{"type": "goal_completed"}'::jsonb
),
(
    'split-master',
    'Split Master',
    'Settled a split bill with a friend.',
    NULL,
    '{"type": "split_settled"}'::jsonb
),
(
    'the-one-percent',
    'The 1%',
    'Upgraded to Stash Pro.',
    NULL,
    '{"type": "pro_upgrade"}'::jsonb
)
ON CONFLICT (slug) DO NOTHING;

-- 2. Allow authenticated users to INSERT their own badges (for client-side unlock)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'user_badges'
          AND policyname = 'Users can earn their own badges'
    ) THEN
        CREATE POLICY "Users can earn their own badges"
            ON user_badges FOR INSERT
            WITH CHECK (auth.uid() = user_id);
    END IF;
END $$;
