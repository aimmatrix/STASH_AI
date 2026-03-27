-- ============================================================================
-- Migration: Fix RLS Gaps — Round 2
-- Surfaced by Supabase Security Advisor after applying fix_rls_gaps (round 1).
--
-- Changes:
--   1. pending_surplus        — Enable RLS + full CRUD policies.
--   2. user_activity_feed     — Switch from SECURITY DEFINER to SECURITY INVOKER
--                               so the underlying tables' RLS filters apply and
--                               users cannot see each other's rows.
--   3. delete_user_data()     — Add SET search_path = public to prevent
--                               search-path injection on this SECURITY DEFINER
--                               trigger function.
--   4. _set_updated_at()      — Same: add SET search_path = public.
--
-- Safe to re-run: all operations are idempotent.
-- ============================================================================


-- ============================================================================
-- 1. pending_surplus — Enable RLS + CRUD policies
--
-- The table already has a FK to profiles(id). user_id is nullable but the FK
-- guarantees it references a real user when set. We scope all policies to
-- auth.uid() = user_id so each user can only access their own rows.
-- The table is currently empty so there is no data impact.
-- ============================================================================

ALTER TABLE pending_surplus ENABLE ROW LEVEL SECURITY;

-- SELECT
DROP POLICY IF EXISTS "pending_surplus_owner_select" ON pending_surplus;
CREATE POLICY "pending_surplus_owner_select"
    ON pending_surplus
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- INSERT
DROP POLICY IF EXISTS "pending_surplus_owner_insert" ON pending_surplus;
CREATE POLICY "pending_surplus_owner_insert"
    ON pending_surplus
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- UPDATE (USING + WITH CHECK prevents user_id tampering)
DROP POLICY IF EXISTS "pending_surplus_owner_update" ON pending_surplus;
CREATE POLICY "pending_surplus_owner_update"
    ON pending_surplus
    FOR UPDATE
    TO authenticated
    USING     (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- DELETE
DROP POLICY IF EXISTS "pending_surplus_owner_delete" ON pending_surplus;
CREATE POLICY "pending_surplus_owner_delete"
    ON pending_surplus
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);


-- ============================================================================
-- 2. user_activity_feed — Switch to SECURITY INVOKER
--
-- The view is a UNION ALL of transactions, pots, and goals with no WHERE
-- clause. With SECURITY DEFINER the view bypasses RLS on all three
-- underlying tables and exposes every user's rows to any caller.
--
-- Setting security_invoker = true makes the view execute with the permissions
-- of the querying user, so the existing RLS policies on transactions, pots,
-- and goals automatically restrict results to auth.uid() = user_id.
--
-- Requires PostgreSQL 15+ (available on all current Supabase projects).
-- ============================================================================

ALTER VIEW public.user_activity_feed SET (security_invoker = true);


-- ============================================================================
-- 3. delete_user_data() — Add SET search_path = public
--
-- This SECURITY DEFINER trigger function runs with elevated privileges.
-- Without a fixed search_path a malicious user could shadow public functions
-- by creating objects earlier in the search_path. Pinning the path to
-- 'public' closes that attack vector.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.delete_user_data()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- CASCADE on FK handles most child rows, but we explicitly clear
  -- chat_history here for extra safety before removing the profile.
  DELETE FROM public.chat_history WHERE user_id = OLD.id;
  DELETE FROM public.profiles     WHERE id       = OLD.id;
  RETURN OLD;
END;
$$;


-- ============================================================================
-- 4. _set_updated_at() — Add SET search_path = public
--
-- Plain (non-SECURITY DEFINER) trigger function used to stamp updated_at on
-- every UPDATE. Pinning search_path is still best practice: it prevents
-- unexpected resolution of unqualified names if the search_path is ever
-- altered at the session or role level.
-- ============================================================================

CREATE OR REPLACE FUNCTION public._set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;
