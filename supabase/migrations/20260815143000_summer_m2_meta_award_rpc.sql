-- ============================================================================
-- Summer Challenge — M2: task meta + transactional award RPC
-- ============================================================================
-- Additive follow-up to 20260815120000_summer_challenge_m1.
--
--   • summer_tasks.meta — machine-readable extras the M1 columns don't carry:
--     `rule` for action tasks ({type:'txn_count', min:N}, checked at claim in
--     summer-day) and, later, an optional pinned `target` {lat,lng,radius_m}
--     for GPS-gated tasks.
--   • summer_submit_award — the ONE write path for scores. summer-day (claims)
--     and summer-submit (photo verdicts) both call it; nothing else may.
--     Everything the spec demands "in one transaction" lives here: redo-pool
--     consumption, the attempt insert, best-of-attempts delta, and the daily
--     cap — serialized per user+day by locking the summer_days row.
--
-- Awarding model (why delta, not absolute): "best submission per task counts".
-- The ledger is append-only, so an improved redo awards only the improvement
-- (new_points − best_prior). SUM(ledger) for the task then equals the best
-- attempt, no rewrites needed. The daily cap is applied to the delta at award
-- time; referral points are outside the daily cap (weekly-capped in M6).
-- ============================================================================

ALTER TABLE summer_tasks
    ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}';

COMMENT ON COLUMN summer_tasks.meta IS
    'Machine-readable extras: {rule:{type:''txn_count'',min:N}} for action '
    'tasks; optional {target:{lat,lng,radius_m}} to GPS-gate a task.';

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
    p_source      TEXT DEFAULT 'task'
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

    -- Serialize everything for this user+day on the day row.
    SELECT * INTO v_day
    FROM summer_days
    WHERE user_id = p_user_id AND day_key = p_day_key
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('error', 'no_day');
    END IF;

    -- The FOR UPDATE lock above serializes concurrent submits for this
    -- user+day, so the pool check reads settled state. The increment happens
    -- AFTER the guarded insert: a duplicate-attempt race must not burn a redo.
    IF p_is_redo AND v_day.redos_used >= v_redo_pool THEN
        RETURN jsonb_build_object(
            'error', 'redo_pool_exhausted',
            'redos_left', 0
        );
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
        SELECT COALESCE(MAX(points), 0) INTO v_prev_best
        FROM summer_submissions
        WHERE task_id = p_task_id
          AND user_id = p_user_id
          AND id <> v_submission_id
          AND status = 'approved';

        SELECT COALESCE(SUM(points), 0) INTO v_day_awarded
        FROM summer_points_ledger
        WHERE user_id = p_user_id
          AND day_key = p_day_key
          AND source <> 'referral';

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

-- Service-role only — this is the scoring write path, clients never reach it.
REVOKE ALL ON FUNCTION public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT
) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT
) TO service_role;
