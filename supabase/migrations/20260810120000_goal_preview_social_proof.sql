-- Join Shared Goal sheet redesign: the goal preview card now shows who is
-- already in (avatar stack + "Sara, Marco and 2 others are already in") and the
-- goal's target date. get_goal_preview_by_code previously returned neither, so
-- the client had no way to render those without a second, RLS-blocked query
-- (the viewer is not a member yet — that is the whole point of the preview).
--
-- Everything additive: goal_id / name / emoji / target_amount / current_amount /
-- currency_code / percent_complete keep their exact previous shape and values,
-- so the currently-shipped client keeps working against this definition.
--
-- Privacy note: this is SECURITY DEFINER and reachable by anyone holding the
-- 6-character invite code — which is exactly the share token the goal owner
-- handed out. We therefore expose the MINIMUM that makes the social proof read:
-- the FIRST NAME only (split_part on the resolved display name), capped at 4
-- entries, plus a count. No user ids, no usernames, no emails, no avatars.

CREATE OR REPLACE FUNCTION public.get_goal_preview_by_code(p_invite_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_goal goals%ROWTYPE;
    v_percent NUMERIC;
    v_member_count INT;
    v_members JSONB;
BEGIN
    SELECT * INTO v_goal FROM goals
     WHERE invite_code = UPPER(TRIM(p_invite_code)) AND is_shared = true;

    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;

    IF v_goal.target_amount IS NULL OR v_goal.target_amount = 0 THEN
        v_percent := 0;
    ELSE
        v_percent := LEAST(ROUND((v_goal.current_amount / v_goal.target_amount) * 100), 100);
    END IF;

    -- The owner is NOT a goal_contributors row (verified against live data), so
    -- the member set is owner + contributors. UNION (not UNION ALL) plus the
    -- explicit <> guard keeps the owner single-counted even if a legacy row
    -- inserted them as their own contributor.
    WITH member_ids AS (
        SELECT v_goal.user_id AS user_id, 0 AS ord, v_goal.created_at AS joined_at
        UNION
        SELECT gc.user_id, 1, gc.joined_at
          FROM goal_contributors gc
         WHERE gc.goal_id = v_goal.id
           AND gc.user_id IS DISTINCT FROM v_goal.user_id
    ),
    named AS (
        SELECT
            m.ord,
            m.joined_at,
            -- Same precedence as lib/userDisplay.resolveDisplayName: nickname
            -- first, then full_name, then username.
            split_part(
                NULLIF(TRIM(COALESCE(p.nickname, p.full_name, p.username, '')), ''),
                ' ', 1
            ) AS first_name
          FROM member_ids m
          LEFT JOIN profiles p ON p.id = m.user_id
    )
    SELECT
        (SELECT COUNT(*)::int FROM named),
        COALESCE(
            (SELECT jsonb_agg(x.name ORDER BY x.ord, x.joined_at)
               FROM (
                    SELECT ord, joined_at, COALESCE(NULLIF(first_name, ''), 'Someone') AS name
                      FROM named
                     ORDER BY ord, joined_at
                     LIMIT 4
               ) x),
            '[]'::jsonb
        )
      INTO v_member_count, v_members;

    RETURN jsonb_build_object(
        'goal_id', v_goal.id,
        'name', v_goal.name,
        'emoji', v_goal.emoji,
        'target_amount', v_goal.target_amount,
        'current_amount', v_goal.current_amount,
        'currency_code', v_goal.currency_code,
        'percent_complete', v_percent,
        'target_date', v_goal.target_date,
        'member_count', v_member_count,
        'members', v_members
    );
END;
$function$;
