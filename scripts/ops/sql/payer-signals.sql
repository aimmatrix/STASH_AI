-- payer-signals.sql  (READ-ONLY)
--
-- One row per non-anonymous account that carries ANY Pro signal. Same first 17
-- columns, in the same order, as the data pack's profiles-pro-signals.tsv, then
-- explicit columns for the store evidence and the Stash AI Pro mirror row (the
-- pack folded those into free text). Ids are pseudonymous: left(md5(id), 10).
-- No emails, names or raw ids leave the database.
--
-- Run it in the Supabase SQL editor / MCP execute_sql against production, save
-- the result as JSON (an array of row objects; {"rows": [...]} also works), then:
--   node scripts/ops/payer-report.ts payer-signals.json [--events payer-events.json] [--rc rc-export.csv]
--
-- A "Pro signal" is any of: is_pro, a subscription period end, a pro_plan, a
-- non-default subscription status, any free-window column (creator / referral /
-- points / retention / family), a store_subscription_evidence row, or a
-- 'Stash AI Pro' recurring_payments row. Anonymous sessions are excluded
-- (they are not people; see audit section 3.1).
--
-- profiles.is_pro, subscription_status, subscription_tier are NOT payer markers.
-- recurring_payments.source = 'stash_pro' rows are written by the app on ANY
-- RevenueCat entitlement, including promotional ones, so a mirror row is not
-- proof of payment either. RevenueCat is the revenue truth.
select
  left(md5(p.id::text), 10)                         as uid,
  coalesce(u.is_anonymous, false)                   as anon,
  coalesce(p.is_internal, false)                    as internal,
  p.platform                                        as platform,
  p.currency_code                                   as profile_currency,
  coalesce(p.is_pro, false)                         as is_pro,
  p.subscription_status                             as sub_status,
  p.subscription_tier                               as tier,
  p.pro_plan                                        as pro_plan,
  p.subscription_current_period_end                 as sub_expires,
  p.creator_pro_from                                as creator_from,
  p.creator_pro_until                               as creator_until,
  p.referral_pro_until                              as referral_until,
  p.points_pro_until                                as points_until,
  p.retention_pro_until                             as retention_until,
  p.family_pro_until                                as family_until,
  -- store_subscription_evidence, flattened (written by service-role code after a
  -- production-aware RevenueCat lookup; 0 rows in production on 10 Oct 2026)
  e.store                                           as ev_store,
  e.period_type                                     as ev_period_type,
  e.paid                                            as ev_paid,
  e.active_until                                    as ev_active_until,
  -- the 'Stash AI Pro' mirror row
  rp.amount                                         as mirror_amount,
  rp.currency_code                                  as mirror_currency,
  rp.frequency                                      as mirror_frequency,
  rp.next_due_date                                  as mirror_next_due,
  rp.created_at                                     as mirror_created
from public.profiles p
join auth.users u on u.id = p.id
left join public.store_subscription_evidence e on e.user_id = p.id
left join public.recurring_payments rp
       on rp.user_id = p.id and rp.source = 'stash_pro' and rp.name = 'Stash AI Pro'
where coalesce(u.is_anonymous, false) = false
  and (
       coalesce(p.is_pro, false)
    or p.subscription_current_period_end is not null
    or p.pro_plan is not null
    or coalesce(p.subscription_status, 'inactive') <> 'inactive'
    or p.creator_pro_until is not null
    or p.referral_pro_until is not null
    or p.points_pro_until is not null
    or p.retention_pro_until is not null
    or p.family_pro_until is not null
    or e.user_id is not null
    or rp.id is not null
  )
order by coalesce(p.is_pro, false) desc, rp.next_due_date desc nulls last, uid;
