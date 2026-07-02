-- Relax over-eager cron schedules (cost audit 2026-07-02, finding C6).
-- TrueLayer-connected population is ~0 (TrueLayer ghosted), yet its jobs ran
-- 288+312 invocations/day. Uses cron.alter_job looked up by jobname so it is
-- idempotent and safe if a job is absent in an environment.

DO $$
DECLARE
    j RECORD;
BEGIN
    -- TrueLayer full re-sync: hourly -> daily 05:00 UTC. On-app-open sync covers
    -- active users; connected-account count is ~0 today.
    FOR j IN SELECT jobid FROM cron.job WHERE jobname = 'truelayer-sync-all' LOOP
        PERFORM cron.alter_job(j.jobid, schedule => '0 5 * * *');
    END LOOP;

    -- Large-transaction push scan (TrueLayer-sourced): every 5 min -> every 30 min.
    FOR j IN SELECT jobid FROM cron.job WHERE jobname = 'notify-large-transaction' LOOP
        PERFORM cron.alter_job(j.jobid, schedule => '*/30 * * * *');
    END LOOP;

    -- Card alerts: every 30 min -> hourly (alerts are day-granularity signals).
    FOR j IN SELECT jobid FROM cron.job WHERE jobname = 'notify-card-alerts' LOOP
        PERFORM cron.alter_job(j.jobid, schedule => '0 * * * *');
    END LOOP;

    -- Group-chat trailing push summary: every minute -> every 2 min. Pure-SQL
    -- job (edge/push only fires when pending rows exist); 2 min keeps chat
    -- pushes snappy while halving the tick noise.
    FOR j IN SELECT jobid FROM cron.job WHERE jobname = 'chat_notification_trailing_summary' LOOP
        PERFORM cron.alter_job(j.jobid, schedule => '*/2 * * * *');
    END LOOP;
END $$;
