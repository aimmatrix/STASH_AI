-- ============================================================================
-- Migration: goal-chat push notifications — wire the missing auth config
-- ============================================================================
-- The AFTER INSERT trigger (20260516000003) and trailing-summary cron
-- (20260516000006) read app.settings.supabase_url / service_role_key GUCs
-- that were never set in prod (the plan's "checkpoint:human-action"), so
-- every chat-push fanout was silently skipped since the feature shipped.
--
-- Replaces the GUC dependency with a dedicated low-privilege secret that is
-- generated INSIDE the database (encode(gen_random_bytes(32),'hex')) and
-- never leaves it: the trigger sends it as the bearer, and the edge function
-- verifies callers by reading it back via the service_role-only getter
-- get_system_secret('chat_notify_secret'). Strictly safer than the original
-- design (no all-powerful service-role key parked in a GUC). GUC fallback
-- kept in both functions.
--
-- NOTE: applied to prod 2026-06-10 via MCP. notify-goal-chat-message edge
-- function redeployed same day with --no-verify-jwt + the dual bearer check.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS system_config_secrets (
    name  TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
ALTER TABLE system_config_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON system_config_secrets FROM PUBLIC, anon, authenticated;

INSERT INTO system_config_secrets (name, value) VALUES
    ('chat_notify_secret', encode(gen_random_bytes(32), 'hex')),
    ('supabase_url', 'https://inilmwnucqhxdnznlidt.supabase.co')
ON CONFLICT (name) DO NOTHING;

CREATE OR REPLACE FUNCTION get_system_secret(p_name TEXT)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$ SELECT value FROM system_config_secrets WHERE name = p_name $$;
REVOKE EXECUTE ON FUNCTION get_system_secret(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION get_system_secret(TEXT) TO service_role;

CREATE OR REPLACE FUNCTION trigger_notify_goal_chat_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    v_base TEXT := COALESCE(
        (SELECT value FROM system_config_secrets WHERE name = 'supabase_url'),
        current_setting('app.settings.supabase_url', true)
    );
    v_key  TEXT := COALESCE(
        (SELECT value FROM system_config_secrets WHERE name = 'chat_notify_secret'),
        current_setting('app.settings.service_role_key', true)
    );
BEGIN
    IF v_base IS NULL OR v_key IS NULL THEN
        RAISE WARNING 'notify-goal-chat-message: notify secret/url not configured; skipping push fanout for message %', NEW.id;
        RETURN NEW;
    END IF;

    PERFORM net.http_post(
        url := v_base || '/functions/v1/notify-goal-chat-message',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_key
        ),
        body := jsonb_build_object('message_id', NEW.id)
    );

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION chat_notification_trailing_summary()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    r      RECORD;
    v_base TEXT := COALESCE(
        (SELECT value FROM system_config_secrets WHERE name = 'supabase_url'),
        current_setting('app.settings.supabase_url', true)
    );
    v_key  TEXT := COALESCE(
        (SELECT value FROM system_config_secrets WHERE name = 'chat_notify_secret'),
        current_setting('app.settings.service_role_key', true)
    );
BEGIN
    IF v_base IS NULL OR v_key IS NULL THEN
        RAISE WARNING 'chat_notification_trailing_summary: notify secret/url not configured; skipping run';
        RETURN;
    END IF;

    FOR r IN
        SELECT id, message_count, previously_pushed_count
        FROM goal_chat_notification_dedup
        WHERE message_count > previously_pushed_count
          AND last_notified_at IS NOT NULL
          AND NOW() - last_notified_at > INTERVAL '30 seconds'
    LOOP
        UPDATE goal_chat_notification_dedup
        SET previously_pushed_count = message_count,
            last_notified_at        = NOW()
        WHERE id = r.id;

        PERFORM net.http_post(
            url := v_base || '/functions/v1/notify-goal-chat-message',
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
