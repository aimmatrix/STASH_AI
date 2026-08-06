-- STAGED CRON for the Family Chores member-Pro top-up.
--
-- This is NOT a migration and is never auto-applied. Run it deliberately
-- (Supabase SQL editor or psql, as postgres/service role) AFTER the
-- `family-pro-reconcile` edge function has been deployed. It carries no
-- secret in git: the bearer token is read from the `app.truelayer_cron_secret`
-- GUC that the existing cron jobs already use.
--
-- What it schedules: every 6 hours, POST /family-pro-reconcile. The function
-- probes RevenueCat per family parent and, only when the parent genuinely
-- holds a FAMILY plan, pushes each covered member's profiles.family_pro_until
-- forward to now+72h. It never revokes: if this job stops running, member
-- grants lapse on their own within 72h. Losing a run is therefore safe; every
-- run is idempotent.
--
-- GOTCHA (same as every other cron migration in this repo): the
-- current_setting('app.*') GUCs are NOT auto-configured by `supabase db push`.
-- If `app.supabase_functions_base_url` / `app.truelayer_cron_secret` are not
-- set on this database, the SELECT below will schedule a job that fails at
-- run time. The reliable alternative is to clone a known-good job's command:
--
--   SELECT cron.schedule('family-pro-reconcile', '0 */6 * * *',
--     replace(command, 'notify-merchant-nudge', 'family-pro-reconcile'))
--   FROM cron.job WHERE jobname = 'notify-merchant-nudge';
--
-- (notify-merchant-nudge already sends TRUELAYER_CRON_SECRET, which
-- assertCronAuth accepts as the fallback for LIFECYCLE_CRON_SECRET.)
--
-- VERIFY after scheduling — pg_cron reporting "succeeded" only proves the HTTP
-- request was QUEUED, not that it returned 2xx:
--   SELECT status, content FROM net._http_response ORDER BY created DESC LIMIT 5;

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Idempotent re-run: drop any previous incarnation first.
DO $$
BEGIN
    PERFORM cron.unschedule('family-pro-reconcile');
EXCEPTION
    WHEN OTHERS THEN
        NULL;
END;
$$;

SELECT cron.schedule(
    'family-pro-reconcile',
    '0 */6 * * *',  -- every 6 hours, on the hour (UTC)
    $$
    SELECT net.http_post(
        url := current_setting('app.supabase_functions_base_url') || '/family-pro-reconcile',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || current_setting('app.truelayer_cron_secret')
        ),
        body := jsonb_build_object(
            'job', 'family-pro-reconcile',
            'offset', 0,
            'scheduled_at', NOW()
        )
    ) AS request_id;
    $$
);

-- ROLLBACK (uncomment and run to stop the job; member grants then lapse
-- naturally within 72h, no other cleanup needed):
-- SELECT cron.unschedule('family-pro-reconcile');
