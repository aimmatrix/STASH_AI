-- ============================================================================
-- Migration: allow 'salt_edge' as a bank_connections provider
-- ============================================================================
-- Salt Edge (saltedge.com) is a UK-FCA-regulated (AISP #822499) open banking
-- aggregator, being onboarded for free "Test" access (up to 100 real UK bank
-- connections, no cost) while TrueLayer/Yapily agent-registration is pursued
-- in parallel. Reuses the existing provider-agnostic bank_connections /
-- bank_accounts schema — the only schema change needed is widening the
-- provider CHECK constraint, same as the enable_banking migration before it.
--
-- Salt Edge stores no OAuth tokens client-side to encrypt: their model is a
-- hosted Connect widget + server-to-server webhook callbacks (see
-- supabase/functions/saltedge-callback). provider_connection_id holds Salt
-- Edge's own connection_id; access_token_ciphertext / refresh_token_ciphertext
-- stay NULL for this provider, mirroring enable_banking's approach.
-- ============================================================================

ALTER TABLE bank_connections
    DROP CONSTRAINT IF EXISTS bank_connections_provider_check;

ALTER TABLE bank_connections
    ADD CONSTRAINT bank_connections_provider_check
    CHECK (provider IN ('truelayer', 'plaid', 'stripe_fc', 'mono', 'flutterwave', 'manual', 'enable_banking', 'salt_edge'));
