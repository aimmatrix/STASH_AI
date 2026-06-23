-- Feature: BNPL installment plans (2026-06-23)
--
-- Turns a "Buy Now, Pay Later" subscription into a FINITE installment plan
-- tracked on public.subscriptions (the table the user sees as "subscriptions").
-- When every installment is paid, the client sets is_active=false and the plan
-- leaves the active subscriptions list automatically.
--
--   bnpl_installment_count   total number of payments (n), NULL for non-BNPL
--   bnpl_installments_paid   how many have been paid so far (k, 0..n)
--   bnpl_total_amount        total cost of the plan (n * per-installment)
--   amount (existing)        the per-installment amount charged each cycle
--   cycle  (existing)        how frequently the installment is due
--   next_billing_date (existing)  when the next installment is due
--
-- IMPORTANT: public.subscriptions uses COLUMN-LEVEL grants (like profiles) for
-- BOTH the `authenticated` and `anon` roles. New columns MUST be granted
-- explicitly or client INSERT/UPDATE silently fails with
-- "permission denied for table subscriptions" (NOT an RLS/schema-cache issue).

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS is_bnpl                 boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bnpl_provider           text,
  ADD COLUMN IF NOT EXISTS bnpl_installment_count  integer,
  ADD COLUMN IF NOT EXISTS bnpl_installments_paid  integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bnpl_total_amount       numeric;

-- Defensive sanity guards (no-op for normal data).
ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_bnpl_count_positive;
ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_bnpl_count_positive
  CHECK (bnpl_installment_count IS NULL OR bnpl_installment_count > 0);

ALTER TABLE public.subscriptions
  DROP CONSTRAINT IF EXISTS subscriptions_bnpl_paid_nonneg;
ALTER TABLE public.subscriptions
  ADD CONSTRAINT subscriptions_bnpl_paid_nonneg
  CHECK (bnpl_installments_paid >= 0);

GRANT SELECT (is_bnpl, bnpl_provider, bnpl_installment_count, bnpl_installments_paid, bnpl_total_amount),
      INSERT (is_bnpl, bnpl_provider, bnpl_installment_count, bnpl_installments_paid, bnpl_total_amount),
      UPDATE (is_bnpl, bnpl_provider, bnpl_installment_count, bnpl_installments_paid, bnpl_total_amount)
  ON public.subscriptions TO authenticated;

GRANT SELECT (is_bnpl, bnpl_provider, bnpl_installment_count, bnpl_installments_paid, bnpl_total_amount),
      INSERT (is_bnpl, bnpl_provider, bnpl_installment_count, bnpl_installments_paid, bnpl_total_amount),
      UPDATE (is_bnpl, bnpl_provider, bnpl_installment_count, bnpl_installments_paid, bnpl_total_amount)
  ON public.subscriptions TO anon;
