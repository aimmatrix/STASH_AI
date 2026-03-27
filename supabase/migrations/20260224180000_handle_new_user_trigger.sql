-- ============================================================================
-- Migration: Auto-create profiles row on auth.users INSERT
-- ============================================================================
--
-- Problem: transactions.user_id now references profiles(id) ON DELETE CASCADE
-- (established in 20260224130000_cascade_delete_account.sql).  If a profile
-- row doesn't exist when the app tries to insert a transaction, Postgres
-- raises FK violation 23503.
--
-- Solution: standard Supabase pattern — a SECURITY DEFINER trigger on
-- auth.users that inserts a minimal profile row immediately after every
-- new sign-up.  ON CONFLICT DO NOTHING makes it safe to re-run or to
-- call from migration scripts without duplicating rows.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id)
    VALUES (NEW.id)
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.handle_new_user() IS
    'AFTER INSERT trigger on auth.users. Creates a minimal profiles row so '
    'that FK constraints (e.g. transactions.user_id → profiles.id) are '
    'satisfied from the moment the user account is created.';

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();
