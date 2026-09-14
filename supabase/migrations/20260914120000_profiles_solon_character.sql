-- Solon character: the comedic personality Solon (spending verdicts, the voice
-- call) and Roast Me speak in (2026-09-14). solon = today's voice, the default.
-- Read server-side by gemini-proxy and tts-stream (voice); written by the
-- Roast Me sheet, the Solon chat/call header and Profile → App settings.
-- Same shape as 20260903120000_profiles_coach_intensity.sql.
--
-- Client-writable profiles columns need an explicit GRANT UPDATE (col) or the
-- update fails with "permission denied for table profiles". SELECT is
-- table-level so the new column is readable without a grant. RLS already
-- scopes updates to the owner's own row.
--
-- Keep this list in lockstep with SOLON_CHARACTER_IDS in
-- supabase/functions/_shared/solonCharacters.ts and lib/solonCharacter.ts —
-- a value the client sends that is not here fails with a silent 23514.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS solon_character text NOT NULL DEFAULT 'solon';

ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_solon_character_check;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_solon_character_check
    CHECK (solon_character IN ('solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie'));

GRANT UPDATE (solon_character) ON public.profiles TO authenticated;

-- PostgREST caches the schema; without this the client gets PGRST204 on the
-- first write to the new column.
NOTIFY pgrst, 'reload schema';
