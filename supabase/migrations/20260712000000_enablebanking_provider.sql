-- ============================================================================
-- Migration: allow 'enable_banking' as a bank_connections provider
-- ============================================================================
-- Enable Banking (enablebanking.com) is a PSD2 aggregator being trialled as a
-- TrueLayer alternative for EEA coverage. It reuses the existing provider-
-- agnostic bank_connections / bank_accounts schema; the only schema change
-- needed is widening the provider CHECK constraint.
--
-- Unlike TrueLayer, Enable Banking stores NO per-connection OAuth tokens:
--   provider_connection_id  = Enable Banking session_id
--   access_token_ciphertext / refresh_token_ciphertext = NULL
--   consent_expires_at       = the session's access.valid_until
-- Auth for every data call is an app-level RS256 JWT (private key in the
-- ENABLEBANKING_PRIVATE_KEY Supabase secret), so there is nothing per-user to
-- encrypt at rest.
--
-- NOTE: the LIVE constraint had drifted from the migration history — it already
-- allowed 'manual' (not present in 20260510000000_bank_connections.sql). Verified
-- via pg_get_constraintdef on 2026-07-12; the value list below preserves 'manual'
-- so this migration does not narrow the allowed set. Constraint name matches live
-- (bank_connections_provider_check), so drop-and-recreate is clean.
-- ============================================================================

ALTER TABLE bank_connections
    DROP CONSTRAINT IF EXISTS bank_connections_provider_check;

ALTER TABLE bank_connections
    ADD CONSTRAINT bank_connections_provider_check
    CHECK (provider IN ('truelayer', 'plaid', 'stripe_fc', 'mono', 'flutterwave', 'manual', 'enable_banking'));
