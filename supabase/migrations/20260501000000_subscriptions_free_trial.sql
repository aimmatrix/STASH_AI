-- Add free-trial tracking to user-managed subscriptions.
-- `is_free_trial` flags rows that the user has marked as currently in trial.
-- `trial_end_date` is the date the trial converts to a paid charge — used to
-- schedule local "your free trial ends soon" reminders (3 days + 1 day before).
ALTER TABLE public.subscriptions
    ADD COLUMN IF NOT EXISTS is_free_trial BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS trial_end_date TIMESTAMPTZ NULL;

-- Lookup index for "subscriptions whose trial ends in the next N days" queries.
CREATE INDEX IF NOT EXISTS subscriptions_trial_end_date_idx
    ON public.subscriptions (trial_end_date)
    WHERE is_free_trial = TRUE;
