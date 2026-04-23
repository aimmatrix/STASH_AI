-- FIX D — BUG-4: Atlas "24h limit reached" shown on brand-new / untouched-free
-- accounts. Some profile rows have `atlas_messages_reset_at` stamped with a
-- future timestamp while `atlas_messages_this_month = 0` — the user has sent
-- zero messages but still sees a countdown. This happens for legacy rows
-- whose schema predates the rolling-window refactor (cerebrum entry
-- 2026-04-20), where incrementAtlasCount stamps reset_at only on the first
-- message of a window. A one-time cleanup is safe because the
-- `atlas_messages_this_month = 0` guard protects legitimate active windows
-- (a user who actually sent >=1 message in the last 24h is left untouched).
--
-- Matching code-side guard lives in lib/subscription.ts::canUseAtlas so users
-- who never get this migration applied still recover gracefully.

UPDATE public.profiles
SET atlas_messages_reset_at = NULL
WHERE atlas_messages_this_month = 0
  AND atlas_messages_reset_at IS NOT NULL;
