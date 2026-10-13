-- payer-events.sql  (READ-ONLY; needs migration 20261010152555_billing_truth applied)
--
-- Per-account summary of the RevenueCat webhook ledger, so payer-report.ts can
-- tell sandbox from production and see the latest start / renewal / expiry.
-- Only events that reached us after the ledger shipped are here; it starts empty.
-- Pseudonymous ids (left(md5(id), 10)), same as payer-signals.sql.
--   node scripts/ops/payer-report.ts payer-signals.json --events payer-events.json
select
  left(md5(e.user_id::text), 10)                                         as uid,
  count(*) filter (where e.environment = 'production')                   as production_events,
  count(*) filter (where e.environment = 'sandbox')                      as sandbox_events,
  (array_agg(e.event_type  order by e.event_at desc nulls last))[1]      as last_event_type,
  (array_agg(e.environment order by e.event_at desc nulls last))[1]      as last_environment,
  (array_agg(e.period_type order by e.event_at desc nulls last))[1]      as last_period_type,
  max(e.event_at)                                                        as last_event_at,
  max(e.event_at) filter (where e.event_type in ('EXPIRATION', 'CANCELLATION')) as last_expiry_event_at,
  max(e.event_at) filter (where e.event_type in ('INITIAL_PURCHASE', 'RENEWAL', 'NON_RENEWING_PURCHASE')) as last_start_or_renewal_at
from public.revenuecat_webhook_events e
where e.user_id is not null
group by e.user_id
order by max(e.event_at) desc nulls last;

-- The same ledger, whole-fleet (no ids): is the webhook delivering, and what?
-- select event_type, environment, count(*), min(event_at), max(event_at)
--   from public.revenuecat_webhook_events group by 1, 2 order by 1, 2;
-- Deliveries that named no account of ours (anonymous RevenueCat ids etc.):
-- select app_user_id_kind, event_type, count(*) from public.revenuecat_webhook_events
--  where user_id is null group by 1, 2 order by 3 desc;
-- Started but never completed (the webhook answered 503 and RevenueCat has not retried yet):
-- select event_type, count(*), min(started_at) from public.revenuecat_webhook_events
--  where processed_at is null group by 1;
