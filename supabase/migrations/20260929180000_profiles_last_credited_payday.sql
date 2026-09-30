-- APPLIED 2026-09-30 to prod (inilmwnucqhxdnznlidt) as 20260930000517 profiles_last_credited_payday (via MCP apply_migration).
-- (the app falls back to the old last-run proxy when the column is missing, but
-- the exact guard below only works once it exists).
--
-- The income processor (lib/paydayTrigger.ts) credits paydays from
-- profiles.next_payday and must never credit the same payday twice nor drop one.
-- last_income_processed_at (when the processor RAN) cannot answer "which payday
-- was credited": a late catch-up run, a working_days_only toggle around a weekend
-- payday, or a stale income screen saving an old next_payday all leave states
-- that are identical on the existing columns to "already credited".
--
-- last_credited_payday is the NOMINAL (unshifted) date of the last payday the
-- processor credited — Sun 1 Nov for the payroll month that was paid on Fri 30
-- Oct. It moves in the SAME atomic compare-and-swap claim that advances
-- next_payday, and the income screen never writes it. A payday is "already
-- credited" iff its nominal date is on/before this date. NULL = nothing credited
-- since this column existed (the processor then falls back to last_income_processed_at).
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS last_credited_payday date;

COMMENT ON COLUMN public.profiles.last_credited_payday IS
    'Nominal (unshifted) date of the last payday the income processor credited. Written only by lib/paydayTrigger.ts, in the same claim that advances next_payday. NULL until the first credit after this column existed.';

-- profiles UPDATE is column-granted (username hardening): a new column is not
-- writable by the app until it is added to the allow-list. `authenticated` only.
-- SELECT is granted explicitly too (same precedent as app_version/platform): the
-- app reads the column, and a read that fails with 42501 would stop every
-- payday credit. Keep the ADD COLUMN and both GRANTs in ONE transaction — a
-- half-applied state is the one the app's missing-column fallback cannot detect.
GRANT SELECT (last_credited_payday) ON public.profiles TO authenticated;
GRANT UPDATE (last_credited_payday) ON public.profiles TO authenticated;
