-- bank_connections: clients are read-only (audit 2026-08-27, finding #6).
--
-- The table had RLS scoping writes to auth.uid() = user_id plus a column-level
-- SELECT revoke on the token ciphertext — but table-level UPDATE/INSERT/DELETE
-- stayed granted to `authenticated`, so a client could blind-overwrite its own
-- row's access_token_ciphertext / status and corrupt or DoS its connection.
-- No client code path writes this table (verified: zero
-- .from('bank_connections') mutations in app/, components/, lib/, hooks/) —
-- every legitimate write happens in the truelayer-* edge functions under the
-- service role, which GRANT changes don't touch.
--
-- NOTE: the legacy truelayer_tokens table from 20260323000000 was never
-- applied to (or no longer exists on) live — verified 2026-08-27 — so no drop
-- is needed there.

REVOKE INSERT, UPDATE, DELETE ON public.bank_connections FROM authenticated, anon;

NOTIFY pgrst, 'reload schema';
