-- ============================================================================
-- Migration: Goals Visibility + Shared Goal Reliability
-- ============================================================================
--
-- Why this exists:
--   1. Reassert the goals SELECT policy so a user can always read:
--      - goals they own
--      - shared goals they have joined
--   2. Normalize shared-goal fields server-side so invite codes are always
--      present, upper-case, and paired with a share-history timestamp.
--   3. Make join_shared_goal() race-safe and return goal metadata in all
--      non-error flows, including "own_goal".
-- ============================================================================

CREATE OR REPLACE FUNCTION normalize_shared_goal_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.is_shared := COALESCE(NEW.is_shared, false);

    IF NEW.is_shared THEN
        IF NEW.invite_code IS NULL OR BTRIM(NEW.invite_code) = '' THEN
            NEW.invite_code := generate_invite_code();
        ELSE
            NEW.invite_code := UPPER(BTRIM(NEW.invite_code));
        END IF;

        IF NEW.share_history_start_at IS NULL THEN
            IF TG_OP = 'INSERT' THEN
                NEW.share_history_start_at := COALESCE(NEW.created_at, NOW());
            ELSIF COALESCE(OLD.is_shared, false) = false THEN
                NEW.share_history_start_at := NOW();
            ELSE
                NEW.share_history_start_at := COALESCE(OLD.share_history_start_at, NOW());
            END IF;
        END IF;
    ELSE
        NEW.invite_code := NULL;
        NEW.share_history_start_at := NULL;
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION normalize_shared_goal_fields() IS
    'Normalizes shared-goal fields before writes: generates invite codes when missing, '
    'uppercases provided codes, and ensures share_history_start_at is set when a goal becomes shared.';

DROP TRIGGER IF EXISTS trg_normalize_shared_goal_fields ON goals;

CREATE TRIGGER trg_normalize_shared_goal_fields
    BEFORE INSERT OR UPDATE ON goals
    FOR EACH ROW
    EXECUTE FUNCTION normalize_shared_goal_fields();

DROP POLICY IF EXISTS "goals_owner_select" ON goals;
DROP POLICY IF EXISTS "goals_select" ON goals;

CREATE POLICY "goals_select"
    ON goals
    FOR SELECT
    TO authenticated
    USING (
        user_id = auth.uid()
        OR (
            is_shared = true
            AND id IN (
                SELECT goal_id
                  FROM goal_contributors
                 WHERE user_id = auth.uid()
            )
        )
    );

COMMENT ON POLICY "goals_select" ON goals IS
    'Goal owners can read their own goals. Contributors can read shared goals they joined.';

CREATE OR REPLACE FUNCTION join_shared_goal(p_invite_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller        UUID := auth.uid();
    v_goal          goals%ROWTYPE;
    v_is_pro        BOOLEAN;
    v_joined_count  INT;
BEGIN
    SELECT *
      INTO v_goal
      FROM goals
     WHERE invite_code = UPPER(TRIM(p_invite_code))
       AND is_shared = true;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'error',   'invalid_code',
            'message', 'No shared goal found for that code. Double-check and try again.'
        );
    END IF;

    IF v_goal.user_id = v_caller THEN
        RETURN jsonb_build_object(
            'error',          'own_goal',
            'message',        'This is your own goal — you''re already the creator.',
            'goal_id',        v_goal.id,
            'goal_name',      v_goal.name,
            'goal_emoji',     v_goal.emoji,
            'target_amount',  v_goal.target_amount,
            'current_amount', v_goal.current_amount
        );
    END IF;

    IF EXISTS (
        SELECT 1
          FROM goal_contributors
         WHERE goal_id = v_goal.id
           AND user_id = v_caller
    ) THEN
        RETURN jsonb_build_object(
            'error',          'already_member',
            'message',        'You''re already contributing to this goal.',
            'goal_id',        v_goal.id,
            'goal_name',      v_goal.name,
            'goal_emoji',     v_goal.emoji,
            'target_amount',  v_goal.target_amount,
            'current_amount', v_goal.current_amount
        );
    END IF;

    SELECT is_pro
      INTO v_is_pro
      FROM profiles
     WHERE id = v_caller;

    IF NOT COALESCE(v_is_pro, false) THEN
        SELECT COUNT(*)
          INTO v_joined_count
          FROM goal_contributors gc
          JOIN goals g ON g.id = gc.goal_id
         WHERE gc.user_id = v_caller
           AND g.is_shared = true;

        IF v_joined_count >= 1 THEN
            RETURN jsonb_build_object(
                'error',   'free_tier_limit',
                'message', 'Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.'
            );
        END IF;
    END IF;

    INSERT INTO goal_contributors (goal_id, user_id)
    VALUES (v_goal.id, v_caller)
    ON CONFLICT (goal_id, user_id) DO NOTHING;

    RETURN jsonb_build_object(
        'success',        true,
        'goal_id',        v_goal.id,
        'goal_name',      v_goal.name,
        'goal_emoji',     v_goal.emoji,
        'target_amount',  v_goal.target_amount,
        'current_amount', v_goal.current_amount
    );
END;
$$;

GRANT EXECUTE ON FUNCTION join_shared_goal(TEXT) TO authenticated;
