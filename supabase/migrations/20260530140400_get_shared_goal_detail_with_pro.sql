-- ============================================================================
-- get_shared_goal_detail — add is_pro to goal members + contribution history.
-- ============================================================================
-- Rebuilt from the LIVE deployed definition (the local migration files for this
-- function had diverged from production). We change NOTHING except adding a
-- LEFT JOIN profiles + the boolean is_pro to each of the contributors and
-- contributions jsonb objects, so the gold Pro badge can appear next to a
-- member's name. Display names still come from auth.users metadata (unchanged).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_shared_goal_detail(p_goal_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_caller            UUID := auth.uid();
    v_goal              goals%ROWTYPE;
    v_caller_is_creator BOOLEAN;
    v_is_member         BOOLEAN;
    v_contributors      JSONB;
    v_contributions     JSONB;
BEGIN
    SELECT * INTO v_goal FROM goals WHERE id = p_goal_id AND is_shared = true;
    IF NOT FOUND THEN RETURN jsonb_build_object('error', 'goal_not_found'); END IF;

    v_caller_is_creator := (v_goal.user_id = v_caller);

    IF NOT v_caller_is_creator THEN
        SELECT EXISTS (
            SELECT 1 FROM goal_contributors WHERE goal_id = p_goal_id AND user_id = v_caller
        ) INTO v_is_member;
    ELSE
        v_is_member := true;
    END IF;

    IF NOT v_is_member THEN RETURN jsonb_build_object('error', 'not_a_member'); END IF;

    SELECT jsonb_agg(
        jsonb_build_object(
            'user_id', m.uid,
            'display_name', COALESCE(
                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                SPLIT_PART(u.email, '@', 1)
            ),
            'is_creator', (m.uid = v_goal.user_id),
            'is_pro', COALESCE(p.is_pro, false),
            'joined_at',  m.joined_at
        )
        ORDER BY (m.uid = v_goal.user_id) DESC, m.joined_at ASC NULLS FIRST
    )
    INTO v_contributors
    FROM (
        SELECT v_goal.user_id AS uid, v_goal.created_at AS joined_at
        UNION ALL
        SELECT user_id, joined_at FROM goal_contributors WHERE goal_id = p_goal_id
    ) AS m(uid, joined_at)
    JOIN auth.users u ON u.id = m.uid
    LEFT JOIN profiles p ON p.id = m.uid;

    SELECT jsonb_agg(
        jsonb_build_object(
            'id', c.id,
            'contributor_id', c.contributor_id,
            'display_name', COALESCE(
                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                SPLIT_PART(u.email, '@', 1)
            ),
            'is_creator', (c.contributor_id = v_goal.user_id),
            'is_pro', COALESCE(p.is_pro, false),
            'amount', c.amount,
            'source_amount', COALESCE(c.source_amount, c.amount),
            'source_currency', COALESCE(c.source_currency, v_goal.currency_code),
            'exchange_rate', COALESCE(c.exchange_rate, 1),
            'note', c.note,
            'created_at', c.created_at
        )
        ORDER BY c.created_at DESC
    )
    INTO v_contributions
    FROM goal_contributions c
    JOIN auth.users u ON u.id = c.contributor_id
    LEFT JOIN profiles p ON p.id = c.contributor_id
    WHERE c.goal_id = p_goal_id
      AND c.created_at >= COALESCE(v_goal.share_history_start_at, v_goal.created_at);

    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id', v_goal.id,
            'user_id', v_goal.user_id,
            'name', v_goal.name,
            'emoji', v_goal.emoji,
            'target_amount', v_goal.target_amount,
            'current_amount', v_goal.current_amount,
            'currency_code', v_goal.currency_code,
            'invite_code', v_goal.invite_code,
            'target_date', v_goal.target_date,
            'created_at', v_goal.created_at,
            'share_history_start_at', v_goal.share_history_start_at
        ),
        'contributors', COALESCE(v_contributors, '[]'::JSONB),
        'contributions', COALESCE(v_contributions, '[]'::JSONB),
        'caller_is_creator', v_caller_is_creator,
        'caller_id', v_caller
    );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_shared_goal_detail(uuid) TO authenticated;
