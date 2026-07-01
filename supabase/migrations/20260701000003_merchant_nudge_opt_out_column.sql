-- Server-side mirror of the client's per-category merchant-nudge opt-out
-- (lib/merchantNudgeState.ts). Previously the "Don't show these again" tap
-- only wrote an AsyncStorage flag, so the weekly server push
-- (supabase/functions/notify-merchant-nudge) kept sending nudges for a
-- category the user had explicitly opted out of in-app.
--
-- GOTCHA (see memory: profiles column-grant): profiles has COLUMN-LEVEL
-- UPDATE grants for `authenticated` (table-level UPDATE is intentionally
-- withheld so entitlement columns stay server-only). A new client-writable
-- column therefore needs an explicit GRANT UPDATE (col) or client writes
-- fail with "permission denied for table profiles". SELECT is table-level,
-- so the new column is automatically readable.
--
-- CLAUDE: notify-merchant-nudge does not yet filter candidates against this
-- column before sending — that read needs to be added server-side (out of
-- client scope; see agent-build/PLAN.md P7 task 9).

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS merchant_nudge_opt_out text[] DEFAULT '{}';

GRANT UPDATE (merchant_nudge_opt_out) ON public.profiles TO authenticated;
