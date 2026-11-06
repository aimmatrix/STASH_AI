-- ═══════════════════════════════════════════════════════════════════════════
-- Goal saving reminders: the hourly sender job
-- 2026-11-05
--
-- Apply BY NAME (goal_saving_reminders_cron) AFTER supabase/functions/goal-saving-reminders
-- is deployed, never before: a job calling a missing function records a failed
-- cron_http_calls row every hour, and each one becomes an ops alert. The function is
-- dormant until GOAL_SAVING_REMINDERS_ENABLED='true', so this job sends nothing by itself.
--
-- HOURLY at :05 on purpose. The function only sends in each user's local 09:00-09:59 and
-- claims (user, local date) first, so the other 23 runs a day do nothing for that user. :05
-- sits inside every local hour in every zone, including the :30 and :45 offsets, so each
-- user gets exactly one in-window run a day. 30 s pg_net timeout (the 5 s default records
-- spurious "conn error" outages for a function that does several queries).
--
-- Rollback: select cron.unschedule('goal-saving-reminders');
-- ═══════════════════════════════════════════════════════════════════════════

SELECT cron.unschedule('goal-saving-reminders')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'goal-saving-reminders');

SELECT cron.schedule(
    'goal-saving-reminders',
    '5 * * * *',
    $cron$select public.cron_http_post('goal-saving-reminders', 'goal-saving-reminders', 30000) as request_id;$cron$
);
