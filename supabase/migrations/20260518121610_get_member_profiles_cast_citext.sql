-- username is citext, must cast to text to match declared return type.
-- This was the silent failure causing 'Member' fallback to surface — Postgres
-- raised 42804 at execution time but supabase-js swallowed it into an empty
-- response.
DROP FUNCTION IF EXISTS public.get_member_profiles(uuid[]);

CREATE OR REPLACE FUNCTION public.get_member_profiles(p_user_ids uuid[])
RETURNS TABLE(
    id uuid,
    nickname text,
    username text,
    full_name text,
    email_prefix text,
    avatar_url text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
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
        p.full_name::text,
        CASE
            WHEN au.email IS NOT NULL AND position('@' in au.email) > 1
                THEN split_part(au.email, '@', 1)
            ELSE NULL
        END::text AS email_prefix,
        p.avatar_url::text
    FROM profiles p
    LEFT JOIN auth.users au ON au.id = p.id
    WHERE p.id = ANY(p_user_ids);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_member_profiles(uuid[]) TO authenticated;
NOTIFY pgrst, 'reload schema';