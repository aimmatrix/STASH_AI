-- ============================================================================
-- Migration: Shared Goal Notification + Privacy Fixes
-- ============================================================================
--
-- Why this exists:
--   1. Add an idempotency marker for shared-goal contribution notifications so
--      the edge function can only fan out once per contribution.
--   2. Return the inserted contribution id from add_shared_goal_contribution()
--      so the app can reference a trusted server-created row.
--   3. Remove contributor email addresses from get_shared_goal_detail() because
--      the client only needs display names.
-- ============================================================================

ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS notification_sent_at TIMESTAMPTZ;

COMMENT ON COLUMN goal_contributions.notification_sent_at IS
    'Set once the shared-goal push notification fanout succeeds. Used for idempotent notification delivery.';


CREATE OR REPLACE FUNCTION add_shared_goal_contribution(
    p_goal_id UUID,
    p_amount  NUMERIC,
    p_note    TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller          UUID    := auth.uid();
    v_goal            goals%ROWTYPE;
    v_is_member       BOOLEAN := false;
    v_new_total       NUMERIC;
    v_contribution_id UUID;
BEGIN
    SELECT *
      INTO v_goal
      FROM goals
     WHERE id        = p_goal_id
       AND is_shared = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'error',   'goal_not_found',
            'message', 'Shared goal not found.'
        );
    END IF;

    IF v_goal.user_id = v_caller THEN
        v_is_member := true;
    ELSE
        SELECT EXISTS (
            SELECT 1
              FROM goal_contributors
             WHERE goal_id = p_goal_id
               AND user_id = v_caller
        ) INTO v_is_member;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object(
            'error',   'not_a_member',
            'message', 'You are not a contributor of this goal.'
        );
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN jsonb_build_object(
            'error',   'invalid_amount',
            'message', 'Contribution amount must be greater than zero.'
        );
    END IF;

    UPDATE goals
       SET current_amount = current_amount + p_amount
     WHERE id = p_goal_id
    RETURNING current_amount INTO v_new_total;

    INSERT INTO goal_contributions (goal_id, contributor_id, amount, note)
    VALUES (p_goal_id, v_caller, p_amount, p_note)
    RETURNING id INTO v_contribution_id;

    RETURN jsonb_build_object(
        'success',             true,
        'new_total',           v_new_total,
        'contribution_amount', p_amount,
        'goal_id',             p_goal_id,
        'contribution_id',     v_contribution_id
    );
END;
$$;

COMMENT ON FUNCTION add_shared_goal_contribution(UUID, NUMERIC, TEXT) IS
    'Atomically increments goals.current_amount, logs a goal_contributions row, '
    'and returns the inserted contribution id for trusted downstream workflows '
    'such as push notifications.';

GRANT EXECUTE ON FUNCTION add_shared_goal_contribution(UUID, NUMERIC, TEXT) TO authenticated;


CREATE OR REPLACE FUNCTION get_shared_goal_detail(p_goal_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller            UUID := auth.uid();
    v_goal              goals%ROWTYPE;
    v_caller_is_creator BOOLEAN;
    v_is_member         BOOLEAN;
    v_contributors      JSONB;
    v_contributions     JSONB;
BEGIN
    SELECT *
      INTO v_goal
      FROM goals
     WHERE id        = p_goal_id
       AND is_shared = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'goal_not_found');
    END IF;

    v_caller_is_creator := (v_goal.user_id = v_caller);

    IF NOT v_caller_is_creator THEN
        SELECT EXISTS (
            SELECT 1
              FROM goal_contributors
             WHERE goal_id = p_goal_id
               AND user_id = v_caller
        ) INTO v_is_member;
    ELSE
        v_is_member := true;
    END IF;

    IF NOT v_is_member THEN
        RETURN jsonb_build_object('error', 'not_a_member');
    END IF;

    SELECT jsonb_agg(
        jsonb_build_object(
            'user_id',      m.uid,
            'display_name', COALESCE(
                                NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                                NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                                SPLIT_PART(u.email, '@', 1)
                            ),
            'is_creator',   (m.uid = v_goal.user_id),
            'joined_at',    m.joined_at
        )
        ORDER BY (m.uid = v_goal.user_id) DESC, m.joined_at ASC NULLS FIRST
    )
    INTO v_contributors
    FROM (
        SELECT v_goal.user_id     AS uid,
               v_goal.created_at  AS joined_at
        UNION ALL
        SELECT user_id, joined_at
          FROM goal_contributors
         WHERE goal_id = p_goal_id
    ) AS m(uid, joined_at)
    JOIN auth.users u ON u.id = m.uid;

    SELECT jsonb_agg(
        jsonb_build_object(
            'id',             c.id,
            'contributor_id', c.contributor_id,
            'display_name',   COALESCE(
                                  NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
                                  NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
                                  SPLIT_PART(u.email, '@', 1)
                              ),
            'is_creator',     (c.contributor_id = v_goal.user_id),
            'amount',         c.amount,
            'note',           c.note,
            'created_at',     c.created_at
        )
        ORDER BY c.created_at DESC
    )
    INTO v_contributions
    FROM goal_contributions c
    JOIN auth.users u ON u.id = c.contributor_id
    WHERE c.goal_id    = p_goal_id
      AND c.created_at >= COALESCE(v_goal.share_history_start_at, v_goal.created_at);

    RETURN jsonb_build_object(
        'goal', jsonb_build_object(
            'id',                      v_goal.id,
            'user_id',                 v_goal.user_id,
            'name',                    v_goal.name,
            'emoji',                   v_goal.emoji,
            'target_amount',           v_goal.target_amount,
            'current_amount',          v_goal.current_amount,
            'invite_code',             v_goal.invite_code,
            'target_date',             v_goal.target_date,
            'created_at',              v_goal.created_at,
            'share_history_start_at',  v_goal.share_history_start_at
        ),
        'contributors',       COALESCE(v_contributors,  '[]'::JSONB),
        'contributions',      COALESCE(v_contributions, '[]'::JSONB),
        'caller_is_creator',  v_caller_is_creator,
        'caller_id',          v_caller
    );
END;
$$;

COMMENT ON FUNCTION get_shared_goal_detail(UUID) IS
    'Returns the shared-goal detail payload without exposing contributor email addresses. '
    'Includes goal fields, display names, contribution history, and creator/member access checks.';

GRANT EXECUTE ON FUNCTION get_shared_goal_detail(UUID) TO authenticated;
