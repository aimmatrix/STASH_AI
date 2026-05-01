-- bug-160: subscriptions table needs user-scoped INSERT/UPDATE/DELETE policies.
--
-- Background:
--   The original RLS migration (20260414000100_subscriptions_rls.sql) created
--   ONLY a SELECT policy on the assumption that all writes would go through
--   the revenuecat-webhook / stripe-webhook edge functions running with the
--   service role (which bypasses RLS).
--
--   In practice the codebase performs many client-side writes against this
--   table from the user's JWT context:
--     - lib/subscription.ts::syncStashProSubscription           (Stash AI Pro)
--     - lib/subscriptionDetector.ts::confirmSubscription        (manual add)
--     - components/SubscriptionCarousel.tsx::handleSaveEdit     (edit)
--     - components/SubscriptionCarousel.tsx::handleRemove       (deactivate)
--     - components/BankImportScreen.tsx::handleApplyToProfile   (CSV import)
--
--   Without write policies, every one of those silently returns
--   { error: { message: 'new row violates row-level security policy' } }
--   and — because syncStashProSubscription was not checking .error — the
--   in-memory _lastSyncedProState cache was poisoned to "synced" so future
--   calls short-circuited and Stash AI Pro never appeared in the
--   SubscriptionCarousel after subscribing.
--
-- Fix:
--   Mirror the goals/pots/transactions RLS pattern: user can INSERT/UPDATE/
--   DELETE rows where auth.uid() = user_id. The webhook still bypasses RLS
--   via its service-role key, so server-side writes continue to work
--   unchanged. The UNIQUE(user_id, merchant) constraint added in
--   20260421000001 keeps user-side upserts dedupe-safe.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'subscriptions'
    ) THEN
        EXECUTE 'ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY';

        EXECUTE 'DROP POLICY IF EXISTS "subscriptions_insert_own" ON public.subscriptions';
        EXECUTE $p$
            CREATE POLICY "subscriptions_insert_own"
                ON public.subscriptions
                FOR INSERT
                TO authenticated
                WITH CHECK (auth.uid() = user_id)
        $p$;

        EXECUTE 'DROP POLICY IF EXISTS "subscriptions_update_own" ON public.subscriptions';
        EXECUTE $p$
            CREATE POLICY "subscriptions_update_own"
                ON public.subscriptions
                FOR UPDATE
                TO authenticated
                USING     (auth.uid() = user_id)
                WITH CHECK (auth.uid() = user_id)
        $p$;

        EXECUTE 'DROP POLICY IF EXISTS "subscriptions_delete_own" ON public.subscriptions';
        EXECUTE $p$
            CREATE POLICY "subscriptions_delete_own"
                ON public.subscriptions
                FOR DELETE
                TO authenticated
                USING (auth.uid() = user_id)
        $p$;
    END IF;
END $$;
