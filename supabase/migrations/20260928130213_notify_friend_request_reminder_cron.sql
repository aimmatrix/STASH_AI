-- 20260928130213_notify_friend_request_reminder_cron.sql
--
-- Daily 10:40 UTC: notify-friend-request-reminder, one push + email reminder
-- for a friend request still pending 48 hours after it was sent (never for
-- requests older than 30 days, never twice: lifecycle_messages claims under
-- friend_request:<id>:reminder).
--
-- Companion to supabase/functions/notify-friend-request-reminder/index.ts.
-- No schema change: the dedupe reuses lifecycle_messages' unique
-- (user_id, touch_key, channel). Auth is the per-function bearer that
-- public.cron_bearer derives from cron_master, like every other cron here.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule('notify-friend-request-reminder')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notify-friend-request-reminder');

SELECT cron.schedule(
    'notify-friend-request-reminder',
    '40 10 * * *',
    $$
    SELECT net.http_post(
        url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/notify-friend-request-reminder',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', public.cron_bearer('notify-friend-request-reminder')
        ),
        body := jsonb_build_object('job', 'notify-friend-request-reminder', 'scheduled_at', now())
    ) AS request_id;
    $$
);
