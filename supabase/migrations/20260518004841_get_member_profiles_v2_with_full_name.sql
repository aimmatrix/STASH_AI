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
DECLARE
    v_caller UUID := auth.uid();
BEGIN
    IF v_caller IS NULL OR p_user_ids IS NULL OR cardinality(p_user_ids) = 0 THEN
        RETURN;
    END IF;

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
    WHERE p.id = ANY(p_user_ids)
      AND (
          p.id = v_caller
          OR EXISTS (
              SELECT 1
              FROM goal_contributors gc1
              JOIN goal_contributors gc2 ON gc2.goal_id = gc1.goal_id
              WHERE gc1.user_id = v_caller AND gc2.user_id = p.id
          )
          OR EXISTS (
              SELECT 1 FROM goals g
              JOIN goal_contributors gc ON gc.goal_id = g.id
              WHERE g.user_id = v_caller AND gc.user_id = p.id
          )
          OR EXISTS (
              SELECT 1 FROM goals g
              JOIN goal_contributors gc ON gc.goal_id = g.id
              WHERE g.user_id = p.id AND gc.user_id = v_caller
          )
          OR EXISTS (
              SELECT 1 FROM friend_requests fr
              WHERE fr.status = 'accepted'
                AND (
                    (fr.sender_id = v_caller AND fr.recipient_id = p.id)
                    OR (fr.sender_id = p.id AND fr.recipient_id = v_caller)
                )
          )
          OR EXISTS (
              SELECT 1 FROM split_bill_participants sp1
              JOIN split_bill_participants sp2 ON sp2.split_bill_id = sp1.split_bill_id
              WHERE sp1.user_id = v_caller AND sp2.user_id = p.id
          )
      );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_member_profiles(uuid[]) TO authenticated;