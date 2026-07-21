-- Hourly pay check-in (2026-07-21)
-- Weekly/bi-weekly earners paid by the hour: instead of auto-crediting a fixed
-- per-paycheck amount on payday, the app raises a 3-second check-in sheet
-- (hours worked x hourly_rate -> income). These columns store the mode.
--
-- pay_basis: 'fixed' = existing behaviour (auto-credit income_amount);
--            'hourly' = payday check-in flow (lib/hourlyCheckin.ts).
-- hourly_rate: per-hour pay in the user's home currency.
-- typical_hours_per_week: prefill + income estimate (income_amount /
--   monthly_income keep being written by the client from rate x typical hours,
--   so safe-to-spend / cashflow / calendar surfaces stay unchanged).

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS pay_basis TEXT NOT NULL DEFAULT 'fixed',
    ADD COLUMN IF NOT EXISTS hourly_rate NUMERIC,
    ADD COLUMN IF NOT EXISTS typical_hours_per_week NUMERIC;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'profiles_pay_basis_check'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_pay_basis_check
            CHECK (pay_basis IN ('fixed', 'hourly'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'profiles_hourly_rate_check'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_hourly_rate_check
            CHECK (hourly_rate IS NULL OR (hourly_rate >= 0 AND hourly_rate <= 100000));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'profiles_typical_hours_check'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_typical_hours_check
            CHECK (typical_hours_per_week IS NULL OR (typical_hours_per_week > 0 AND typical_hours_per_week <= 168));
    END IF;
END $$;

-- profiles uses column-level UPDATE grants (20260525010000_lock_username_columns):
-- every new client-writable column needs an explicit grant or writes fail with
-- "permission denied".
GRANT UPDATE (pay_basis, hourly_rate, typical_hours_per_week) ON public.profiles TO authenticated;
