-- One-off: "your free Pro ends 1 October" to the promo cohort.
--
-- Run from the Supabase SQL editor. Deliberately a manual script rather than a
-- cron job — it sends once, and a scheduled version risks re-sending.
--
-- WHEN: send before 2026-10-01, ideally ~25-28 September. The promo grant is
-- referral_pro_until = 2026-10-01 00:00 UTC (20260823120000_promo_extend...),
-- i.e. access runs through 30 September, which is what "ends on 1 October 2026"
-- in the template means.
--
-- PREREQUISITES (all of them, or the send silently no-ops):
--   * send-account-email deployed with 'promo_ending' in ALLOWED.
--   * ACCOUNT_EMAIL_SECRET set on the function, matching
--     system_config_secrets.account_email_secret.
--   * LIFECYCLE_UNSUB_SECRET (or TRUELAYER_CRON_SECRET) set on the function.
--     promo_ending is classed MARKETING in emailTemplates.ts, so _shared/email.ts
--     REFUSES to send it at all without a signable unsubscribe link — every
--     send would return 'no_unsubscribe' and nothing would leave the building.
--
-- ============================================================================
-- AUDIENCE — read before changing anything here.
-- ============================================================================
--
-- profiles.is_pro is TRUE for all 234 profiles during the promo, and
-- profiles.subscription_status is 'active' for 232 of them because the promo
-- sets it. NEITHER column can tell a promo grant from a paying customer.
-- The only reliable discriminator is promo_aug2026_snapshot, which recorded
-- each user's state BEFORE the promo was applied:
--
--   snapshot.is_pro = false  -> 220 users. Got Pro solely from the promo.
--                               THIS IS THE AUDIENCE.
--   snapshot.is_pro = true,
--     tier 'free'            ->   8 users. Already had non-paying Pro from
--                               another source (referral window / family).
--                               EXCLUDED: their access may outlive the promo,
--                               so "your free Pro ends" would be wrong.
--   subscription_tier 'pro'  ->   6 users. EXCLUDED, belt-and-braces, below.
--
-- Telling a paying customer their subscription is ending is the worst possible
-- error here, so tier <> 'pro' is asserted independently of the snapshot.
--
-- BUT subscription_tier IS NOT A PAYER FLAG. Traced 2026-08-13, and the reason
-- the RevenueCat guard below exists:
--   * profiles.subscription_tier is `text NOT NULL DEFAULT 'free'`
--     (20260331041408). It is never NULL, so the promo's
--     `subscription_tier = coalesce(p.subscription_tier, 'pro')` was a no-op —
--     good, the promo did not mint fake 'pro' tiers.
--   * revenuecat-webhook NEVER WRITES subscription_tier. On INITIAL_PURCHASE it
--     writes is_pro / subscription_status / subscription_current_period_end and
--     nothing else. The client cannot write it either — guard_profile_entitlement_columns
--     (20260610000000) forces NEW.subscription_tier := OLD.subscription_tier.
--   * The only code that sets tier = 'pro' is the REFERRAL reward path
--     (20260614000000_referrals.sql, 20260706120000_referral_lifetime...).
--     So those 6 users are referral grants, not payers.
--   => A real subscriber can sit at tier 'free' indefinitely, and
--      `tier <> 'pro'` does not exclude them.
--
-- The hole that opens: anyone who FIRST PAID on or after 2026-07-31 (the
-- snapshot date) has snapshot.is_pro = false, tier 'free', is_pro = true — they
-- pass all three predicates above and get told their free Pro is ending. Users
-- who were already paying on 31 July are safely excluded, because the snapshot
-- caught them at is_pro = true.
--
-- So the audience additionally excludes anyone RevenueCat says is a live payer,
-- per the house rule that RevenueCat is the only payer truth:
--   recurring_payments (name 'Stash AI Pro', source 'stash_pro') is written
--   ONLY from an active RevenueCat entitlement — by revenuecat-webhook's
--   applyActiveEntitlement, and by lib/subscription.ts syncStashProSubscription,
--   whose isPro is literally `!!customerInfo.entitlements.active[ENTITLEMENT_ID]`,
--   never the additive promo/referral grant. Both sides DELETE the row when the
--   entitlement goes away (EXPIRATION / the else branch of the client sync).
--   A promo-only user therefore never has one.
-- Cost of the guard being wrong in the other direction: a lapsed payer whose
-- EXPIRATION was never processed misses one marketing email. That is the
-- failure we are happy to take.
--
-- Last predicate: lifecycle_messages. sendProductEmail logs 'email:promo_ending'
-- on every successful send, so re-running this whole file cannot double-send —
-- it is a no-op on the first run and self-limiting on any later one. The edge
-- function enforces the same thing server-side via `once`; this copy just stops
-- 218 pointless HTTP calls.


