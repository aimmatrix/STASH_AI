-- "Let Solon swear" (2026-10-06): an opt-in under Roast me so the app says what
-- the broke-girl skit ads show (videos/broke-girl-skit-2026-10-05).
--
-- solon_swearing_confirmed_at is NULL (off, every existing row) or the moment
-- the user switched swearing on AND answered "Yes, I'm 18 or over". The client
-- writes now() on that Yes and NULL on switch-off; there is no boolean beside
-- it, so the stored row is itself the record of the adult confirmation.
--
-- Read server-side only by gemini-proxy, and only matters when the stored
-- coach_intensity is 'roast' on a Solon surface (chat + voice call). Every
-- other tone and surface ignores it, so a stale timestamp after the user moves
-- off Roast me changes nothing.
--
-- Client-writable profiles columns need an explicit column GRANT UPDATE or the
-- write fails with 42501 (see 20260903120000_profiles_coach_intensity.sql).
-- Strictly additive: nullable, no default, no backfill, no lock-heavy CHECK.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS solon_swearing_confirmed_at timestamptz;

GRANT UPDATE (solon_swearing_confirmed_at) ON public.profiles TO authenticated;

NOTIFY pgrst, 'reload schema';
