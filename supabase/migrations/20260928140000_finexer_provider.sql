-- ============================================================================
-- Migration: Finexer open-banking provider
-- ============================================================================
-- Finexer (finexer.com, FCA-authorised payment institution FRN 925695) is being
-- trialled in its sandbox as a UK bank-linking provider. Reuses the
-- provider-agnostic bank_connections / bank_accounts schema:
--   provider               = 'finexer'
--   provider_connection_id = Finexer consent id (bc_…)
--   bank_accounts.external_account_id = Finexer bank account id (ba_…)
-- No per-connection tokens exist (the app-level secret key authenticates every
-- call), so the ciphertext columns stay NULL, same as enable_banking.
--
-- finexer_customers maps each Stash user to their ONE Finexer customer (cus_…)
-- per environment, which owns all of that user's consents. finexer-callback proves a consent
-- belongs to the caller by comparing consent.customer with this row, so the
-- table is service-role only: RLS on, no policies, no client grants.
--
-- Live constraint verified 2026-09-28 via pg_get_constraintdef before writing
-- this (it matched 20260831120000_saltedge_provider.sql exactly).
-- ============================================================================

ALTER TABLE bank_connections
    DROP CONSTRAINT IF EXISTS bank_connections_provider_check;

ALTER TABLE bank_connections
    ADD CONSTRAINT bank_connections_provider_check
    CHECK (provider IN ('truelayer', 'plaid', 'stripe_fc', 'mono', 'flutterwave', 'manual', 'enable_banking', 'salt_edge', 'finexer'));

-- environment: 'sandbox' | 'live'. Sandbox and live are separate Finexer
-- accounts with separate customers, so the mapping is per environment —
-- swapping FINEXER_SECRET_KEY to the live key must never reuse a sandbox cus_.
CREATE TABLE IF NOT EXISTS public.finexer_customers (
    user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    environment text NOT NULL CHECK (environment IN ('sandbox', 'live')),
    customer_id text NOT NULL UNIQUE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, environment)
);

ALTER TABLE public.finexer_customers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finexer_customers FROM anon, authenticated;
GRANT ALL ON public.finexer_customers TO service_role;

COMMENT ON TABLE public.finexer_customers IS
    'Stash user → Finexer customer (cus_…). Service-role only; written by finexer-connect, read by finexer-callback.';
