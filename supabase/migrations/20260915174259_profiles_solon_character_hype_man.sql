-- Hype Man (self-name Recap). Apply before clients can save this selection.
BEGIN;
ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_solon_character_check;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_solon_character_check
    CHECK (solon_character IN ('solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu', 'hype_man'));
NOTIFY pgrst, 'reload schema';
COMMIT;
