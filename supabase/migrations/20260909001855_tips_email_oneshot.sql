-- One-shot schedule for tips-announce-email: the "three things to try"
-- broadcast, 2026-09-10 12:00Z (13:00 BST).
--
-- Deliberately a dated cron entry rather than a hand-fired curl: the send has a
-- time it must happen at, and a job row is the only version of that which does
-- not depend on someone being at a keyboard. Same shape as the existing dated
-- one-offs in the fleet (promo-cleanup-aug2026 runs '0 4 2 10 *').
--
-- pg_cron runs in UTC on Supabase. 12:00Z = 13:00 British Summer Time.
--
-- Why it is safe to leave behind: '0 12 10 9 *' comes round again on
-- 2026-09-10... and 2027-09-10. The second firing is a no-op — the function's
-- broadcast guard (promo_announce_log row 'email_tips_sep2026_three_things')
-- answers 409 already_sent, and per-user dedupe in lifecycle_messages backs it
-- up. Unschedule it after the send anyway:
--   select cron.unschedule('tips-announce-email-oneshot');
--
-- timeout_milliseconds is NOT default here on purpose. pg_net's 5s default
-- would drop the connection while the function is still working through 28
-- batches of 10 recipients, and an aborted request is exactly how you get a
-- half-sent broadcast with no record of where it stopped.

select cron.schedule(
    'tips-announce-email-oneshot',
    '0 12 10 9 *',
    $cron$
    select net.http_post(
        url := 'https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/tips-announce-email',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            -- cron_bearer() already returns the 'Bearer ' prefix; adding another
            -- sends `Bearer Bearer <hex>` and the run 401s silently, because
            -- net.http_post only queues and cron still reports 'succeeded'.
            'Authorization', public.cron_bearer('tips-announce-email')
        ),
        body := jsonb_build_object('job','tips-announce-email','scheduled_at', now()),
        timeout_milliseconds := 300000
    ) as request_id;
    $cron$
);
