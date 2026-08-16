-- ═══════════════════════════════════════════════════════════════════════════
-- Family Monitoring — hourly limit sweep cron
-- 2026-08-16
--
-- Invokes supabase/functions/notify-family-limits every hour at :20.
-- Auth: sends the shared cron bearer (app.truelayer_cron_secret); the
-- function checks FAMILY_LIMITS_CRON_SECRET first and falls back to
-- TRUELAYER_CRON_SECRET via _shared/cronAuth.ts, so no new secret is
-- required for this to work. Set FAMILY_LIMITS_CRON_SECRET only if you
-- later want to rotate this job independently (then update this schedule
-- to match).
-- Same pattern as 20260514000001_notify_card_alerts_cron.sql.
--
-- APPLIED 2026-08-17 — with drift: the app.* settings this file (and its
-- sibling cron migrations) reference do NOT exist on live. The live job was
-- re-created directly (cron job 26) with the literal function URL and the
-- shared cron bearer, matching how every other live notify-* job is wired.
-- If you ever re-run this file against prod, re-point the job the same way
-- afterwards or it fails with "unrecognized configuration parameter".
-- ═══════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
BEGIN
    PERFORM cron.unschedule('notify-family-limits');
EXCEPTION WHEN OTHERS THEN
    NULL; -- not scheduled yet
END;
$$;

SELECT cron.schedule(
    'notify-family-limits',
    '20 * * * *',
    $cron$
    SELECT net.http_post(
        url := current_setting('app.supabase_functions_base_url') || '/notify-family-limits',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body := jsonb_build_object('job', 'notify-family-limits', 'scheduled_at', NOW())
    ) AS request_id;
    $cron$
);
