-- ============================================================================
-- Summer Challenge — critical prize-integrity fixes (bug-hunt 2026-08-15)
-- ============================================================================
-- Additive only. Three fixes, all in the service-role award/review path:
--
--   #5  One squad_special per squad per ISO week — a partial unique index so
--       the read-count-then-insert race in summer-day can't mint two 120-pt
--       specials in a week (the second insert now fails 23505, handled in fn).
--
--   #6  summer_submit_award v3 — the daily cap is now bucketed by SOURCE so the
--       weekly squad_special (which sits on top of the member's daily cap) and
--       the regular daily tasks are independent buckets. Previously the cap was
--       applied to the whole day's ledger, so doing the special first zeroed the
--       daily tasks (award order silently destroyed points).
--
--   #7/#8/#9  summer_review_resolve v2:
--       #7 guilty now claws back the user's WHOLE net for the task and revokes
--          ALL their attempts, not just the one flagged row (best-of-attempts
--          deltas otherwise left earlier fraudulent attempts approved & paid).
--       #8 clear respects the organic confidence floor — a shot below it earns
--          0 even when a founder clears the flag.
--       #9 clear scores a squad_special with the special's own 120-pt cap and a
--          WEEKLY bucket, not the 100 member cap against the mint day's ledger
--          (which zeroed a legitimate special shot late in the week).

-- ── #5: at most one squad_special per squad per day ──────────────────────────
-- The double-insert race is always SAME-DAY (both concurrent callers compute the
-- same London day_key), so a plain (squad_id, day_key) partial unique index kills
-- it — and it stays IMMUTABLE (a text::date cast in the key would not). The
-- one-per-WEEK invariant is upheld by summer-day's week-window specialCount check
-- (non-racy across days: day N+1 always sees day N's row before inserting).
CREATE UNIQUE INDEX IF NOT EXISTS summer_tasks_squad_special_day_unique
    ON summer_tasks (squad_id, day_key)
    WHERE kind = 'squad_special';

-- ── #6: summer_submit_award v3 (source-bucketed daily cap) ───────────────────
CREATE OR REPLACE FUNCTION public.summer_submit_award(
    p_user_id     UUID,
    p_task_id     UUID,
    p_attempt_no  INT,
    p_photo_path  TEXT,
    p_lat         NUMERIC,
    p_lng         NUMERIC,
    p_captured_at TIMESTAMPTZ,
    p_confidence  INT,
    p_checks      JSONB,
    p_points      INT,
    p_status      TEXT,
    p_day_key     TEXT,
    p_week_key    TEXT,
    p_squad_id    UUID,
    p_is_redo     BOOLEAN,
    p_daily_cap   INT,
    p_source      TEXT DEFAULT 'task',
    p_squad_best  BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_redo_pool     INT;
    v_day           summer_days%ROWTYPE;
    v_submission_id UUID;
    v_prev_best     INT;
    v_day_awarded   INT;
    v_award         INT := 0;
BEGIN
    SELECT COALESCE((value)::int, 3) INTO v_redo_pool
    FROM summer_config WHERE key = 'redo_pool';
    v_redo_pool := COALESCE(v_redo_pool, 3);

    SELECT * INTO v_day
    FROM summer_days
    WHERE user_id = p_user_id AND day_key = p_day_key
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'no_day');
    END IF;

    IF p_is_redo AND v_day.redos_used >= v_redo_pool THEN
        RETURN jsonb_build_object('error', 'redo_pool_exhausted', 'redos_left', 0);
    END IF;

    BEGIN
        INSERT INTO summer_submissions (
            task_id, user_id, attempt_no, photo_path, lat, lng,
            captured_at, confidence, checks, points, status
        ) VALUES (
            p_task_id, p_user_id, p_attempt_no, p_photo_path, p_lat, p_lng,
            p_captured_at, p_confidence, COALESCE(p_checks, '{}'::jsonb),
            GREATEST(p_points, 0), p_status
        )
        RETURNING id INTO v_submission_id;
    EXCEPTION WHEN unique_violation THEN
        RETURN jsonb_build_object(
            'error', 'duplicate_attempt',
            'redos_left', GREATEST(v_redo_pool - v_day.redos_used, 0)
        );
    END;

    IF p_is_redo THEN
        UPDATE summer_days
        SET redos_used = redos_used + 1
        WHERE user_id = p_user_id AND day_key = p_day_key
        RETURNING * INTO v_day;
    END IF;

    IF p_status = 'approved' THEN
        IF p_squad_best THEN
            SELECT COALESCE(MAX(points), 0) INTO v_prev_best
            FROM summer_submissions
            WHERE task_id = p_task_id
              AND id <> v_submission_id
              AND status = 'approved';
        ELSE
            SELECT COALESCE(MAX(points), 0) INTO v_prev_best
            FROM summer_submissions
            WHERE task_id = p_task_id
              AND user_id = p_user_id
              AND id <> v_submission_id
              AND status = 'approved';
        END IF;

        -- Source-bucketed cap: the weekly squad_special is its own bucket
        -- (scoped to the week), independent of the daily task cap. Any other
        -- source (task / budget_bonus / adjustment) shares the daily bucket.
        -- This makes award order irrelevant — a special done first no longer
        -- consumes the daily cap, and daily tasks no longer consume the special.
        IF p_source = 'squad_special' THEN
            SELECT COALESCE(SUM(points), 0) INTO v_day_awarded
            FROM summer_points_ledger
            WHERE user_id = p_user_id
              AND week_key = p_week_key
              AND source = 'squad_special';
        ELSE
            SELECT COALESCE(SUM(points), 0) INTO v_day_awarded
            FROM summer_points_ledger
            WHERE user_id = p_user_id
              AND day_key = p_day_key
              AND source NOT IN ('referral', 'squad_special');
        END IF;

        v_award := LEAST(
            GREATEST(GREATEST(p_points, 0) - v_prev_best, 0),
            GREATEST(COALESCE(p_daily_cap, 0) - v_day_awarded, 0)
        );

        IF v_award > 0 THEN
            INSERT INTO summer_points_ledger (
                user_id, squad_id, day_key, week_key, source, ref_id, points
            ) VALUES (
                p_user_id, p_squad_id, p_day_key, p_week_key,
                COALESCE(p_source, 'task'), v_submission_id, v_award
            );
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'submission_id', v_submission_id,
        'awarded', v_award,
        'day_total', COALESCE(v_day_awarded, 0) + v_award,
        'redos_used', v_day.redos_used,
        'redos_left', GREATEST(v_redo_pool - v_day.redos_used, 0)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT, BOOLEAN
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT, BOOLEAN
) TO service_role;

-- ── #7/#8/#9: summer_review_resolve v2 ───────────────────────────────────────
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
    v_sub         summer_submissions%ROWTYPE;
    v_task        summer_tasks%ROWTYPE;
    v_mode        TEXT;
    v_squad       UUID;
    v_week        TEXT;
    v_cap         INT;
    v_floor       INT;
    v_prev_best   INT;
    v_day_awarded INT;
    v_points      INT;
    v_award       INT := 0;
    v_net         INT := 0;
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

        -- #8: a shot below the organic confidence floor is never convincing
        -- enough to pay, even when a founder clears the flag. Clearing removes
        -- it from the queue; it just earns nothing.
        SELECT COALESCE((value)::int, 50) INTO v_floor
        FROM summer_config WHERE key = 'confidence_floor';
        IF v_sub.confidence < COALESCE(v_floor, 50) THEN
            v_points := 0;
        END IF;

        -- #9: the squad_special is scored with its OWN points cap and a WEEKLY
        -- bucket (it is a weekly, best-of-squad prize), not the member's daily
        -- cap against the mint day's ledger.
        IF v_task.kind = 'squad_special' THEN
            v_cap := COALESCE((SELECT (value)::int FROM summer_config WHERE key = 'squad_special_points'), 120);
            SELECT COALESCE(MAX(points), 0) INTO v_prev_best
            FROM summer_submissions
            WHERE task_id = v_sub.task_id AND id <> v_sub.id AND status = 'approved';
            SELECT COALESCE(SUM(points), 0) INTO v_day_awarded
            FROM summer_points_ledger
            WHERE user_id = v_sub.user_id AND week_key = v_week AND source = 'squad_special';
        ELSE
            v_cap := CASE WHEN v_mode = 'squad'
                THEN COALESCE((SELECT (value)::int FROM summer_config WHERE key = 'daily_max_squad_member'), 100)
                ELSE COALESCE((SELECT (value)::int FROM summer_config WHERE key = 'daily_max_solo'), 200)
            END;
            SELECT COALESCE(MAX(points), 0) INTO v_prev_best
            FROM summer_submissions
            WHERE task_id = v_sub.task_id AND user_id = v_sub.user_id
              AND id <> v_sub.id AND status = 'approved';
            SELECT COALESCE(SUM(points), 0) INTO v_day_awarded
            FROM summer_points_ledger
            WHERE user_id = v_sub.user_id
              AND day_key = v_task.day_key
              AND source NOT IN ('referral', 'squad_special');
        END IF;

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

    -- #7: awards are best-of-attempts DELTAS spread across the user's
    -- submissions for this task. Revoking only THIS submission's ledger rows
    -- would leave an earlier fraudulent attempt approved and paid. Claw back
    -- the user's whole net for the task and revoke every attempt of theirs.
    SELECT COALESCE(SUM(l.points), 0) INTO v_net
    FROM summer_points_ledger l
    WHERE l.ref_id IN (
        SELECT id FROM summer_submissions
        WHERE task_id = v_sub.task_id AND user_id = v_sub.user_id
    );

    IF v_net > 0 THEN
        INSERT INTO summer_points_ledger (
            user_id, squad_id, day_key, week_key, source, ref_id, points
        ) VALUES (
            v_sub.user_id, v_squad, v_task.day_key, v_week, 'adjustment', v_sub.id, -v_net
        );
    END IF;

    UPDATE summer_submissions
    SET status = 'revoked'
    WHERE task_id = v_sub.task_id AND user_id = v_sub.user_id
      AND status IN ('flagged', 'approved');

    UPDATE summer_participants
    SET banned_until = GREATEST(COALESCE(banned_until, now()), now() + interval '1 day')
    WHERE user_id = v_sub.user_id;

    RETURN jsonb_build_object('ok', true, 'verdict', 'guilty', 'revoked', v_net);
END;
$$;

REVOKE ALL ON FUNCTION public.summer_review_resolve(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.summer_review_resolve(UUID, TEXT) TO service_role;
