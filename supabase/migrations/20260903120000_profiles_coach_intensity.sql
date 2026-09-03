-- Coaching style: how blunt the AI is about the user's money (2026-09-03).
-- gentle | balanced | direct. Read server-side by gemini-proxy when it builds
-- the Atlas / Solon / whisper / check-in / monthly-report prompts; written by
-- the Profile → App settings row and the onboarding "How should we talk to
-- you about money?" card. Existing users land on 'balanced' = today's voice.
--
-- Client-writable profiles columns need an explicit GRANT UPDATE (col) or the
-- update fails with "permission denied for table profiles" (see
-- 20260827000000_wallet_display_name.sql). SELECT is table-level so the new
-- column is readable without a grant. RLS already scopes updates to the
-- owner's own row.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS coach_intensity text NOT NULL DEFAULT 'balanced';

ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_coach_intensity_check;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_coach_intensity_check
    CHECK (coach_intensity IN ('gentle', 'balanced', 'direct'));

GRANT UPDATE (coach_intensity) ON public.profiles TO authenticated;

-- PostgREST caches the schema; without this the client gets PGRST204 on the
-- first write to the new column.
NOTIFY pgrst, 'reload schema';
