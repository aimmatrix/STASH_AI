-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260722095602; name onboarding_free_scan_counter; statements array length 1, joined with newlines

-- Onboarding v3: free statement-scan allowance counter.
-- analyze-bank-statement grants up to 3 free scans while
-- profiles.has_completed_onboarding is false (body.context === 'onboarding').
-- Deliberately NO column-level UPDATE grant to authenticated: only the edge
-- function's service role may write it.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS onboarding_scan_count integer NOT NULL DEFAULT 0;
