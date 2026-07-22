-- Onboarding v3: free statement-scan allowance counter.
--
-- analyze-bank-statement grants up to 3 free scans while
-- profiles.has_completed_onboarding is false (body.context === 'onboarding').
-- This column tracks usage so the window can't be looped to burn Gemini quota.
--
-- Deliberately NO column-level UPDATE grant to authenticated: only the edge
-- function's service role may write it. (profiles uses column-level grants —
-- omitting the grant here is the security mechanism, not an oversight.)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS onboarding_scan_count integer NOT NULL DEFAULT 0;
