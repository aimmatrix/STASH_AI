-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260909002209; name tips_email_oneshot_reschedule_today; statements array length 1, joined with newlines

-- Reschedule the one-shot tips broadcast from 10 Sept to 9 Sept, 12:00Z
-- (13:00 BST) — the ask was "1pm tomorrow" written at 01:19 London time, and
-- the intended day was the same calendar day, not the next one.
--
-- Unschedule + reschedule rather than an UPDATE on cron.job: cron.schedule is
-- the supported entry point and re-registers the job cleanly under the same
-- name.
select cron.unschedule('tips-announce-email-oneshot')
where exists (select 1 from cron.job where jobname = 'tips-announce-email-oneshot');

select cron.schedule(
    'tips-announce-email-oneshot',
    '0 12 9 9 *',
    $cron$
    select net.http_post(
        url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/tips-announce-email',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', public.cron_bearer('tips-announce-email')
        ),
        body := jsonb_build_object('job','tips-announce-email','scheduled_at', now()),
        timeout_milliseconds := 300000
    ) as request_id;
    $cron$
);
