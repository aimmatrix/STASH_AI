-- BUG-26-5: reset any Atlas quota window whose reset_at is in the past.
-- Previous migration (20260423000002) only touched rows with count = 0.
-- On first launch after an app update, users whose previous 24h window has
-- elapsed but whose count = 5 from an earlier test session were still being
-- blocked because the reset_at timestamp predated the app's clock.
--
-- This is a one-shot cleanup. Runtime logic in lib/subscription.ts::canUseAtlas
-- now self-heals on every read, so this migration is a belt-and-braces reset
-- for users whose first read happens offline (no RPC available).
UPDATE profiles
SET
    atlas_messages_this_month = 0,
    atlas_messages_reset_at = NULL
WHERE atlas_messages_reset_at IS NOT NULL
  AND atlas_messages_reset_at < now();
