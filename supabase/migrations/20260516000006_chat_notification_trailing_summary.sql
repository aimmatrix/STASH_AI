-- ============================================================================
-- Migration: Trailing-summary cron for chat notifications (Phase 02 D-20)
-- ============================================================================
--
-- Handles the "burst then silence" case:
--   - At t=0  Sarah sends msg #1 → push fires, message_count=1, previously_pushed_count=1.
--   - At t=2  Sarah sends msg #2 → suppressed in-function, message_count=2.
--   - At t=8  Sarah sends msg #3 → suppressed in-function, message_count=3.
--   - (silence)
--   - At t=40 cron sees message_count(3) > previously_pushed_count(1)
--             AND now() - last_notified_at = 40s > 30s window
--             → fires a "+2 more messages" follow-up push and sets
--               previously_pushed_count = 3.
--
-- Requires:
--   - pg_cron extension enabled. If pg_cron is NOT available on this
--     project, this migration FAILS LOUDLY rather than silently — the
--     planner explicitly flagged trailing summaries as a non-negotiable
--     correctness requirement.
--   - app.settings.supabase_url AND app.settings.service_role_key set
--     (see Plan 02-04 Task 0).
--   - notify-goal-chat-message edge function accepts an optional
--     `trailing_dedup_id` field in the POST body to trigger the
--     follow-up push branch (added below).
--
-- Safe to re-run.
-- ============================================================================

-- Ensure pg_cron is available. We do NOT attempt to create the extension
-- here — that requires superuser. If it is missing, the migration aborts.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
        RAISE EXCEPTION 'pg_cron extension required for trailing-summary chat pushes (Phase 02 D-20). Enable it via the Supabase dashboard before running this migration.'
            USING ERRCODE = 'P0001';
    END IF;
END$$;

-- ----------------------------------------------------------------------------
-- chat_notification_trailing_summary() — fires "+N more" follow-ups.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION chat_notification_trailing_summary()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    r            RECORD;
    v_url        TEXT := current_setting('app.settings.supabase_url', true) ||
                         '/functions/v1/notify-goal-chat-message';
    v_key        TEXT := current_setting('app.settings.service_role_key', true);
BEGIN
    IF v_url IS NULL OR v_key IS NULL THEN
        RAISE WARNING 'chat_notification_trailing_summary: app.settings.* not set; skipping run';
        RETURN;
    END IF;

    FOR r IN
        SELECT id, message_count, previously_pushed_count
        FROM goal_chat_notification_dedup
        WHERE message_count > previously_pushed_count
          AND last_notified_at IS NOT NULL
          AND NOW() - last_notified_at > INTERVAL '30 seconds'
    LOOP
        -- Mark as pushed BEFORE firing so a concurrent INSERT doesn't get
        -- double-counted between fire-and-update.
        UPDATE goal_chat_notification_dedup
        SET previously_pushed_count = message_count,
            last_notified_at        = NOW()
        WHERE id = r.id;

        PERFORM net.http_post(
            url := v_url,
            headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || v_key
            ),
            body := jsonb_build_object(
                'trailing_dedup_id', r.id,
                'extra_count',       r.message_count - r.previously_pushed_count
            )
        );
    END LOOP;
END;
$$;

COMMENT ON FUNCTION chat_notification_trailing_summary IS
    'Sends trailing-summary push notifications for chat bursts that ended in '
    'silence. Run every minute by pg_cron. Phase 02 D-20.';

-- ----------------------------------------------------------------------------
-- pg_cron schedule: every minute.
-- ----------------------------------------------------------------------------
-- cron.schedule is idempotent only by job name; remove any prior schedule first.
SELECT cron.unschedule('chat_notification_trailing_summary')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'chat_notification_trailing_summary');

SELECT cron.schedule(
    'chat_notification_trailing_summary',
    '* * * * *',
    $cron$ SELECT public.chat_notification_trailing_summary(); $cron$
);
