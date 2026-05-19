-- Add tables to the supabase_realtime publication so postgres_changes
-- subscriptions in the client actually fire. Without this, every realtime
-- hook in the app silently no-ops and users have to pull-to-refresh to
-- see updates (friends list, split bills, dashboard, goals, etc.).
DO $$
DECLARE
    t text;
    tables text[] := ARRAY[
        'friend_requests',
        'split_bills',
        'split_bill_participants',
        'bank_accounts',
        'bank_connections',
        'transactions',
        'goals',
        'goal_contributors',
        'goal_contributions',
        'goal_withdrawals',
        'goal_payout_requests',
        'goal_payout_responses'
    ];
BEGIN
    FOREACH t IN ARRAY tables LOOP
        -- Skip tables that don't exist in this environment, and skip ones
        -- that are already in the publication (ALTER PUBLICATION ADD raises
        -- on duplicate).
        IF EXISTS (
            SELECT 1 FROM pg_class c
            JOIN pg_namespace n ON c.relnamespace = n.oid
            WHERE n.nspname = 'public' AND c.relname = t AND c.relkind = 'r'
        ) AND NOT EXISTS (
            SELECT 1 FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = t
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
        END IF;
    END LOOP;
END$$;
