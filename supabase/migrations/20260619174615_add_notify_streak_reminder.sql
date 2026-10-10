-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260619174615; name add_notify_streak_reminder; statements array length 1, joined with newlines

ALTER TABLE public.user_notification_prefs
  ADD COLUMN IF NOT EXISTS notify_streak_reminder boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.user_notification_prefs.notify_streak_reminder IS
  'When false, suppress the local "protect your logging streak" reminder push (lib/notificationService.scheduleStreakReminder). Default true (preserves prior behavior). Table-level grants to authenticated already cover this column — no column-level GRANT needed, unlike public.profiles.';
