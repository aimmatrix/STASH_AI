-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260928153810; name finexer_provider; statements array length 1, joined with newlines

ALTER TABLE bank_connections
    DROP CONSTRAINT IF EXISTS bank_connections_provider_check;
ALTER TABLE bank_connections
    ADD CONSTRAINT bank_connections_provider_check
    CHECK (provider IN ('truelayer', 'plaid', 'stripe_fc', 'mono', 'flutterwave', 'manual', 'enable_banking', 'salt_edge', 'finexer'));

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
