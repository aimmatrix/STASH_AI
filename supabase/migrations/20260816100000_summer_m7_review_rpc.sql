-- ============================================================================
-- Summer Challenge — M7: founder review resolution RPC
-- ============================================================================
-- The ONE write path for review verdicts, mirroring summer_submit_award's
-- shape (service-role only, whole verdict in one transaction). Called by the
-- summer-review edge fn (ADMIN_USER_IDS-gated) — clients never touch it.
--
--   clear  (flagged → approved): award what the shot would have earned —
--          round(confidence% × max_points) — under the SAME best-of-attempts
--          and daily-cap rules the organic award path applies, into the
--          submission's ORIGINAL day/week so weekly standings stay honest.
--   guilty (flagged|approved → revoked): reverse this submission's net ledger
--          points with a negative source='adjustment' row (append-only ledger:
--          nothing is deleted) + 1-day ban. Works on approved rows too — the
--          winner audit needs to revoke after the fact, not just triage flags.

CREATE OR REPLACE FUNCTION public.summer_review_resolve(
    p_submission_id UUID,
    p_verdict TEXT  -- 'clear' | 'guilty'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sub        summer_submissions%ROWTYPE;
    v_task       summer_tasks%ROWTYPE;
    v_mode       TEXT;
    v_squad      UUID;
    v_week       TEXT;
    v_cap        INT;
    v_prev_best  INT;
    v_day_awarded INT;
    v_points     INT;
    v_award      INT := 0;
    v_net        INT := 0;
BEGIN
    IF p_verdict NOT IN ('clear', 'guilty') THEN
        RETURN jsonb_build_object('error', 'bad_verdict');
    END IF;

    SELECT * INTO v_sub FROM summer_submissions WHERE id = p_submission_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'not_found');
    END IF;

    SELECT * INTO v_task FROM summer_tasks WHERE id = v_sub.task_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'task_missing');
    END IF;
    v_week := to_char(date_trunc('week', v_task.day_key::date)::date, 'YYYY-MM-DD');

    SELECT mode, squad_id INTO v_mode, v_squad
    FROM summer_participants WHERE user_id = v_sub.user_id;

    IF p_verdict = 'clear' THEN
        IF v_sub.status <> 'flagged' THEN
            RETURN jsonb_build_object('error', 'not_flagged', 'status', v_sub.status);
        END IF;

        v_points := ROUND((v_sub.confidence / 100.0) * v_task.max_points);
        v_cap := CASE WHEN v_mode = 'squad'
            THEN COALESCE((SELECT (value)::int FROM summer_config WHERE key = 'daily_max_squad_member'), 100)
            ELSE COALESCE((SELECT (value)::int FROM summer_config WHERE key = 'daily_max_solo'), 200)
        END;

        -- Best-of-attempts: squad specials count the whole squad's best,
        -- exactly like p_squad_best in summer_submit_award.
        IF v_task.kind = 'squad_special' THEN
            SELECT COALESCE(MAX(points), 0) INTO v_prev_best
            FROM summer_submissions
            WHERE task_id = v_sub.task_id AND id <> v_sub.id AND status = 'approved';
        ELSE
            SELECT COALESCE(MAX(points), 0) INTO v_prev_best
            FROM summer_submissions
            WHERE task_id = v_sub.task_id AND user_id = v_sub.user_id
              AND id <> v_sub.id AND status = 'approved';
        END IF;

        SELECT COALESCE(SUM(points), 0) INTO v_day_awarded
        FROM summer_points_ledger
        WHERE user_id = v_sub.user_id
          AND day_key = v_task.day_key
          AND source <> 'referral';

        v_award := LEAST(
            GREATEST(v_points - v_prev_best, 0),
            GREATEST(v_cap - v_day_awarded, 0)
        );

        UPDATE summer_submissions
        SET status = 'approved', points = v_points
        WHERE id = v_sub.id;

        IF v_award > 0 THEN
            INSERT INTO summer_points_ledger (
                user_id, squad_id, day_key, week_key, source, ref_id, points
            ) VALUES (
                v_sub.user_id, v_squad, v_task.day_key, v_week,
                CASE WHEN v_task.kind = 'squad_special' THEN 'squad_special' ELSE 'task' END,
                v_sub.id, v_award
            );
        END IF;

        RETURN jsonb_build_object('ok', true, 'verdict', 'clear', 'points', v_points, 'awarded', v_award);
    END IF;

    -- guilty
    IF v_sub.status NOT IN ('flagged', 'approved') THEN
        RETURN jsonb_build_object('error', 'already_resolved', 'status', v_sub.status);
    END IF;

    SELECT COALESCE(SUM(points), 0) INTO v_net
    FROM summer_points_ledger WHERE ref_id = v_sub.id;

    IF v_net > 0 THEN
        INSERT INTO summer_points_ledger (
            user_id, squad_id, day_key, week_key, source, ref_id, points
        ) VALUES (
            v_sub.user_id, v_squad, v_task.day_key, v_week, 'adjustment', v_sub.id, -v_net
        );
    END IF;

    UPDATE summer_submissions SET status = 'revoked' WHERE id = v_sub.id;

    UPDATE summer_participants
    SET banned_until = GREATEST(COALESCE(banned_until, now()), now() + interval '1 day')
    WHERE user_id = v_sub.user_id;

    RETURN jsonb_build_object('ok', true, 'verdict', 'guilty', 'revoked', v_net);
END;
$$;

REVOKE ALL ON FUNCTION public.summer_review_resolve(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.summer_review_resolve(UUID, TEXT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.summer_review_resolve(UUID, TEXT) TO service_role;
