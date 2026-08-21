-- Follow-up to hourly_pay_confirmation (originally applied remotely as
-- version 20260821023648, before this repo's copy of that migration was
-- edited to drop the anon grant): editing the already-applied local file
-- does not retroactively revoke a grant that already landed on the server.
--
-- An ad-hoc REVOKE was applied directly out-of-band (remote ledger version
-- 20260821050557, "revoke_anon_update_hourly_pay_columns") to close the gap
-- immediately, but it had no matching file in this repo and didn't touch
-- PUBLIC. This migration is the tracked, repo-committed version of that
-- fix: it explicitly revokes UPDATE on the seven hourly-pay/money-affecting
-- profile columns from both `anon` and `PUBLIC`, and reaffirms the
-- `authenticated` grant those columns need to keep working. All three
-- statements are idempotent — REVOKE on a privilege that doesn't exist, and
-- GRANT on one that already does, are both no-ops rather than errors.
--
-- RLS ("Users can update own profile", auth.uid() = id) already blocked
-- anon in practice, since auth.uid() is NULL for unauthenticated requests —
-- this is defense-in-depth, matching every other profiles column-grant
-- migration in this repo, which grants to authenticated only.
REVOKE UPDATE (
    income_pay_type,
    hourly_rate,
    average_weekly_hours,
    hours_prompt_enabled,
    hours_prompt_lead_days,
    pending_payday_hours,
    pending_payday_date
) ON public.profiles FROM anon;

REVOKE UPDATE (
    income_pay_type,
    hourly_rate,
    average_weekly_hours,
    hours_prompt_enabled,
    hours_prompt_lead_days,
    pending_payday_hours,
    pending_payday_date
) ON public.profiles FROM PUBLIC;

GRANT UPDATE (
    income_pay_type,
    hourly_rate,
    average_weekly_hours,
    hours_prompt_enabled,
    hours_prompt_lead_days,
    pending_payday_hours,
    pending_payday_date
) ON public.profiles TO authenticated;
