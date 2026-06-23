-- ============================================================================
-- Migration: Personality Engine — nightly cron refresh for active Pro users
-- ============================================================================
-- Companion to supabase/functions/personality-engine/index.ts.
-- Runs daily at 03:15 UTC to recompute each active Pro user's spending
-- baselines + personality so the app keeps "watching" without the client
-- having to ask. On-demand refresh (when a user opens the card) is handled by
-- the same edge function via the authenticated client path.
--
-- GOTCHA (matches every other cron migration here): the current_setting('app.*')
-- GUCs are NOT auto-configured by `supabase db push`. After applying, point the
-- live cron at the real Functions base URL + the cron secret. The simplest is to
-- clone an existing working job's command:
--   SELECT cron.schedule('personality-engine','15 3 * * *',
--     replace(command,'notify-merchant-nudge','personality-engine'))
--   FROM cron.job WHERE jobname = 'notify-merchant-nudge';
-- (notify-merchant-nudge already uses TRUELAYER_CRON_SECRET, which the edge
-- function below verifies via assertCronAuthorization.)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
    PERFORM cron.unschedule('personality-engine');
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;
$$;

SELECT cron.schedule(
    'personality-engine',
    '15 3 * * *',  -- daily at 03:15 UTC
    $$
    SELECT net.http_post(
        url := current_setting('app.supabase_functions_base_url') || '/personality-engine',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body := jsonb_build_object(
            'job', 'personality-engine',
            'scheduled_at', NOW()
        )
    ) AS request_id;
    $$
);
