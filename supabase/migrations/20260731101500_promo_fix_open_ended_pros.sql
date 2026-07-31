-- Follow-up to promo_all_pro_aug2026: open-ended Pro accounts.
--
-- Caught by scripts/promo_aug2026_verify.sql check 9 immediately after the
-- grant ran live. The grant's CASE preserved a NULL
-- subscription_current_period_end for open-ended (comped/lifetime) Pro rows —
-- but trg_protect_referral_pro_window runs AFTER the SET list is applied and
-- coalesces a NULL period end up to NEW.referral_pro_until, so the two such
-- accounts came out of the grant with a 2026-08-15 expiry they must not have
-- (reconcile-stale-pro would then kill their comped Pro two days after the
-- promo ends).
--
-- Fix: restore those rows exactly from the snapshot (the same statement writes
-- referral_pro_until = NULL, so the trigger is inert on this update), and
-- replace the top-up cron with one that excludes open-ended Pro rows so it
-- can't re-grant them 10 minutes later. They already hold Pro permanently —
-- the promo has nothing to give them.

update public.profiles p
set is_pro = s.is_pro,
    subscription_status = s.subscription_status,
    subscription_tier = s.subscription_tier,
    subscription_current_period_end = s.subscription_current_period_end,
    referral_pro_until = s.referral_pro_until
from public.promo_aug2026_snapshot s
where s.id = p.id
  and s.is_pro
  and s.subscription_current_period_end is null;

-- cron.schedule with an existing jobname replaces the job's command in place.
select cron.schedule(
    'promo-all-pro-topup-aug2026',
    '*/10 * * * *',
    $promo$
    insert into public.promo_aug2026_snapshot (id, is_pro, subscription_status, subscription_tier, subscription_current_period_end, referral_pro_until)
    select p.id, p.is_pro, p.subscription_status, p.subscription_tier, p.subscription_current_period_end, p.referral_pro_until
    from public.profiles p
    where now() < timestamptz '2026-08-15 00:00:00+00'
    on conflict (id) do nothing;

    update public.profiles p
    set is_pro = true,
        subscription_status = case
            when coalesce(p.subscription_status, '') in ('active','trialing','past_due') then p.subscription_status
            else 'active'
        end,
        subscription_tier = coalesce(p.subscription_tier, 'pro'),
        referral_pro_until = greatest(coalesce(p.referral_pro_until, timestamptz '2026-08-15 00:00:00+00'), timestamptz '2026-08-15 00:00:00+00'),
        subscription_current_period_end = case
            when p.subscription_current_period_end is null and p.is_pro then null
            else greatest(coalesce(p.subscription_current_period_end, timestamptz '2026-08-15 00:00:00+00'), timestamptz '2026-08-15 00:00:00+00')
        end
    where now() < timestamptz '2026-08-15 00:00:00+00'
      and (p.referral_pro_until is null or p.referral_pro_until < timestamptz '2026-08-15 00:00:00+00')
      -- open-ended (comped/lifetime) Pro rows: the trigger would stamp an
      -- expiry onto their NULL period end, which reconcile-stale-pro would
      -- later treat as lapsed. They already have Pro; leave them alone.
      and not (p.is_pro and p.subscription_current_period_end is null);
    $promo$
);
