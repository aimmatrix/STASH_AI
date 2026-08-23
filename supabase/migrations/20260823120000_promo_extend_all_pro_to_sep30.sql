-- Extend the "all Pro features free" promo from 2026-09-01 00:00 UTC to
-- 2026-10-01 00:00 UTC (i.e. free through the end of September).
--
-- Second extension; identical in shape to
-- 20260807120000_promo_extend_all_pro_to_aug31, which took it from Aug 15 to
-- Sep 1. The grant lives in profiles.referral_pro_until, defended by
-- trg_protect_referral_pro_window, read additively by the client
-- (lib/serverGrant.ts) and by the edge entitlement helper. Nothing here needs
-- a client build — every installed version picks the longer window up on its
-- next profile read; only the banner/deck COPY needs a build to say
-- "30 September" instead of "31 August".
--
-- Four moving parts have to move together or the promo half-ends on Sep 1:
--   1. the granted rows themselves (234 at time of writing),
--   2. promo_grant_on_signup()'s date guard (new users after Sep 1),
--   3. the */10 top-up cron's date guard and grant values,
--   4. the promo-end-reconcile / promo-cleanup cron schedules, currently
--      armed for Sep 1 / Sep 2, which would otherwise revert every promo user
--      a month early.
--
-- The open-ended comped/lifetime Pro rows (is_pro with a NULL period end) stay
-- excluded, exactly as in the original grant: trg_protect_referral_pro_window
-- coalesces a NULL period end UP to referral_pro_until, which would stamp them
-- with a promo expiry that reconcile-stale-pro later reads as lapsed.

-- ── 1. Extend the live grant ────────────────────────────────────────────────
update public.profiles p
set referral_pro_until = timestamptz '2026-10-01 00:00:00+00',
    subscription_current_period_end = case
        when p.subscription_current_period_end is null then null
        -- Real subscribers whose own period already runs past the new promo
        -- end keep their own date; anyone shorter is carried to the promo end
        -- (this is what the protect trigger would do anyway).
        else greatest(p.subscription_current_period_end, timestamptz '2026-10-01 00:00:00+00')
    end
where p.referral_pro_until = timestamptz '2026-09-01 00:00:00+00'
  and not (p.is_pro and p.subscription_current_period_end is null);

-- ── 2. Signup instant-grant trigger function ────────────────────────────────
create or replace function public.promo_grant_on_signup()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if now() < timestamptz '2026-10-01 00:00:00+00' then
    new.is_pro := true;
    if coalesce(new.subscription_status, '') not in ('active', 'trialing', 'past_due') then
      new.subscription_status := 'active';
    end if;
    -- NB: the column DEFAULT ('free') is already applied to NEW before this
    -- BEFORE INSERT trigger runs, so a coalesce(new.col, ...) never fires —
    -- the default value has to be named explicitly.
    if new.subscription_tier is null or new.subscription_tier = 'free' then
      new.subscription_tier := 'pro';
    end if;
    new.referral_pro_until := greatest(
      coalesce(new.referral_pro_until, timestamptz '2026-10-01 00:00:00+00'),
      timestamptz '2026-10-01 00:00:00+00'
    );
    new.subscription_current_period_end := greatest(
      coalesce(new.subscription_current_period_end, timestamptz '2026-10-01 00:00:00+00'),
      timestamptz '2026-10-01 00:00:00+00'
    );
  end if;
  return new;
end;
$function$;

-- ── 3. Top-up cron: same body, new end instant ──────────────────────────────
select cron.alter_job(
  (select jobid from cron.job where jobname = 'promo-all-pro-topup-aug2026'),
  command := $cron$
    insert into public.promo_aug2026_snapshot (id, is_pro, subscription_status, subscription_tier, subscription_current_period_end, referral_pro_until)
    select p.id, p.is_pro, p.subscription_status, p.subscription_tier, p.subscription_current_period_end, p.referral_pro_until
    from public.profiles p
    where now() < timestamptz '2026-10-01 00:00:00+00'
    on conflict (id) do nothing;

    update public.profiles p
    set is_pro = true,
        subscription_status = case
            when coalesce(p.subscription_status, '') in ('active','trialing','past_due') then p.subscription_status
            else 'active'
        end,
        subscription_tier = coalesce(p.subscription_tier, 'pro'),
        referral_pro_until = greatest(coalesce(p.referral_pro_until, timestamptz '2026-10-01 00:00:00+00'), timestamptz '2026-10-01 00:00:00+00'),
        subscription_current_period_end = case
            when p.subscription_current_period_end is null and p.is_pro then null
            else greatest(coalesce(p.subscription_current_period_end, timestamptz '2026-10-01 00:00:00+00'), timestamptz '2026-10-01 00:00:00+00')
        end
    where now() < timestamptz '2026-10-01 00:00:00+00'
      and (p.referral_pro_until is null or p.referral_pro_until < timestamptz '2026-10-01 00:00:00+00')
      -- open-ended (comped/lifetime) Pro rows: see header.
      and not (p.is_pro and p.subscription_current_period_end is null);
  $cron$
);

-- ── 4. Move the end-of-promo automation to the new dates ────────────────────
-- Reconcile against RevenueCat in batches over Oct 1 00:05–03:55 UTC…
select cron.alter_job(
  (select jobid from cron.job where jobname = 'promo-end-reconcile-aug2026'),
  schedule := '5-55/10 0-3 1 10 *'
);

-- …then drop the signup trigger and unschedule everything on Oct 2.
select cron.alter_job(
  (select jobid from cron.job where jobname = 'promo-cleanup-aug2026'),
  schedule := '0 4 2 10 *'
);
