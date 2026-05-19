-- ============================================================================
-- Migration: Chat notification dedup + trigger (Phase 02 D-19, D-20 — revised)
-- ============================================================================
--
-- Backs the 30-second batching window for new-chat-message push notifications.
-- One row per (sender_id, goal_id) "burst". The edge function reads/writes
-- this row to decide whether to send a single push or suppress and increment.
--
-- previously_pushed_count tracks the message_count value AT THE TIME OF THE
-- LAST PUSH. A trailing-summary cron job (added in migration 20260516000006)
-- compares message_count vs previously_pushed_count and sends a "+N more"
-- follow-up when they diverge AND the window has gone quiet for >30s.
--
-- AFTER INSERT trigger on goal_chat_messages POSTs EVERY insert to the edge
-- function via pg_net (the edge function — not the trigger — handles dedup).
--
-- Safe to re-run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS goal_chat_notification_dedup (
    id                     UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    goal_id                UUID        NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    sender_id              UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    window_started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_notified_at       TIMESTAMPTZ,
    message_count          INT         NOT NULL DEFAULT 0,
    previously_pushed_count INT        NOT NULL DEFAULT 0,

    CONSTRAINT goal_chat_dedup_unique UNIQUE (goal_id, sender_id)
);

CREATE INDEX IF NOT EXISTS idx_goal_chat_dedup_window
    ON goal_chat_notification_dedup (window_started_at);

-- Trailing-summary cron uses this index to cheaply find rows that need a follow-up push.
CREATE INDEX IF NOT EXISTS idx_goal_chat_dedup_trailing
    ON goal_chat_notification_dedup (last_notified_at)
    WHERE message_count > previously_pushed_count;

COMMENT ON TABLE goal_chat_notification_dedup IS
    'One row per (goal, sender) representing an in-flight 30-second batching '
    'window for chat notifications. message_count is the total inserts in the '
    'window so far; previously_pushed_count is the value at the time of the '
    'last push. Trailing-summary cron sends a "+N more" follow-up when they '
    'diverge AND the window has been quiet for >30s. Phase 02 D-20.';

-- ----------------------------------------------------------------------------
-- AFTER INSERT trigger: async POST to the edge function for EVERY insert.
-- Dedup decisions happen INSIDE the edge function — the trigger is dumb.
--
-- Requires:
--   - pg_net extension enabled (already enabled — see prior migrations).
--   - app.settings.supabase_url AND app.settings.service_role_key set via
--     ALTER DATABASE postgres SET app.settings.* — verified by Plan 02-04
--     Task 0 (checkpoint:human-action). If unset, the trigger logs a WARNING
--     and returns NEW (does not abort the INSERT).
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION trigger_notify_goal_chat_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_url  TEXT := current_setting('app.settings.supabase_url', true) ||
                   '/functions/v1/notify-goal-chat-message';
    v_key  TEXT := current_setting('app.settings.service_role_key', true);
BEGIN
    IF v_url IS NULL OR v_key IS NULL THEN
        RAISE WARNING 'notify-goal-chat-message: app.settings.supabase_url or service_role_key is null; skipping push fanout for message %', NEW.id;
        RETURN NEW;
    END IF;

    PERFORM net.http_post(
        url := v_url,
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_key
        ),
        body := jsonb_build_object('message_id', NEW.id)
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_goal_chat_message ON goal_chat_messages;
CREATE TRIGGER trg_notify_goal_chat_message
    AFTER INSERT ON goal_chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION trigger_notify_goal_chat_message();

COMMENT ON FUNCTION trigger_notify_goal_chat_message IS
    'AFTER INSERT trigger that POSTs the new message id to the notify-goal-chat-'
    'message edge function via pg_net. Async; never blocks the insert. Edge '
    'function performs dedup. Phase 02 D-19.';
