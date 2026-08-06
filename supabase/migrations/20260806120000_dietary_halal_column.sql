-- Halal-only food search preference (lib/halalPreference.ts).
--
-- When true, atlas_chat / group_chat send `halal_only: true` and the
-- gemini-proxy nearby tool prefixes "halal" onto the Google Places text query
-- server-side, so every venue suggestion for this user is halal-constrained.
-- Set from the one-time offer on first nearby-pin enable, or the toggle in
-- Profile → preferences.
--
-- GOTCHA (see memory: profiles column-grant): profiles has COLUMN-LEVEL
-- UPDATE grants for `authenticated` (table-level UPDATE intentionally
-- withheld so entitlement columns stay server-only). A new client-writable
-- column needs an explicit GRANT UPDATE (col) or client writes fail with
-- "permission denied for table profiles". SELECT is table-level, so the new
-- column is automatically readable.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS dietary_halal boolean NOT NULL DEFAULT false;

GRANT UPDATE (dietary_halal) ON public.profiles TO authenticated;
