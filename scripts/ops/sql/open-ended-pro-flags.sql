-- open-ended-pro-flags.sql  (READ-ONLY)
--
-- Accounts whose Pro flag nothing will ever expire or verify: is_pro = true with NO
-- period end and NO plan marker (so not lifetime), no running free window, no
-- 'Stash AI Pro' bill row. The nightly stale-Pro job keys on the period end, the
-- webhook only fires on store events, and RevenueCat has nothing for these accounts.
-- 948d4f83c5 and 0a96f2e9b8 (internal) are this shape on 10 Oct 2026.
--
-- Read the "snapshot" columns: the August all-Pro promo deliberately PRESERVED open-ended
-- comped Pro rows (migration 20260731101500_promo_fix_open_ended_pros), so a row that was
-- already Pro before the promo with no end is a comp someone granted by hand.
select
  left(md5(p.id::text), 10)                         as uid,
  coalesce(p.is_internal, false)                    as internal,
  p.subscription_status                             as sub_status,
  p.subscription_tier                               as tier,
  p.created_at::date                                as created,
  p.last_active_at::date                            as last_active,
  s.is_pro                                          as snapshot_is_pro,
  s.subscription_status                             as snapshot_status,
  s.subscription_current_period_end                 as snapshot_period_end,
  (s.id is not null)                                as in_august_promo_snapshot
from public.profiles p
left join public.promo_aug2026_snapshot s on s.id = p.id
where p.is_pro
  and p.subscription_current_period_end is null
  and coalesce(p.pro_plan, '') <> 'lifetime'
  and not exists (select 1 from public.recurring_payments rp where rp.user_id = p.id and rp.source = 'stash_pro')
  and coalesce(p.referral_pro_until, p.points_pro_until, p.retention_pro_until, p.family_pro_until, p.creator_pro_until, '-infinity') <= now()
order by internal, uid;

-- DECISIONS, per account, after reading the row above (do NOT run blindly):
--   Intended comp (a person you gave Pro by hand): make the three Pro readers agree
--     update public.profiles set subscription_status = 'active' where id = (select id from public.profiles where left(md5(id::text), 10) = '<uid>');
--   Not intended (a leftover flag): clear it
--     update public.profiles set is_pro = false, subscription_status = 'inactive', subscription_tier = 'free' where left(md5(id::text), 10) = '<uid>';
