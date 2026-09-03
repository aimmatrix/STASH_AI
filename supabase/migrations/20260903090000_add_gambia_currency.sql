-- Add Gambia / GMD (and expose Egypt / EGP, already whitelisted) in the profile settings constraints.
--
-- The client now exposes Gambia in the shared country picker and GMD in every
-- shared currency picker. This widening migration must land before (or with)
-- that client so profile saves cannot fail the existing CHECK constraints.

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_region_check;
ALTER TABLE profiles
    ADD CONSTRAINT profiles_region_check CHECK (
        region = ANY (ARRAY[
            'United States'::text,
            'Canada'::text,
            'Australia'::text,
            'Nigeria'::text,
            'Europe'::text,
            'United Kingdom'::text,
            'UAE'::text,
            'Turkey'::text,
            'Egypt'::text,
            'Hungary'::text,
            'Sweden'::text,
            'Morocco'::text,
            'Oman'::text,
            'Germany'::text,
            'France'::text,
            'Ireland'::text,
            'Spain'::text,
            'Netherlands'::text,
            'Italy'::text,
            'Gambia'::text
        ])
    );

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_currency_code_check;
ALTER TABLE profiles
    ADD CONSTRAINT profiles_currency_code_check CHECK (
        currency_code = ANY (ARRAY[
            'USD'::text,
            'CAD'::text,
            'AUD'::text,
            'EUR'::text,
            'NGN'::text,
            'GBP'::text,
            'AED'::text,
            'TRY'::text,
            'EGP'::text,
            'HUF'::text,
            'SEK'::text,
            'MAD'::text,
            'OMR'::text,
            'GMD'::text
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
            'A$'::text,
            'د.إ'::text,
            '₺'::text,
            'E£'::text,
            'Ft'::text,
            'kr'::text,
            'DH'::text,
            'ر.ع.'::text,
            'D'::text
        ])
    );
