-- Hourly workers need an estimate for planning, but actual pay must be based
-- on the hours they confirm for each pay period.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS income_pay_type text NOT NULL DEFAULT 'fixed',
    ADD COLUMN IF NOT EXISTS hourly_rate numeric(12, 2),
    ADD COLUMN IF NOT EXISTS average_weekly_hours numeric(7, 2),
    ADD COLUMN IF NOT EXISTS hours_prompt_enabled boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS hours_prompt_lead_days smallint NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS pending_payday_hours numeric(7, 2),
    ADD COLUMN IF NOT EXISTS pending_payday_date date;

ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_income_pay_type_check,
    ADD CONSTRAINT profiles_income_pay_type_check
        CHECK (income_pay_type IN ('fixed', 'hourly')),
    DROP CONSTRAINT IF EXISTS profiles_hourly_rate_check,
    ADD CONSTRAINT profiles_hourly_rate_check
        CHECK (hourly_rate IS NULL OR hourly_rate > 0),
    DROP CONSTRAINT IF EXISTS profiles_average_weekly_hours_check,
    ADD CONSTRAINT profiles_average_weekly_hours_check
        CHECK (average_weekly_hours IS NULL OR (average_weekly_hours >= 0 AND average_weekly_hours <= 168)),
    DROP CONSTRAINT IF EXISTS profiles_hours_prompt_lead_days_check,
    ADD CONSTRAINT profiles_hours_prompt_lead_days_check
        CHECK (hours_prompt_lead_days BETWEEN 0 AND 7),
    DROP CONSTRAINT IF EXISTS profiles_pending_payday_hours_check,
    ADD CONSTRAINT profiles_pending_payday_hours_check
        CHECK (pending_payday_hours IS NULL OR (pending_payday_hours >= 0 AND pending_payday_hours <= 744));

COMMENT ON COLUMN public.profiles.monthly_income IS
    'For hourly users this is a planning estimate (hourly rate x average weekly hours x 4.333), never an auto-credit amount.';
COMMENT ON COLUMN public.profiles.pending_payday_hours IS
    'Actual hours confirmed for pending_payday_date. Cleared atomically when that payday is credited.';

-- profiles UPDATE is column-granted (username hardening), so new columns are
-- not writable until explicitly added to the allow-list. `authenticated`
-- only — every other profiles column-grant migration in this repo follows
-- the same pattern, and these columns include real money math (hourly_rate,
-- pending_payday_hours), so `anon` must never be on the allow-list even
-- though the `auth.uid() = id` RLS policy already blocks it today.
GRANT UPDATE (
    income_pay_type,
    hourly_rate,
    average_weekly_hours,
    hours_prompt_enabled,
    hours_prompt_lead_days,
    pending_payday_hours,
    pending_payday_date
) ON public.profiles TO authenticated;
