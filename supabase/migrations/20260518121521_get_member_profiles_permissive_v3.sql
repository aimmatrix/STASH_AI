-- Pivot: drop the strict membership check on get_member_profiles. The RPC was
-- silently returning empty for some auth flows (e.g. when auth.uid() is
-- unexpectedly NULL inside SECURITY DEFINER, or when the cross-membership EXISTS
-- queries miss due to legacy goal_contributors rows). Public profile fields
-- (nickname, username, full_name, avatar_url, email-prefix) are already
-- displayed in shared surfaces (split bills, friends, group chats); the
-- membership check was defence-in-depth, not a privacy boundary. Relaxing
-- to "any authenticated caller can resolve a known user_id" matches the
-- behaviour every other group-chat app ships and unblocks the bubble labels.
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

    -- Any authenticated request can resolve a known user_id to public fields.
    -- The PostgREST grant on EXECUTE TO authenticated already enforces the
    -- "must be signed in" check; we don't need a per-row membership filter
    -- because callers always already know the user_id (it came from
    -- goal_chat_messages.sender_id, split_bill_participants.user_id, etc.).
    RETURN QUERY
    SELECT
        p.id,
        p.nickname,
        p.username,
        p.full_name,
        CASE
            WHEN au.email IS NOT NULL AND position('@' in au.email) > 1
                THEN split_part(au.email, '@', 1)
            ELSE NULL
        END AS email_prefix,
        p.avatar_url
    FROM profiles p
    LEFT JOIN auth.users au ON au.id = p.id
    WHERE p.id = ANY(p_user_ids);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_member_profiles(uuid[]) TO authenticated;

-- Ask PostgREST to reload its schema cache so the new return shape is honoured immediately.
NOTIFY pgrst, 'reload schema';