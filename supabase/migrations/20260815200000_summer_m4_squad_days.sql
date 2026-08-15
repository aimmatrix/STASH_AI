-- ============================================================================
-- Summer Challenge — M4: squad day-generation lock
-- ============================================================================
-- Squad task sets are SHARED rows (summer_tasks.squad_id), generated lazily by
-- whichever member calls summer-day first after London midnight — exactly the
-- summer_days pattern, but squads had no per-day row to race on. This table is
-- that lock: the INSERT ... ON CONFLICT DO NOTHING winner generates, everyone
-- else reads. Nothing else lives here; member budgets stay in summer_days
-- (private), squad scores stay in the ledger.

CREATE TABLE IF NOT EXISTS summer_squad_days (
    squad_id     UUID NOT NULL REFERENCES summer_squads(id) ON DELETE CASCADE,
    day_key      TEXT NOT NULL CHECK (day_key ~ '^\d{4}-\d{2}-\d{2}$'),
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (squad_id, day_key)
);

ALTER TABLE summer_squad_days ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "summer_squad_days_select" ON summer_squad_days;
CREATE POLICY "summer_squad_days_select"
    ON summer_squad_days FOR SELECT
    TO authenticated
    USING (public.is_summer_squad_member(squad_id));
-- No write policies: summer-day fn (service role) only.

-- ============================================================================
-- summer_submit_award v2 — squad-best delta for the weekly special
-- ============================================================================
-- New p_squad_best flag: when true, prev_best is the best APPROVED submission
-- for the task across the WHOLE squad (any user), not just the caller. The
-- weekly squad_special is one shared prize — two members both shooting it must
-- award the improvement over the squad's standing best, never twice. Old
-- 16-arg signature is dropped (only the summer fns call this, redeployed in
-- the same change).

DROP FUNCTION IF EXISTS public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT
);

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

REVOKE ALL ON FUNCTION public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT, BOOLEAN
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT, BOOLEAN
) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.summer_submit_award(
    UUID, UUID, INT, TEXT, NUMERIC, NUMERIC, TIMESTAMPTZ, INT, JSONB, INT,
    TEXT, TEXT, TEXT, UUID, BOOLEAN, INT, TEXT, BOOLEAN
) TO service_role;
