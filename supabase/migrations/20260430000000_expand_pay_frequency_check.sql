-- Allow both database-normalized and app-native pay frequency values.
-- The client now writes normalized values, but this keeps the live app store
-- build from failing if it sends biweekly or ondemand.

ALTER TABLE profiles
    DROP CONSTRAINT IF EXISTS profiles_pay_frequency_check;

ALTER TABLE profiles
    ADD CONSTRAINT profiles_pay_frequency_check
    CHECK (
        pay_frequency IS NULL
        OR pay_frequency IN (
            'weekly',
            'bi_weekly',
            'biweekly',
            'monthly',
            'irregular',
            'ondemand',
            'on_demand',
            'other'
        )
    );

COMMENT ON COLUMN profiles.pay_frequency IS
    'How often the user is paid. Accepts weekly | bi_weekly | biweekly | monthly | irregular | ondemand | on_demand | other.';
