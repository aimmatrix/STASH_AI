-- Billing truth (S1, 11 Oct 2026).
--
-- 1. revenuecat_webhook_events: one row per RevenueCat event id. Two jobs:
--      a. EXACTLY-ONCE side effects. The webhook claims an event id before it
--         sends analytics / emails / creator-ledger writes, so RevenueCat's
--         retries and manual replays ("Resend") cannot double-count or
--         double-email. (The entitlement write itself is re-read from
--         RevenueCat and idempotent; only the side effects needed a guard.)
--      b. A ledger the owner can reconcile against RevenueCat: every delivery
--         that reached us, with its type, environment, store, product, price and
--         whether it was a Supabase user. Until now nothing recorded RENEWAL
--         events at all (creator_subscription_events only holds creator trials).
--    Service role only. Written by supabase/functions/revenuecat-webhook.
--
-- 2. One-off data repair for two bugs found in the 10 Oct reconciliation
--    (docs/ops/billing-entitlement-writers-2026-10.md):
--      a. profiles.subscription_tier / pro_plan: no writer ever set tier='pro' or
--         pro_plan for a monthly/yearly payer reached by sync-entitlement or the
--         pre-8-Sep webhook, so every real payer read tier='free', plan=null.
--         Writers are fixed in code; this backfills the paying accounts that
--         exist now (never overwrites a plan that is already set).
--      b. Stale "Stash AI Pro" bill rows. Before 7 Sep the webhook removed the
--         bill row on EXPIRATION but never on CANCELLATION, so a subscription
--         that ended by refund or an immediate cancel switched Pro off and left
--         the row behind; lapsed June-July users still reserve about GBP 6.99 a
--         month each in safe-to-spend. The handler is state-based now; this
--         removes the rows left behind. Strictly: a row whose due date passed
--         more than 3 days ago AND whose owner is not Pro today. A still-paying
--         user's row is rewritten by the app/webhook on the next sync anyway.
--
-- ORDER: apply this migration, THEN deploy revenuecat-webhook. If the webhook
-- is deployed first it logs "event ledger unavailable" and processes events exactly
-- as before (no exactly-once guard) - nothing breaks.
-- Rollback: drop the two functions and the table; the data repair is not
-- reversible (and does not need to be: the rows it removes were wrong).
begin;

create table if not exists public.revenuecat_webhook_events (
  event_id text primary key check (length(event_id) between 1 and 200),
  event_type text not null check (length(event_type) between 1 and 64),
  -- Null when the event named an anonymous RevenueCat id, a deleted account or
  -- a non-user id; app_user_id_kind says which.
  user_id uuid references auth.users(id) on delete set null,
  app_user_id_kind text not null check (app_user_id_kind in ('uuid', 'anonymous', 'other', 'none')),
  product_id text,
  store text,
  environment text,
  period_type text,
  price_in_purchased_currency numeric,
  currency text,
  event_at timestamptz,
  received_at timestamptz not null default now(),
  started_at timestamptz not null default now(),
  attempts integer not null default 1,
  processed_at timestamptz
);
alter table public.revenuecat_webhook_events enable row level security;
revoke all on public.revenuecat_webhook_events from public, anon, authenticated;
grant all on public.revenuecat_webhook_events to service_role;
create index if not exists revenuecat_webhook_events_user_at
  on public.revenuecat_webhook_events (user_id, event_at desc) where user_id is not null;
create index if not exists revenuecat_webhook_events_type_at
  on public.revenuecat_webhook_events (event_type, event_at desc);
create index if not exists revenuecat_webhook_events_unprocessed
  on public.revenuecat_webhook_events (started_at) where processed_at is null;

