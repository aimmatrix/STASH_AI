-- Feature H-B: BNPL / DPC tracking (2026-06-23)
--
-- Adds two additive columns to public.recurring_payments so the user can
-- flag a payment as Buy Now Pay Later and store the provider name.
--
-- Live-table confirmation (2026-06-23):
--   SELECT column_name FROM information_schema.columns
--     WHERE table_schema='public' AND table_name='recurring_payments';
--   → id, user_id, name, amount, frequency, next_due_date, created_at,
--     source, source_bank_account_id, currency_code
--
--   Column-level grants for 'authenticated' exist on all current columns
--   (INSERT + SELECT + UPDATE + REFERENCES per column).
--
-- Deviation from spec: spec assumed `next_billing_date`; live table uses
--   `next_due_date`. Client badge reads `next_due_date` accordingly.
--
-- DO NOT APPLY until feat/affordability-split-receipt is merged.

ALTER TABLE public.recurring_payments
  ADD COLUMN IF NOT EXISTS is_bnpl boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bnpl_provider text;

-- Grant column-level access to authenticated role to match existing pattern.
GRANT SELECT (is_bnpl, bnpl_provider) ON public.recurring_payments TO authenticated;
GRANT INSERT (is_bnpl, bnpl_provider) ON public.recurring_payments TO authenticated;
GRANT UPDATE (is_bnpl, bnpl_provider) ON public.recurring_payments TO authenticated;
