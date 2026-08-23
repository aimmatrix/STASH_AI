-- Verification queries for the "all Pro, free" 2026-08 promo migration.
-- Run READ-ONLY, after applying the promo migrations (latest:
-- supabase/migrations/20260823120000_promo_extend_all_pro_to_sep30.sql).
-- The promo-end constant below tracks the CURRENT window (2026-10-01).
-- Each query lists its expected result; anything else means the grant didn't
-- land the way it was supposed to and needs investigating before relying on it.

-- 1. Every profile should now be Pro.
-- Expected: 0
select count(*) from public.profiles where not is_pro;

-- 2. Every profile's referral_pro_until should reach (or exceed) the promo end —
--    EXCEPT open-ended (comped/lifetime) Pro rows, which are deliberately
--    excluded from the promo (see 20260731101500_promo_fix_open_ended_pros.sql).
-- Expected: 0
select count(*) from public.profiles p
where (p.referral_pro_until is null or p.referral_pro_until < timestamptz '2026-10-01 00:00:00+00')
  and not (p.is_pro and p.subscription_current_period_end is null);

-- 3. Every promo-granted profile's subscription_status should be active-like.
--    The open-ended comped rows keep whatever status they had (observed live:
--    2 rows with 'inactive') — they are excluded here too.
-- Expected: 0
select count(*) from public.profiles p
where coalesce(p.subscription_status,'') not in ('active','trialing','past_due')
  and not (p.is_pro and p.subscription_current_period_end is null);

-- 4. No profile should have a period end that's still in the past relative to the promo end.
-- Expected: 0
select count(*) from public.profiles where subscription_current_period_end is not null and subscription_current_period_end < timestamptz '2026-10-01 00:00:00+00';

-- 5. Every profile should have been snapshotted before the grant.
-- Expected: equal to `select count(*) from public.profiles`
select count(*) from public.promo_aug2026_snapshot;

-- 6. Pre-promo Pro count, for the record (how many were already paying/Pro before the grant ran).
-- Expected: 9
select count(*) from public.promo_aug2026_snapshot where is_pro;

-- 7. The top-up cron should be scheduled to run every 10 minutes.
-- Expected: 1 row, schedule = */10 * * * *
select jobname, schedule from cron.job where jobname = 'promo-all-pro-topup-aug2026';

-- 8. Sanity-check a known pre-promo FREE user through the real entitlement path.
-- Replace '<FREE_USER_ID>' with that user's id.
-- Expected: allowed = true, msg_limit = 2147483647 (the Pro branch)
select allowed, msg_limit from public.consume_atlas_message('<FREE_USER_ID>');

-- 9. Open-ended (lifetime/comped) Pro users must have kept a NULL period end,
--    not gained an expiry the reconcile job would later kill.
--    NOTE: this check FAILED (returned 2) on the first live run — the protect
--    trigger coalesced the NULL period end up to referral_pro_until, defeating
--    the grant's CASE. Fixed by 20260731101500_promo_fix_open_ended_pros.sql,
--    after which this returns 0.
-- Expected: 0
select count(*) from public.profiles p join public.promo_aug2026_snapshot s on s.id = p.id where s.is_pro and s.subscription_current_period_end is null and p.subscription_current_period_end is not null;
