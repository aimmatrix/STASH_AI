-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260822234647; name cost_hygiene_prune_cron_history_and_drop_dup_index; statements array length 1, joined with newlines

-- 1. Drop the duplicate unique index on recurring_payments.
--    unique_user_payment_name (a real constraint) already covers (user_id, name);
--    idx_recurring_payments_user_name is a standalone identical copy = pure write overhead.
drop index if exists public.idx_recurring_payments_user_name;

-- 2. Keep pg_cron history bounded. pg_cron never prunes job_run_details itself;
--    it had grown to 134k rows / 62 MB (52% of the whole database).
select cron.schedule(
  'prune-cron-history',
  '40 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);

-- 3. Keep pg_net response history bounded too (it was 29 MB of bloat for 43 live rows).
select cron.schedule(
  'prune-net-http-response',
  '45 3 * * *',
  $$delete from net._http_response where created < now() - interval '2 days'$$
);
