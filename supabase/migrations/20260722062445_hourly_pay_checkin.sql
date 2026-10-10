-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260722062445; name hourly_pay_checkin; statements array length 1, joined with newlines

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

GRANT UPDATE (pay_basis, hourly_rate, typical_hours_per_week) ON public.profiles TO authenticated;
