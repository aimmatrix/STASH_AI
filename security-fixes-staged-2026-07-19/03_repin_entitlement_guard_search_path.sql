-- Fix (security, MEDIUM): re-pin the entitlement guard's search_path.
--
-- guard_profile_entitlement_columns() is the sole gate stopping a client
-- self-granting Pro (it reverts is_pro/subscription_* to OLD on any
-- authenticated/anon UPDATE). The undated migration
-- `referral_pro_window_protection.sql` re-creates this function WITHOUT
-- `SET search_path`, and because its filename sorts AFTER every timestamped
-- migration it runs LAST on a clean `supabase db reset` — wiping the
-- search_path pin that 20260706090000 applied. A mutable search_path on a
-- SECURITY-sensitive function is a privilege-escalation vector.
--
-- This ALTER is idempotent and safe to run against live prod (prod already has
-- the pin; this just guarantees it). It does NOT re-open anything.
--
-- ALSO REQUIRED (repo hygiene, not runnable here): give
-- supabase/migrations/referral_pro_window_protection.sql a timestamped filename
-- prefix (so it no longer sorts last) OR add `SET search_path = 'public',
-- 'pg_temp'` to its CREATE OR REPLACE of guard_profile_entitlement_columns, so a
-- fresh `db reset` ends in the pinned state. Left to you because editing an
-- already-applied migration changes its CLI checksum.

ALTER FUNCTION public.guard_profile_entitlement_columns()
  SET search_path = 'public', 'pg_temp';
