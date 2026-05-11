-- ============================================================================
-- Migration: Credit Card Payment Notification Cron Schedule
-- ============================================================================
-- Uses pg_cron + pg_net to invoke the notify-card-payments Edge Function with
-- the same shared-secret Authorization header used by the TrueLayer jobs.
--
-- Runtime database settings required:
--   app.supabase_functions_base_url = https://<project>.supabase.co/functions/v1
--   app.truelayer_cron_secret       = same value as TRUELAYER_CRON_SECRET
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
    PERFORM cron.unschedule('notify-card-payments');
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;
$$;

SELECT cron.schedule(
    'notify-card-payments',
    '0 14 * * *',
    $$
    SELECT net.http_post(
        url := current_setting('app.supabase_functions_base_url') || '/notify-card-payments',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body := jsonb_build_object(
            'job', 'notify-card-payments',
            'scheduled_at', NOW()
        )
    ) AS request_id;
    $$
);
