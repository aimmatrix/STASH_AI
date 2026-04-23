-- Dedup existing duplicate (user_id, merchant) rows in subscriptions, keeping only the oldest.
-- Then enforce uniqueness so the race between RevenueCat listener and ensureStashProSync
-- can no longer produce two Stash Pro rows.

-- 1. Remove duplicates, keep the oldest (min id).
DELETE FROM public.subscriptions a
USING public.subscriptions b
WHERE a.user_id = b.user_id
  AND a.merchant = b.merchant
  AND a.id > b.id;

-- 2. Enforce uniqueness going forward.
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_user_merchant_unique
ON public.subscriptions (user_id, merchant);
