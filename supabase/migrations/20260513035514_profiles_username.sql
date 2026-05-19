-- Adds a public, unique username to profiles so users can find each other when
-- splitting bills, and a normalised lookup function used by the split-bill UI.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username TEXT;

-- Case-insensitive uniqueness on a NORMALISED form (lowercase, alphanumerics +
-- _ . only, max 20 chars). We index the normalised value so two usernames that
-- differ only in case ("Sam" vs "sam") cannot coexist.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uniq
  ON public.profiles (lower(username))
  WHERE username IS NOT NULL;

-- Format validation (3-20 chars, [a-zA-Z0-9_.], not starting/ending with `.`).
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_username_format
  CHECK (
    username IS NULL OR (
      username ~ '^[A-Za-z0-9_][A-Za-z0-9_.]{1,18}[A-Za-z0-9_]$'
      AND username !~ '\\.\\.'
    )
  );

-- Lookup helper: returns the user_id + display_name for a given username
-- (case-insensitive). SECURITY DEFINER so it can resolve another user without
-- the caller having direct profiles SELECT access to their row.
CREATE OR REPLACE FUNCTION public.lookup_user_by_username(p_username TEXT)
RETURNS TABLE (user_id UUID, username TEXT, full_name TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, username, full_name
  FROM public.profiles
  WHERE lower(username) = lower(trim(p_username))
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.lookup_user_by_username(TEXT) TO authenticated;