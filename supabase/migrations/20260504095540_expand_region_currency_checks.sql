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
            'Morocco'::text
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
            'MAD'::text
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
            'DH'::text
        ])
    );