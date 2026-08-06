-- STAGED CRON for the Family Chores member-Pro top-up.
--
-- ┌──────────────────────────────────────────────────────────────────────────┐
-- │ WHICH SECRET MUST MATCH — READ BEFORE EDITING EITHER SIDE                │
-- │                                                                          │
-- │ The function calls assertCronAuth(req, 'LIFECYCLE_CRON_SECRET'), which   │
-- │ resolves the expected token as:                                          │
-- │     LIFECYCLE_CRON_SECRET  ??  TRUELAYER_CRON_SECRET                     │
-- │                                                                          │
-- │ TODAY only TRUELAYER_CRON_SECRET is set on this project, so the bearer   │
-- │ below (`app.truelayer_cron_secret`) matches VIA THE FALLBACK — not       │
-- │ because the names line up. That is a working accident, not a design.     │
-- │                                                                          │
-- │ THEREFORE: the moment LIFECYCLE_CRON_SECRET is set as an edge-function   │
-- │ secret, the fallback stops being consulted and THIS JOB STARTS 401ing    │
-- │ silently (pg_cron will still report "succeeded" — see VERIFY below).     │
-- │ Setting that secret and updating the GUC + bearer here MUST happen in    │
-- │ the SAME change:                                                         │
-- │     ALTER DATABASE postgres SET app.lifecycle_cron_secret = '<value>';   │
-- │     -- then swap current_setting('app.truelayer_cron_secret') below for  │
-- │     --      current_setting('app.lifecycle_cron_secret')                 │
-- │ The same applies to every other job in this repo that sends the          │
-- │ truelayer secret to a LIFECYCLE_CRON_SECRET function.                    │
-- └──────────────────────────────────────────────────────────────────────────┘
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
-- assertCronAuth accepts as the fallback for LIFECYCLE_CRON_SECRET. That clone
-- also inherits notify-merchant-nudge's pg_net default timeout — add
-- timeout_milliseconds by hand if you take this route.)
--
-- VERIFY after scheduling — pg_cron reporting "succeeded" only proves the HTTP
-- request was QUEUED, not that it returned 2xx:
--   SELECT status, content FROM net._http_response ORDER BY created DESC LIMIT 5;
--
-- Statuses to expect:
--   200 → full pass, every family parent covered ("complete": true).
--   207 → PARTIAL: hit the per-run batch cap with parents still unprocessed.
--         The body carries next_offset. Not an outage, but members beyond that
--         cursor got no top-up this run — raise MAX_BATCHES_PER_RUN in the
--         function, or shorten the cron interval.
--   500 → misconfiguration (missing REVENUECAT_SECRET_API_KEY) or a DB read
--         failure. Nothing was verified; fix it, members lapse within 72h.
--   401 → the bearer above does not match the function's expected secret. See
--         the WHICH SECRET MUST MATCH box at the top of this file.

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
        ),
        -- The function self-chains through up to 10 batches (2000 parents) with
        -- one serial RevenueCat call per parent, so it can legitimately run for
        -- minutes. pg_net's default timeout is 5s — far too short. Note this
        -- timeout only governs how long pg_net WAITS for the response: the POST
        -- is fire-and-forget from cron's point of view, and the function keeps
        -- running (and keeps topping members up) even if pg_net stops listening.
        -- The only cost of a timeout is that net._http_response records a
        -- timeout instead of the run's real status, so raise it, don't rely on it.
        timeout_milliseconds := 30000
    ) AS request_id;
    $$
);

-- ROLLBACK (uncomment and run to stop the job; member grants then lapse
-- naturally within 72h, no other cleanup needed):
-- SELECT cron.unschedule('family-pro-reconcile');
