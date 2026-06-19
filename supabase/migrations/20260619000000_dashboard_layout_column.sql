-- Per-user dashboard widget layout (order + hidden widget ids) for cross-device sync.
--
-- The customisable dashboard (lib/dashboardWidgets.ts / lib/dashboardLayout.ts) persists
-- the user's chosen widget order + visibility. AsyncStorage is the instant local cache;
-- this column is the cross-device source of truth so the layout follows the user to a new
-- device / reinstall.
--
-- GOTCHA (see memory: profiles column-grant): profiles has COLUMN-LEVEL UPDATE grants for
-- `authenticated` (table-level UPDATE is intentionally withheld so entitlement columns stay
-- server-only). A new client-writable column therefore needs an explicit
-- GRANT UPDATE (col) or client writes fail with "permission denied for table profiles".
-- SELECT is table-level, so the new column is automatically readable. RLS already scopes
-- updates to the owner's own row, and the entitlement-guard trigger only touches
-- is_pro/subscription_*/is_verified, so it does not interfere with this column.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS dashboard_layout jsonb;

GRANT UPDATE (dashboard_layout) ON public.profiles TO authenticated;
