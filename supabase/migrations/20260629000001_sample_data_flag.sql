-- Flag for clearly-labeled first-run SAMPLE data (PMF activation, 2026-06-29).
-- Sample rows are seeded at onboarding to make the first run feel alive and to
-- give the affordability aha a realistic "committed before payday" picture, then
-- auto-removed once the user has any real activity. Subscriptions are balance-safe
-- (no balance trigger); we deliberately DO NOT seed sample expense transactions
-- because transactions has an INSERT-only balance trigger and deleting them would
-- not reverse the wallet balance. The transactions column is added for future use.
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;
ALTER TABLE public.transactions  ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;
