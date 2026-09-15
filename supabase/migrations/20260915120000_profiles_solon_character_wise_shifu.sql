-- Fifth Solon character: wise_shifu (2026-09-15).
--
-- A client enum value that is not in the live CHECK constraint fails the write
-- with a silent 23514 — the picker appears to work, the row never changes, and
-- the server keeps reading the old character. So this migration ships in the
-- same commit as the client enum, and the constraint is the source of truth
-- for three files that must agree:
--   lib/solonCharacter.ts                          SOLON_CHARACTER_ORDER
--   supabase/functions/_shared/solonCharacters.ts  SOLON_CHARACTER_IDS
--   supabase/functions/_shared/characterVoices.ts  CHARACTER_TTS
--
-- Recreating the constraint (rather than adding a second one) keeps a single
-- definition to read when the next character is added.
ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_solon_character_check;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_solon_character_check
    CHECK (solon_character IN ('solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu'));

-- The column, its default and the column-level GRANT UPDATE were created by
-- 20260914120000_profiles_solon_character.sql and are unchanged here.
NOTIFY pgrst, 'reload schema';
