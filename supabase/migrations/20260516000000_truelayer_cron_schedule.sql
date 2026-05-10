-- ============================================================================
-- Migration: TrueLayer Cron Schedule
-- ============================================================================
-- Uses pg_cron + pg_net to invoke public Edge Functions with a shared-secret
-- Authorization header.
--
-- Runtime database settings required:
--   app.supabase_functions_base_url = https://<project>.supabase.co/functions/v1
--   app.truelayer_cron_secret       = same value as TRUELAYER_CRON_SECRET
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
    PERFORM cron.unschedule('truelayer-sync-all');
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;
$$;

DO $$
BEGIN
    PERFORM cron.unschedule('notify-large-transaction');
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;
$$;

SELECT cron.schedule(
    'truelayer-sync-all',
    '0 */6 * * *',
    $$
    SELECT net.http_post(
        url := current_setting('app.supabase_functions_base_url') || '/truelayer-cron-sync',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body := jsonb_build_object(
            'job', 'truelayer-sync-all',
            'scheduled_at', NOW()
        )
    ) AS request_id;
    $$
);

SELECT cron.schedule(
    'notify-large-transaction',
    '*/5 * * * *',
    $$
    SELECT net.http_post(
        url := current_setting('app.supabase_functions_base_url') || '/notify-large-transaction',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body := jsonb_build_object(
            'job', 'notify-large-transaction',
            'scheduled_at', NOW()
        )
    ) AS request_id;
    $$
);
