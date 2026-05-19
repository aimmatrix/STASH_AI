-- Persist the user's country/region so server-side features can be gated
-- consistently across devices.

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS region_code TEXT,
    ADD COLUMN IF NOT EXISTS region_source TEXT,
    ADD COLUMN IF NOT EXISTS region_updated_at TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'profiles_region_source_check'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_region_source_check
            CHECK (
                region_source IS NULL
                OR region_source IN (
                    'device_locale',
                    'user_selected',
                    'inferred_from_payment'
                )
            );
    END IF;
END $$;

COMMENT ON COLUMN public.profiles.region_code IS
    'ISO 3166-1 alpha-2 country code for the user, e.g. GB, US, NG. Nullable.';
COMMENT ON COLUMN public.profiles.region_source IS
    'Source of the stored region: device_locale, user_selected, or inferred_from_payment.';
COMMENT ON COLUMN public.profiles.region_updated_at IS
    'Timestamp of the latest region_code or region_source update.';

CREATE INDEX IF NOT EXISTS profiles_region_code_not_null_idx
    ON public.profiles (region_code)
    WHERE region_code IS NOT NULL;

GRANT SELECT (region_code, region_source, region_updated_at),
      UPDATE (region_code, region_source, region_updated_at)
    ON public.profiles
    TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'profiles'
          AND policyname = 'Users can view own profile region'
    ) THEN
        CREATE POLICY "Users can view own profile region"
            ON public.profiles
            FOR SELECT
            TO authenticated
            USING (auth.uid() = id);
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'profiles'
          AND policyname = 'Users can update own profile region'
    ) THEN
        CREATE POLICY "Users can update own profile region"
            ON public.profiles
            FOR UPDATE
            TO authenticated
            USING (auth.uid() = id)
            WITH CHECK (auth.uid() = id);
    END IF;
END $$;
