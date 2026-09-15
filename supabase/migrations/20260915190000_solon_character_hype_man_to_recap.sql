-- Rename the character 'hype_man' -> 'recap'. The name users see is Recap (it
-- was already his spoken self-name), so the stored id now matches it.
--
-- Order matters: existing rows have to move BEFORE the new constraint is added,
-- or the ADD CONSTRAINT fails validating them. Renamed rather than kept as a
-- legacy alias because the character has not shipped in a build yet — the only
-- row holding it is the demo account.
BEGIN;
ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_solon_character_check;
UPDATE public.profiles
    SET solon_character = 'recap'
    WHERE solon_character = 'hype_man';
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_solon_character_check
    CHECK (solon_character IN ('solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu', 'recap'));
NOTIFY pgrst, 'reload schema';
COMMIT;
