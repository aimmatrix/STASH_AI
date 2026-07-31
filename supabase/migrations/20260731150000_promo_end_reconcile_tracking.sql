-- Tracking columns for the RC-checked end-of-promo revert (promo-end-reconcile
-- edge function). Each promo-granted profile gets exactly one definitive
-- RevenueCat verdict; transient RC failures leave the row unmarked so the next
-- cron pass retries it.
alter table public.promo_aug2026_snapshot
  add column if not exists rc_checked_at timestamptz,
  add column if not exists rc_active boolean,
  add column if not exists reverted_at timestamptz;
