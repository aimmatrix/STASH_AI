-- STAGED EARLY-KILL for the "all Pro, free" 2026-08 promo.
--
-- DATES: kept in lockstep with the live grant. The promo has been extended
-- twice (Aug 15 -> Sep 1 -> Oct 1); the constants below MUST match the
-- current referral_pro_until value or this restore silently matches nothing.
--
-- This is NOT a migration and is never auto-applied. It is staged here so
-- that, if the promo needs to end before 2026-10-01 00:00 UTC, a human
-- reviews this file and runs it deliberately (e.g. via the Supabase SQL
-- editor or `psql`) as postgres/service role.
--
-- Natural expiry needs NOTHING run: subscription_current_period_end already
-- lapses on its own at the promo end, the client/edge honour that
-- immediately, and the existing reconcile-stale-pro nightly job clears
-- is_pro a couple of days later. This script exists only for the "we need to
-- cut it short" case.

-- 1. Stop the intake paths first so no more profiles get pulled into the
--    promo window while we're unwinding it: the top-up cron AND the
--    signup-instant-grant trigger (20260731120000).
select cron.unschedule('promo-all-pro-topup-aug2026');
drop trigger if exists trg_promo_grant_on_signup on public.profiles;
drop function if exists public.promo_grant_on_signup();
-- End-of-promo automation (schedule + cleanup jobs) — not needed if we're
-- killing early; the restore below does the same work immediately. The
-- promo-end-reconcile edge function itself can stay deployed (harmless).
select cron.unschedule('promo-end-reconcile-aug2026');
select cron.unschedule('promo-cleanup-aug2026');

-- 2. Conservative restore. Only touches rows whose CURRENT state is exactly
--    what the promo grant set (i.e. untouched since the grant): restores
--    each such row to its pre-promo snapshot in the SAME statement that
--    changes referral_pro_until, so trg_protect_referral_pro_window sees the
--    restored (non-promo) NEW.referral_pro_until on this write and does not
--    re-force is_pro back on. Anyone NOT matched by the WHERE below — e.g.
--    someone who genuinely subscribed during the promo, or whose row a
--    billing webhook rewrote in the meantime — is deliberately left alone
--    here; RevenueCat/reconcile-stale-pro settle those on their own schedule
--    rather than this script guessing at their correct state.
update public.profiles p
set is_pro = s.is_pro,
    subscription_status = s.subscription_status,
    subscription_tier = s.subscription_tier,
    subscription_current_period_end = s.subscription_current_period_end,
    referral_pro_until = s.referral_pro_until
from public.promo_aug2026_snapshot s
where s.id = p.id
  and p.referral_pro_until = timestamptz '2026-10-01 00:00:00+00'
  and coalesce(s.referral_pro_until, timestamptz '1970-01-01 00:00:00+00') <> timestamptz '2026-10-01 00:00:00+00'
  -- A billing webhook never writes referral_pro_until, so someone who REALLY
  -- subscribed mid-promo still matches the two conditions above — but their
  -- period end will have moved off the promo constant (or their snapshot was
  -- open-ended NULL). Guard on it so this restore only touches rows whose
  -- period end is still exactly the promo value; anyone a webhook rewrote is
  -- left for RevenueCat/reconcile-stale-pro to settle.
  and p.subscription_current_period_end = timestamptz '2026-10-01 00:00:00+00';

-- 3. Optional cleanup — keep the snapshot table around until after the promo
--    post-mortem (it's the only record of who was on what plan before the
--    promo ran), then drop it manually once it's no longer needed.
-- drop table public.promo_aug2026_snapshot;
