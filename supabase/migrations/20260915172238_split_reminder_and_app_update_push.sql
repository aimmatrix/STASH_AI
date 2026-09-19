-- Push infra for split-bill settlement reminders and "update the app" nudges.
--
-- Companion to:
--   supabase/functions/notify-split-reminder/index.ts
--   supabase/functions/notify-app-update/index.ts
-- and the client columns in 20260915172139_app_version_and_split_reminders.sql.
--
-- Do NOT apply without an explicit go. The client share-sheet + in-app banner
-- already work against 20260915172139 alone; this migration only turns on the
-- server-side pushes.

-- ── 1. Prefs (table-level grants already cover new columns) ─────────────────
ALTER TABLE public.user_notification_prefs
    ADD COLUMN IF NOT EXISTS notify_split_reminder boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_app_update     boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.user_notification_prefs.notify_split_reminder IS
    'When false, suppress the daily split-bill settle-up push (notify-split-reminder). Default true.';
COMMENT ON COLUMN public.user_notification_prefs.notify_app_update IS
    'When false, suppress the once-per-store-version app-update push (notify-app-update). Default true.';

-- ── 2. Dedupe logs (service-role only — RLS deny-all) ───────────────────────
CREATE TABLE IF NOT EXISTS public.split_reminder_log (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    participant_id     uuid NOT NULL REFERENCES public.split_bill_participants(id) ON DELETE CASCADE,
    recipient_user_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind               text NOT NULL CHECK (kind IN ('debtor', 'creator')),
    wave               integer NOT NULL CHECK (wave >= 1 AND wave <= 3),
    sent_at            timestamptz NOT NULL DEFAULT now(),
    UNIQUE (participant_id, recipient_user_id, kind, wave)
);

CREATE INDEX IF NOT EXISTS idx_split_reminder_log_recipient
    ON public.split_reminder_log (recipient_user_id, sent_at DESC);

ALTER TABLE public.split_reminder_log ENABLE ROW LEVEL SECURITY;
-- No client policies: only the service role (which bypasses RLS) reads/writes.

CREATE TABLE IF NOT EXISTS public.app_update_nudge_log (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    store_version  text NOT NULL,
    sent_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, store_version)
);

CREATE INDEX IF NOT EXISTS idx_app_update_nudge_log_version
    ON public.app_update_nudge_log (store_version);

ALTER TABLE public.app_update_nudge_log ENABLE ROW LEVEL SECURITY;

-- ── 3. Cron — 10:20 and 10:30 UTC, inside the 08:00–20:59 quiet-hours window.
-- Hardcoded functions URL (current_setting('app.*') GUCs are not configured;
-- see 20260621000001_merchant_nudge_push.sql). Bearer is the per-function
-- derived value from cron_bearer(), which already includes 'Bearer '.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule('notify-split-reminder')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notify-split-reminder');

SELECT cron.unschedule('notify-app-update')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notify-app-update');

SELECT cron.schedule(
    'notify-split-reminder',
    '20 10 * * *',
    $cron$
    SELECT net.http_post(
        url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/notify-split-reminder',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', public.cron_bearer('notify-split-reminder')
        ),
        body := jsonb_build_object('job', 'notify-split-reminder', 'scheduled_at', now())
    ) AS request_id;
    $cron$
);

SELECT cron.schedule(
    'notify-app-update',
    '30 10 * * *',
    $cron$
    SELECT net.http_post(
        url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/notify-app-update',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', public.cron_bearer('notify-app-update')
        ),
        body := jsonb_build_object('job', 'notify-app-update', 'scheduled_at', now())
    ) AS request_id;
    $cron$
);

notify pgrst, 'reload schema';
