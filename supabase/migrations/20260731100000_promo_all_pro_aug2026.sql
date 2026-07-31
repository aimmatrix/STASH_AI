-- "All Pro, free" 2-week promo (2026-07-31).
--
-- What: every user gets full Pro access until 2026-08-15 00:00 UTC (exclusive),
-- no purchase, no code, no opt-in required.
--
-- Mechanism: we grant Pro the same way redeem_referral already does — by
-- setting `referral_pro_until` to the promo end. That column already has a
-- dedicated BEFORE UPDATE trigger, trg_protect_referral_pro_window, which
-- forces is_pro=true, keeps subscription_status in an active-like state, and
-- raises subscription_current_period_end to match, on EVERY future write to
-- the row (webhooks, cron, anything). So the grant is trigger-defended: a
-- stray RevenueCat/Stripe webhook or the nightly reconcile job cannot silently
-- erase it before 2026-08-15. Because the client already reads
-- referral_pro_until additively (it has done so since the referral feature
-- shipped), NO app update is required for users to see Pro unlocked.
--
-- Auto-expiry: the client and edge functions honour subscription_current_period_end
-- immediately, so Pro access lapses on its own the moment the promo window
-- passes — nothing needs to run at 2026-08-15 00:00 UTC. The existing nightly
-- `reconcile-stale-pro` job (03:00) then clears is_pro for anyone whose
-- subscription_current_period_end is more than 2 days stale, which quietly
-- flips is_pro back to false a day or two after the promo ends for anyone who
-- doesn't have a real subscription or another active grant underneath. We do
-- not touch that job here — it is the intended auto-cleanup path.
--
-- Early kill: scripts/promo_aug2026_kill.sql is the staged, human-run script
-- to end the promo before 2026-08-15 if it ever needs to be cut short. It is
-- NOT a migration and is never auto-applied.

-- 1. Snapshot table: records each profile's entitlement state immediately
--    before the promo grant, so the kill script can restore it later. No RLS
--    policies are defined on purpose — this table is service/postgres only.
create table if not exists public.promo_aug2026_snapshot (
    id uuid primary key,
    is_pro boolean,
    subscription_status text,
    subscription_tier text,
    subscription_current_period_end timestamptz,
    referral_pro_until timestamptz,
    captured_at timestamptz not null default now()
);
alter table public.promo_aug2026_snapshot enable row level security;
revoke all on public.promo_aug2026_snapshot from anon, authenticated;

-- 2. Snapshot every profile that doesn't already have one. Safe to re-run:
--    on conflict do nothing means only the FIRST capture of each row sticks,
--    which is what we want (the pre-promo state, not a later mutated one).
insert into public.promo_aug2026_snapshot (id, is_pro, subscription_status, subscription_tier, subscription_current_period_end, referral_pro_until)
select p.id, p.is_pro, p.subscription_status, p.subscription_tier, p.subscription_current_period_end, p.referral_pro_until
from public.profiles p
on conflict (id) do nothing;

-- 3. The grant. Mirrors redeem_referral's column semantics exactly, applied
--    to every profile whose referral_pro_until doesn't already reach the
--    promo end (so real referral rewards or a prior grant that extends
--    further are left untouched by GREATEST below).
update public.profiles p
set
    -- Flip Pro on directly; the protect trigger would force this anyway once
    -- referral_pro_until is set below, but we set it explicitly for clarity
    -- and so this statement is correct even if the trigger is ever removed.
    is_pro = true,

    -- Preserve a real subscriber's own status (active/trialing/past_due) —
    -- we must not clobber e.g. 'past_due' with 'active' and mask a billing
    -- problem. Anyone else (no status, 'canceled', 'expired', etc.) gets
    -- 'active' for the duration of the promo.
    subscription_status = case
        when coalesce(p.subscription_status, '') in ('active','trialing','past_due') then p.subscription_status
        else 'active'
    end,

    -- Only fill in a tier if the profile has none; never overwrite an
    -- existing tier value.
    subscription_tier = coalesce(p.subscription_tier, 'pro'),

    -- The actual grant: extend referral_pro_until to (at least) the promo
    -- end. GREATEST means anyone with a longer-running window (referral
    -- reward, previous promo, etc.) keeps their own later date — this can
    -- only extend access, never shrink it.
    referral_pro_until = greatest(coalesce(p.referral_pro_until, timestamptz '2026-08-15 00:00:00+00'), timestamptz '2026-08-15 00:00:00+00'),

    -- A Pro user who currently has a NULL period end is open-ended/lifetime
    -- Pro (e.g. a comped or manually-granted account) — leave it NULL rather
    -- than giving them an expiry, because reconcile-stale-pro would then
    -- treat that new expiry as stale and turn them off once the promo ends.
    -- Everyone else gets their period end raised to (at least) the promo end,
    -- same GREATEST reasoning as referral_pro_until above.
    subscription_current_period_end = case
        when p.subscription_current_period_end is null and p.is_pro then null
        else greatest(coalesce(p.subscription_current_period_end, timestamptz '2026-08-15 00:00:00+00'), timestamptz '2026-08-15 00:00:00+00')
    end
where (p.referral_pro_until is null or p.referral_pro_until < timestamptz '2026-08-15 00:00:00+00');

-- 4. Top-up cron: catches users who sign up (or whose referral_pro_until
--    otherwise falls behind the promo end) during the promo window, every 10
--    minutes. Snapshot-then-grant, identical logic to steps 2-3 above, each
--    statement additionally gated on `now() < promo end` so that once
--    2026-08-15 00:00 UTC passes both statements become no-ops on their own —
--    no one needs to remember to disable this. The kill script (or any later
--    cleanup) still explicitly unschedules it so it doesn't run forever.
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
      and (p.referral_pro_until is null or p.referral_pro_until < timestamptz '2026-08-15 00:00:00+00');
    $promo$
);
