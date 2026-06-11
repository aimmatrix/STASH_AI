-- SECURITY: get_member_profiles leaked PII to any caller, including anon.
-- It was SECURITY DEFINER, EXECUTE-granted to anon, and returned full_name plus
-- email_prefix (split_part(auth.users.email,'@',1)) for ANY requested user id with
-- no membership/auth check — so anyone with the public anon key could batch-resolve
-- arbitrary users' real name + email local-part from harvested UUIDs.
--
-- Fix: revoke anon, and drop the two sensitive columns from the projection. The
-- app uses this RPC only to resolve a display name with priority
-- nickname > username > full_name > email_prefix; username is mandatory since the
-- username-foundation migration, so removing the lower fallbacks never changes what
-- users actually see. nickname/username/avatar are already public via user search.
DROP FUNCTION IF EXISTS public.get_member_profiles(uuid[]);

CREATE OR REPLACE FUNCTION public.get_member_profiles(p_user_ids uuid[])
RETURNS TABLE(
    id uuid,
    nickname text,
    username text,
    avatar_url text,
    is_pro boolean,
    is_verified boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
    IF p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        p.id,
        p.nickname::text,
        p.username::text,
        p.avatar_url::text,
        COALESCE(p.is_pro, false)      AS is_pro,
        COALESCE(p.is_verified, false) AS is_verified
    FROM profiles p
    WHERE p.id = ANY(p_user_ids);
END;
$function$;

REVOKE ALL ON FUNCTION public.get_member_profiles(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_member_profiles(uuid[]) TO authenticated, service_role;
