-- billing-truth-preview.sql  (READ-ONLY)
--
-- Shows exactly what migration 20261010152555_billing_truth.sql section 2 would
-- change, BEFORE you apply it. Ids are pseudonymous: left(md5(id), 10).
-- Expected on 10 Oct 2026 data: 4 tier/plan rows (the four live payers) and
-- 4 stale bill rows (eeb78ec4a3, 9763a5c60f, 41f25fd723, 92f5d882af).

-- 2a. tier -> 'pro' for paying accounts
select 'tier' as change, left(md5(p.id::text), 10) as uid, p.subscription_tier as was, 'pro' as becomes
  from public.profiles p
 where p.is_pro and p.subscription_status = 'active' and p.subscription_current_period_end > now()
   and coalesce(p.subscription_tier, 'free') = 'free'
   and exists (select 1 from public.recurring_payments rp
                where rp.user_id = p.id and rp.source = 'stash_pro' and rp.name = 'Stash AI Pro'
                  and rp.next_due_date >= current_date - 1)
union all
-- 2a. pro_plan from the bill row's frequency, only where it is null
select 'pro_plan', left(md5(p.id::text), 10), p.pro_plan, case when rp.frequency = 'yearly' then 'yearly' else 'monthly' end
  from public.profiles p
  join public.recurring_payments rp
    on rp.user_id = p.id and rp.source = 'stash_pro' and rp.name = 'Stash AI Pro' and rp.next_due_date >= current_date - 1
 where p.is_pro and p.subscription_status = 'active' and p.subscription_current_period_end > now() and p.pro_plan is null
union all
-- 2b. stale bill rows to delete
select 'delete bill row', left(md5(rp.user_id::text), 10), rp.next_due_date::text, null
  from public.recurring_payments rp
 where rp.source = 'stash_pro' and rp.name = 'Stash AI Pro' and rp.next_due_date < current_date - 3
   and not exists (select 1 from public.profiles p
                    where p.id = rp.user_id and p.is_pro
                      and (p.subscription_current_period_end is null or p.subscription_current_period_end > now()))
union all
-- 2b. subscriptions rows to deactivate
select 'deactivate subscriptions row', left(md5(s.user_id::text), 10), s.next_billing_date::text, null
  from public.subscriptions s
 where s.merchant = 'Stash AI Pro' and s.is_active and s.next_billing_date < current_date - 3
   and not exists (select 1 from public.profiles p
                    where p.id = s.user_id and p.is_pro
                      and (p.subscription_current_period_end is null or p.subscription_current_period_end > now()))
order by 1, 2;
