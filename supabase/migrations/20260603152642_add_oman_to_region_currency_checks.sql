-- Add Oman (OMR) to the profiles region/currency CHECK constraints.
--
-- We have users in Oman, so Oman becomes a supported region and OMR (Omani Rial)
-- a supported currency. OMR is a 3-decimal currency (1 rial = 1000 baisa); the
-- client formats it via Intl.NumberFormat, which derives the decimal places from
-- the ISO 4217 definition. This must be deployed alongside (or ahead of) the
-- client that lets users pick Oman, otherwise the profile write fails this check.
--
-- Mirrors the DROP/ADD structure of 20260504095540_expand_region_currency_checks.sql.
-- Non-destructive: it only widens the allowed sets. Idempotent via DROP IF EXISTS.

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_region_check;
ALTER TABLE profiles
    ADD CONSTRAINT profiles_region_check CHECK (
        region = ANY (ARRAY[
            'United States'::text,
            'Canada'::text,
            'Nigeria'::text,
            'Europe'::text,
            'United Kingdom'::text,
            'UAE'::text,
            'Turkey'::text,
            'Egypt'::text,
            'Hungary'::text,
            'Sweden'::text,
            'Morocco'::text,
            'Oman'::text
        ])
    );

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_currency_code_check;
ALTER TABLE profiles
    ADD CONSTRAINT profiles_currency_code_check CHECK (
        currency_code = ANY (ARRAY[
            'USD'::text,
            'CAD'::text,
            'EUR'::text,
            'NGN'::text,
            'GBP'::text,
            'AED'::text,
            'TRY'::text,
            'EGP'::text,
            'HUF'::text,
            'SEK'::text,
            'MAD'::text,
            'OMR'::text
        ])
    );

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_currency_symbol_check;
ALTER TABLE profiles
    ADD CONSTRAINT profiles_currency_symbol_check CHECK (
        currency_symbol = ANY (ARRAY[
            '$'::text,
            '€'::text,
            '₦'::text,
            '£'::text,
            'CA$'::text,
            'د.إ'::text,
            '₺'::text,
            'E£'::text,
            'Ft'::text,
            'kr'::text,
            'DH'::text,
            'ر.ع.'::text
        ])
    );
