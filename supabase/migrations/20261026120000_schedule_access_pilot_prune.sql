-- Schedule the access-pilot evidence prune (RELEASE-HANDOFF prerequisite R12).
--
-- public.prune_access_pilot_evidence() (defined in 20261023120000_seven_day_access_pilot.sql)
-- clears access_grants.email_hash after the 400-day retention period and deletes
-- spent access_admissions rows. Nothing called it, so the retention period stated
-- in the privacy draft would not actually be met. This runs it once a day at
-- 03:50 UTC (03:40 and 03:45 are already used by other prune jobs).
--
-- DEPENDS ON: 20261023120000_seven_day_access_pilot.sql (the function must exist;
-- apply that first, or this job fails every night until it does).
--
-- Pure SQL, so no HTTP bearer or cron_http_post is needed. The function is
-- security definer and cron runs as the postgres owner, which can execute it.
-- Idempotent: any existing job of the same name is unscheduled first.
--
-- ROLLBACK: select cron.unschedule('prune-access-pilot-evidence');

create extension if not exists pg_cron;

select cron.unschedule('prune-access-pilot-evidence')
where exists (select 1 from cron.job where jobname = 'prune-access-pilot-evidence');

select cron.schedule(
    'prune-access-pilot-evidence',
    '50 3 * * *',
    $$select public.prune_access_pilot_evidence()$$
);
