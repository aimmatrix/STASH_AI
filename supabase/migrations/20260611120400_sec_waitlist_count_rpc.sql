-- SECURITY (additive half of the waitlist fix): the waitlist table exposes
-- email + user_id to any authenticated user via `waitlist_select_authenticated`
-- (SELECT USING true), intended only to power a per-feature "X people waiting"
-- count. This RPC provides that count without exposing any row, so the broad
-- SELECT policy can be replaced with own-rows-only.
--
-- This migration is additive and safe to apply immediately. The matching policy
-- tightening (20260611120600_*SHIP_WITH_CLIENT) must deploy WITH the pro-tier
-- client that calls this RPC instead of a raw COUNT query, or the live app's
-- waitlist total would read as the caller's own rows only.
CREATE OR REPLACE FUNCTION public.waitlist_feature_count(p_feature text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
    SELECT count(*)::integer FROM waitlist WHERE feature = p_feature;
$function$;

REVOKE ALL ON FUNCTION public.waitlist_feature_count(text) FROM public;
GRANT EXECUTE ON FUNCTION public.waitlist_feature_count(text) TO authenticated, anon;
