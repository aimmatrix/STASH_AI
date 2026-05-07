-- Adds the stretch_horizon_days column used by irregular-income users
-- (freelancers, students) when they have no monthly income estimate.
-- Their daily safe-to-spend is computed as (wallet - goal_locks) / stretch_horizon_days.
-- Default 30 covers the most common "stretch this month" case.
-- Range check prevents zero-division and absurd inputs.

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS stretch_horizon_days INTEGER NOT NULL DEFAULT 30
    CHECK (stretch_horizon_days BETWEEN 1 AND 365);

COMMENT ON COLUMN profiles.stretch_horizon_days IS
    'For irregular-income users without a monthly estimate: number of days they want to stretch their wallet across. Drives stretch-mode daily safe-to-spend = (wallet - goal_locks) / stretch_horizon_days. Default 30. Ignored when monthly_income > 0 or pay_frequency is regular.';
