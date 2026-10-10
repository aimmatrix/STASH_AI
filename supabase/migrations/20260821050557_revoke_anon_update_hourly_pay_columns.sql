-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260821050557; name revoke_anon_update_hourly_pay_columns; statements array length 1, joined with newlines

-- Corrective follow-up to hourly_pay_confirmation (20260821023648): that
-- migration granted UPDATE on these 7 columns to BOTH authenticated and
-- anon. Every other profiles column-grant migration in this repo grants to
-- authenticated only (RLS's `auth.uid() = id` already blocks anon in
-- practice, since auth.uid() is NULL for unauthenticated requests, but the
-- grant should never have existed for money-affecting columns). Revoke it.
REVOKE UPDATE (
    income_pay_type,
    hourly_rate,
    average_weekly_hours,
    hours_prompt_enabled,
    hours_prompt_lead_days,
    pending_payday_hours,
    pending_payday_date
) ON public.profiles FROM anon;