-- Claim an event id. Returns:
--   'new'        first delivery: process it.
--   'retry'      an earlier attempt started but never completed (it threw, so the
--                webhook answered 503) and its lease has expired: process it.
--   'duplicate'  already processed: answer 200 and do nothing else.
--   'in_flight'  another delivery is processing it right now: answer 503 so
--                RevenueCat retries after that one finishes.
create or replace function public.claim_revenuecat_webhook_event(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_id text := nullif(btrim(p->>'event_id'), '');
  v_user uuid;
  v_rows integer;
begin
  if p is null or jsonb_typeof(p) <> 'object' or v_id is null then
    raise exception 'claim_revenuecat_webhook_event needs an event_id';
  end if;
  if (p->>'user_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select u.id into v_user from auth.users u where u.id = (p->>'user_id')::uuid;
  end if;

  insert into public.revenuecat_webhook_events as e
    (event_id, event_type, user_id, app_user_id_kind, product_id, store, environment, period_type,
     price_in_purchased_currency, currency, event_at)
  values (v_id, left(coalesce(nullif(p->>'event_type', ''), 'UNKNOWN'), 64), v_user,
    case when p->>'app_user_id_kind' in ('uuid', 'anonymous', 'other', 'none') then p->>'app_user_id_kind' else 'other' end,
    left(p->>'product_id', 200), left(p->>'store', 32), left(p->>'environment', 32), left(p->>'period_type', 32),
    case when jsonb_typeof(p->'price_in_purchased_currency') = 'number' then (p->>'price_in_purchased_currency')::numeric end,
    left(p->>'currency', 8),
    case when jsonb_typeof(p->'event_at_ms') = 'number'
         then to_timestamp(((p->>'event_at_ms')::numeric) / 1000.0) end)
  on conflict (event_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 1 then return 'new'; end if;

  -- Existing row. Take over only an abandoned attempt (lease: 60 seconds; RevenueCat's own retries are minutes apart).
  update public.revenuecat_webhook_events
     set attempts = attempts + 1, started_at = now()
   where event_id = v_id and processed_at is null and started_at < now() - interval '60 seconds';
  get diagnostics v_rows = row_count;
  if v_rows = 1 then return 'retry'; end if;

  if exists (select 1 from public.revenuecat_webhook_events where event_id = v_id and processed_at is not null) then
    return 'duplicate';
  end if;
  return 'in_flight';
end $$;
revoke all on function public.claim_revenuecat_webhook_event(jsonb) from public, anon, authenticated;
grant execute on function public.claim_revenuecat_webhook_event(jsonb) to service_role;

create or replace function public.complete_revenuecat_webhook_event(p_event_id text)
returns void language sql security definer set search_path = '' as $$
  update public.revenuecat_webhook_events set processed_at = now()
   where event_id = p_event_id and processed_at is null;
$$;
revoke all on function public.complete_revenuecat_webhook_event(text) from public, anon, authenticated;
grant execute on function public.complete_revenuecat_webhook_event(text) to service_role;

-- ── 2a. tier / plan for paying accounts ──────────────────────────────────
-- "Paying" here = Pro today, active, a future period end, and a live
-- Stash AI Pro mirror row. Never touches lifetime, never overwrites a plan.
update public.profiles p
   set subscription_tier = 'pro'
 where p.is_pro
   and p.subscription_status = 'active'
   and p.subscription_current_period_end > now()
   and coalesce(p.subscription_tier, 'free') = 'free'
   and exists (select 1 from public.recurring_payments rp
                where rp.user_id = p.id and rp.source = 'stash_pro' and rp.name = 'Stash AI Pro'
                  and rp.next_due_date >= current_date - 1);

update public.profiles p
   set pro_plan = case when rp.frequency = 'yearly' then 'yearly' else 'monthly' end
  from public.recurring_payments rp
 where rp.user_id = p.id and rp.source = 'stash_pro' and rp.name = 'Stash AI Pro'
   and rp.next_due_date >= current_date - 1
   and p.is_pro
   and p.subscription_status = 'active'
   and p.subscription_current_period_end > now()
   and p.pro_plan is null;

-- ── 2b. stale Stash AI Pro bill rows of users who are not Pro today ─────
update public.subscriptions s
   set is_active = false
 where s.merchant = 'Stash AI Pro' and s.is_active
   and s.next_billing_date < current_date - 3
   and not exists (select 1 from public.profiles p
                    where p.id = s.user_id and p.is_pro
                      and (p.subscription_current_period_end is null or p.subscription_current_period_end > now()));

delete from public.recurring_payments rp
 where rp.source = 'stash_pro' and rp.name = 'Stash AI Pro'
   and rp.next_due_date < current_date - 3
   and not exists (select 1 from public.profiles p
                    where p.id = rp.user_id and p.is_pro
                      and (p.subscription_current_period_end is null or p.subscription_current_period_end > now()));

commit;
