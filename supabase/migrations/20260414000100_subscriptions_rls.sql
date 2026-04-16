-- Hardening: enable Row Level Security on the `subscriptions` table and
-- lock it to the owning user.
--
-- Background:
-- The `subscriptions` table is the source of truth for Pro entitlements.
-- It is written to by the `revenuecat-webhook` / `stripe-webhook` edge
-- functions (which run with the service role key and bypass RLS anyway),
-- and read by client code to show "Pro" state.
--
-- Without RLS, any authenticated user can read every other user's
-- subscription row — a PII leak (email-linked payment state) and a
-- correctness risk (client code joining on subscriptions.user_id could
-- accidentally read someone else's tier).
--
-- Policies:
--   - SELECT: a user can read only their own row.
--   - INSERT / UPDATE / DELETE: forbidden to normal users. All mutations
--     must go through the webhook edge functions (service role).

-- Guard: only apply if the table exists. It is provisioned via the
-- Supabase dashboard in some environments; skipping cleanly there.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'subscriptions'
    ) THEN
        EXECUTE 'ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY';

        -- Idempotent re-create of policies.
        EXECUTE 'DROP POLICY IF EXISTS "subscriptions_select_own" ON public.subscriptions';
        EXECUTE $p$
            CREATE POLICY "subscriptions_select_own"
                ON public.subscriptions
                FOR SELECT
                USING (auth.uid() = user_id)
        $p$;

        -- No INSERT/UPDATE/DELETE policies => denied for all non-service-role callers.
        -- (The RevenueCat & Stripe webhooks use the service role key which bypasses RLS.)
    END IF;
END $$;
