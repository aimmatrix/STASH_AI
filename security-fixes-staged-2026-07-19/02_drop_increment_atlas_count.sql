-- Fix (security, MEDIUM): orphaned SECURITY DEFINER RPC, no ownership check.
--
-- increment_atlas_count(user_id uuid) is SECURITY DEFINER, takes an arbitrary
-- user_id, and does `UPDATE profiles SET atlas_messages_this_month = ...+1
-- WHERE id = user_id` with no auth.uid() check. EXECUTE was never revoked from
-- PUBLIC, so any authenticated (or anon) caller could push a victim over their
-- free Atlas cap by looping rpc('increment_atlas_count', { user_id: <victim> }).
--
-- The app no longer calls it — consume_atlas_message() (auth.uid()-bound,
-- FOR UPDATE-locked, service_role-only) replaced it. Safe to drop.
--
-- Verified live 2026-07-19: function still exists (pg_proc), zero main-tree
-- callers. Idempotent.

DROP FUNCTION IF EXISTS public.increment_atlas_count(uuid);
