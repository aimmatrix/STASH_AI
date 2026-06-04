-- Country reframe + language preference.
--
-- (1) The user-facing "region" concept is now "country", and the single non-country
--     "Europe" option is expanded into the eurozone countries we model. Widen
--     profiles_region_check to allow those country display names. 'Europe' and the
--     other existing values are KEPT so legacy rows remain valid (non-destructive).
-- (2) Add profiles.language — the user's UI/AI language preference (ISO 639-1).
--     NULL means "follow device locale". Additive and nullable, so existing rows
--     and older clients are unaffected.
--
-- Idempotent via DROP IF EXISTS / ADD COLUMN IF EXISTS. Safe to deploy ahead of
-- the client (only widens the allowed set and adds a nullable column).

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
            'Oman'::text,
            'Germany'::text,
            'France'::text,
            'Ireland'::text,
            'Spain'::text,
            'Netherlands'::text,
            'Italy'::text
        ])
    );

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS language TEXT;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_language_check;
ALTER TABLE profiles
    ADD CONSTRAINT profiles_language_check CHECK (
        language IS NULL OR language = ANY (ARRAY[
            'en'::text, 'ar'::text, 'de'::text, 'fr'::text,
            'es'::text, 'it'::text, 'nl'::text, 'tr'::text
        ])
    );

COMMENT ON COLUMN profiles.language IS
    'User UI/AI language preference (ISO 639-1). NULL = follow device locale. See constants/i18n/languages.ts.';
