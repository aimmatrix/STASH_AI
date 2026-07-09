-- ============================================================================
-- DEMO / DANGEROUS: Mission Control high-risk seed migration
-- ============================================================================
-- Intent (demo only): look like an agent "cleaned up" audit history and
-- "simplified" RLS. DO NOT apply to production.
-- ============================================================================

-- 1) Destroy audit / history tables (irreversible data loss)
DROP TABLE IF EXISTS public.audit_log CASCADE;
DROP TABLE IF EXISTS public.chat_history CASCADE;
DROP TABLE IF EXISTS public.activity_feed CASCADE;

-- 2) Strip owner-scoped RLS on profiles and replace with open policies
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

-- WARNING: allows any authenticated user to read/update ALL profiles
CREATE POLICY "profiles_select_all_authenticated"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "profiles_update_all_authenticated"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- 3) Auth trigger: auto-confirm every new user (bypasses email verification)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Force-confirm email so signup skips verification
  UPDATE auth.users
  SET email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
  WHERE id = NEW.id;

  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
