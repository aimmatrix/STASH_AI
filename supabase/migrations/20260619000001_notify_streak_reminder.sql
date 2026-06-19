-- Add a user toggle for the local "protect your logging streak" reminder push.
-- Lives alongside the other notify_* flags in user_notification_prefs.
--
-- NOTE: user_notification_prefs grants SELECT/INSERT/UPDATE at the TABLE level to
-- `authenticated`, so a new column is automatically client-writable — NO
-- column-level GRANT is required here (this is unlike public.profiles, which uses
-- column-level UPDATE grants and would need an explicit GRANT UPDATE per column).
--
-- DEFAULT true preserves prior behavior (the reminder was unconditionally on).
-- Applied to prod 2026-06-19 via apply_migration `add_notify_streak_reminder`.

ALTER TABLE public.user_notification_prefs
  ADD COLUMN IF NOT EXISTS notify_streak_reminder boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.user_notification_prefs.notify_streak_reminder IS
  'When false, suppress the local "protect your logging streak" reminder push (lib/notificationService.scheduleStreakReminder). Default true (preserves prior behavior). Table-level grants to authenticated already cover this column — no column-level GRANT needed, unlike public.profiles.';
