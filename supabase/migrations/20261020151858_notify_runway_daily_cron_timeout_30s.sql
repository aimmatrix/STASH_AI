-- notify-runway-daily: give the hourly cron call 30 s instead of pg_net's 5 s.
--
-- APPLIED to production 2026-10-20 (version 20261020151858) by NAME through the
-- Supabase MCP apply_migration (name: notify_runway_daily_cron_timeout_30s),
-- never `supabase db push`.
--
-- Why: the 14:10 UTC run on 2026-10-20 took 6.4 s (normal is 0.6-1.8 s) and
-- finished with a 200, but pg_net gave up at 5 s. pg_net records that as
-- error_msg "Timeout of 5000 ms reached" with timed_out = false, which the
-- collector labels "conn error" and pages the owner ("Stash ops: 1 background
-- job failure"). Same fix notify-merchant-nudge got in 20261018202449.
--
-- Rollback: re-run with 5000 in place of 30000.

select cron.alter_job(
    job_id  := j.jobid,
    command := $cmd$select public.cron_http_post('notify-runway-daily', 'notify-runway-daily', 30000) as request_id;$cmd$
)
from cron.job j
where j.jobname = 'notify-runway-daily';
