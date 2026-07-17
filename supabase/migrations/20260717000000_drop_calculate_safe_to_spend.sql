-- Drop the dead calculate_safe_to_spend RPC (2026-07-17 safe-to-spend audit, F12).
--
-- The function is granted to `authenticated` but has NO callers in the app:
-- it derives "safe to spend" from calendar-month days and all-negative rows,
-- which contradicts the canonical client derivation (lib/safeToSpend.ts:
-- pay-cycle window, countable-spend filter, bill reserve, cash cap). Leaving
-- it callable invites a future caller to resurrect the divergent formula.
--
-- STAGED ONLY — do not apply without explicit go (live prod).
-- Safety: verified via repo-wide grep that no client/edge code references it;
-- re-verify against live with:
--   select proname from pg_proc where proname = 'calculate_safe_to_spend';

DROP FUNCTION IF EXISTS public.calculate_safe_to_spend(uuid);
DROP FUNCTION IF EXISTS public.calculate_safe_to_spend();
