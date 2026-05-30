-- ============================================================================
-- get_member_profiles — add is_pro so chat bubbles, split-bill participants and
-- any member surface can render the gold Pro badge.
-- ============================================================================
-- Rebuilt from the LIVE deployed definition (which casts citext->text per the
-- get_member_profiles_cast_citext migration). We add ONLY the boolean is_pro to
-- the existing public fields. Nothing else sensitive (subscription_status,
-- period_end, stripe ids, full email) is exposed. SECURITY DEFINER already
-- governs this RPC. Return-type change requires DROP + CREATE.
-- ============================================================================
DROP FUNCTION IF EXISTS public.get_member_profiles(uuid[]);

CREATE OR REPLACE FUNCTION public.get_member_profiles(p_user_ids uuid[])
RETURNS TABLE(
    id uuid,
    nickname text,
    username text,
    full_name text,
    email_prefix text,
    avatar_url text,
    is_pro boolean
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
        p.avatar_url::text,
        COALESCE(p.is_pro, false) AS is_pro
    FROM profiles p
    LEFT JOIN auth.users au ON au.id = p.id
    WHERE p.id = ANY(p_user_ids);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_member_profiles(uuid[]) TO authenticated;

-- Ask PostgREST to reload its schema cache so the new return shape is honoured immediately.
NOTIFY pgrst, 'reload schema';
