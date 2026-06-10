-- ============================================================================
-- Migration: store-priced subscription rows carry their own currency
-- ============================================================================
-- Stash Pro is billed by the App Store in the user's STOREFRONT currency
-- (e.g. ₦9,900 in Nigeria) while the app can display a different currency
-- (e.g. GBP). The RevenueCat sync stores the raw storefront number in
-- subscriptions/recurring_payments.amount, and the UI rendered it with the
-- display-currency symbol — a Nigeria-storefront user displaying GBP saw
-- "£9,900". NULL currency_code = row is in the user's display currency
-- (every existing manual row); a value = render in that currency and skip
-- the row in display-currency conversions.
-- ============================================================================

ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS currency_code TEXT
        CHECK (currency_code IS NULL OR length(currency_code) = 3);

ALTER TABLE recurring_payments
    ADD COLUMN IF NOT EXISTS currency_code TEXT
        CHECK (currency_code IS NULL OR length(currency_code) = 3);

COMMENT ON COLUMN subscriptions.currency_code IS
    'ISO 4217 code of the row''s own currency (store-priced rows like Stash Pro). NULL = user''s display currency.';
COMMENT ON COLUMN recurring_payments.currency_code IS
    'ISO 4217 code of the row''s own currency (store-priced rows like Stash Pro). NULL = user''s display currency.';
