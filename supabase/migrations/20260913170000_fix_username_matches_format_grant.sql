-- 20260913160000_username_allow_periods revoked EXECUTE on
-- username_matches_format from PUBLIC (correct, matches the other username
-- functions) but never granted it to authenticated. Because it's called
-- inside the profiles_username_format CHECK constraint, EVERY update to the
-- profiles table by an authenticated user started failing with
-- "permission denied for function username_matches_format" the moment the
-- migration landed (confirmed live: lib/subscription.ts sync loop).
--
-- Also pins search_path (flagged by the security advisor) since it was
-- missing on this one function alongside the grant fix.
CREATE OR REPLACE FUNCTION public.username_matches_format(p_username text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $$
    SELECT p_username ~ '^[A-Za-z0-9_][A-Za-z0-9_.]{1,18}[A-Za-z0-9_]$'
       AND p_username !~ '\.\.';
$$;

REVOKE ALL ON FUNCTION public.username_matches_format(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.username_matches_format(text) TO authenticated;