-- ============================================================================
-- STEP 1 — DRY RUN. Run THIS first, on its own, and read the numbers.
-- ============================================================================
--
-- EXPECTED: recipients = 218.
--   220 in the promo-only cohort, 2 of whom have no email address on
--   auth.users. Everything else should be 0.
--
-- IF THE NUMBER COMES BACK MATERIALLY DIFFERENT, STOP AND DO NOT RUN STEP 2.
-- In particular, if `recipients` climbs toward all_profiles (234), the
-- segmentation has broken and the send is reaching people who never had a
-- promo grant — which means PAYING CUSTOMERS are being told their subscription
-- is ending. There is no way to unsend that. A count materially BELOW 218 is
-- not an emergency, but find out why before sending (most likely the promo has
-- already lapsed some users' is_pro, or Step 2 has already been run once).
--
-- `recipients` below uses the byte-identical from/where of the Step 2 loop. If
-- you edit one, edit the other, or this dry run is worthless.

with recipients as (
    select p.id
    from public.profiles p
    join public.promo_aug2026_snapshot s on s.id = p.id
    join auth.users u on u.id = p.id
    where s.is_pro = false                              -- promo-only Pro
      and coalesce(p.subscription_tier, 'free') <> 'pro' -- never a referral/comped 'pro' tier
      and p.is_pro = true                               -- still holds access
      and u.email is not null
      and not exists (
          select 1 from public.email_suppressions es
          where es.email = lower(u.email)
      )
      and not exists (                                  -- RevenueCat says: real payer
          select 1 from public.recurring_payments rp
          where rp.user_id = p.id
            and rp.source = 'stash_pro'
      )
      and coalesce(p.pro_plan, '') <> 'lifetime'          -- paid once, no recurring row
      and not exists (                                  -- already mailed on an earlier run
          select 1 from public.lifecycle_messages lm
          where lm.user_id = p.id
            and lm.touch_key = 'email:promo_ending'
            and lm.channel = 'email'
      )
),
cohort as (
    -- Same population, one predicate only, so each exclusion can be counted.
    select
        p.id,
        u.email is null                                        as no_email,
        coalesce(p.subscription_tier, 'free') = 'pro'          as tier_pro,
        p.is_pro is not true                                   as lost_access,
        exists (select 1 from public.email_suppressions es
                where es.email = lower(u.email))               as suppressed,
        (exists (select 1 from public.recurring_payments rp
                 where rp.user_id = p.id and rp.source = 'stash_pro')
         or coalesce(p.pro_plan, '') = 'lifetime')             as rc_payer,
        exists (select 1 from public.lifecycle_messages lm
                where lm.user_id = p.id
                  and lm.touch_key = 'email:promo_ending'
                  and lm.channel = 'email')                    as already_mailed
    from public.profiles p
    join public.promo_aug2026_snapshot s on s.id = p.id
    join auth.users u on u.id = p.id
    where s.is_pro = false
)
select
    (select count(*) from recipients)                          as recipients,           -- expect 218
    (select count(*) from cohort)                              as promo_only_cohort,    -- expect 220
    (select count(*) from cohort where no_email)               as dropped_no_email,     -- expect 2
    (select count(*) from cohort where tier_pro)               as dropped_tier_pro,     -- expect 0
    (select count(*) from cohort where lost_access)            as dropped_not_pro_now,  -- expect 0
    (select count(*) from cohort where suppressed)             as dropped_suppressed,   -- expect 0
    (select count(*) from cohort where rc_payer)               as dropped_rc_payer,     -- expect 0; >0 = the guard earned its keep
    (select count(*) from cohort where already_mailed)         as dropped_already_sent, -- expect 0 on the first run
    (select count(*) from public.profiles)                     as all_profiles;         -- 234; recipients must NOT approach this


-- ============================================================================
-- STEP 2 — THE SEND. Only after Step 1 reads ~218.
-- ============================================================================

do $$
declare
    r        record;
    v_url    text;
    v_secret text;
    v_count  int := 0;
begin
    select coalesce(
        (select value from system_config_secrets where name = 'account_email_secret'),
        current_setting('app.settings.account_email_secret', true)
    ) into v_secret;

    select coalesce(
        (select value from system_config_secrets where name = 'supabase_url'),
        current_setting('app.settings.supabase_url', true)
    ) into v_url;

    if v_secret is null or v_url is null then
        raise exception 'system_config_secrets missing account_email_secret or supabase_url';
    end if;

    for r in
        select p.id
        from public.profiles p
        join public.promo_aug2026_snapshot s on s.id = p.id
        join auth.users u on u.id = p.id
        where s.is_pro = false                              -- promo-only Pro
          and coalesce(p.subscription_tier, 'free') <> 'pro' -- never a referral/comped 'pro' tier
          and p.is_pro = true                               -- still holds access
          and u.email is not null
          and not exists (
              select 1 from public.email_suppressions es
              where es.email = lower(u.email)
          )
          and not exists (                                  -- RevenueCat says: real payer
              select 1 from public.recurring_payments rp
              where rp.user_id = p.id
                and rp.source = 'stash_pro'
          )
          and coalesce(p.pro_plan, '') <> 'lifetime'      -- paid once, no recurring row
          and not exists (                                  -- already mailed on an earlier run
              select 1 from public.lifecycle_messages lm
              where lm.user_id = p.id
                and lm.touch_key = 'email:promo_ending'
                and lm.channel = 'email'
          )
    loop
        perform net.http_post(
            url     := v_url || '/functions/v1/send-account-email',
            headers := jsonb_build_object(
                'Content-Type',  'application/json',
                'Authorization', 'Bearer ' || v_secret
            ),
            body    := jsonb_build_object('user_id', r.id, 'template', 'promo_ending')
        );
        v_count := v_count + 1;
    end loop;

    raise notice 'promo_ending queued for % users', v_count;
end $$;


-- ============================================================================
-- STEP 3 — VERIFY, ~10 minutes after Step 2.
-- ============================================================================
--
-- QUEUED is not SENT. Step 2 only hands 218 requests to pg_net; each one then
-- has to clear send-account-email, the suppression and consent gates in
-- _shared/email.ts, and Resend itself. Resend rate-limits (2 req/s by default)
-- and pg_net will enqueue far faster than that, so expect some 429s. Nothing
-- retries automatically.
--
-- This counts what actually went out. Re-running Step 2 is safe and will pick
-- up only the misses — both the script and the edge function's `once` flag key
-- off this same table, which is written on SUCCESSFUL sends only.

select count(*) as sent
from public.lifecycle_messages
where touch_key = 'email:promo_ending'
  and channel = 'email';

-- Anything short of the Step 1 recipient count means dropped sends. Check the
-- send-account-email function logs for the per-user result string
-- ('opted_out' = respected an unsubscribe, fine; 'suppressed' = bad address,
-- fine; 'no_unsubscribe' = LIFECYCLE_UNSUB_SECRET is missing, fix and re-run;
-- 'send_failed' = Resend rejected or rate-limited, re-run Step 2).
