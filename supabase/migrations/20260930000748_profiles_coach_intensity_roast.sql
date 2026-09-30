-- Applied 2026-09-30 as version 20260930000748 via Supabase MCP.
--
-- Fail fast instead of queueing behind a long transaction: dropping and adding a
-- CHECK takes ACCESS EXCLUSIVE on profiles, and every request that reads a
-- profile waits behind a queued lock. LOCAL, so it ends with the transaction.
SET LOCAL lock_timeout = '5s';

-- Coaching style gains a fourth value, 'roast' (2026-09-29).
--
-- 'roast' is "Roast me": Solon (text chat and the voice call) insults the user
-- for their spending, in its own comic register, inside a floor that does not
-- move (never their body, identity or family, no swearing, hardship or a
-- request to stop ends it). It is written ONLY by the new Roast me UI, so a
-- stored 'roast' is itself the record that the user picked it from a card that
-- told them Solon would insult them.
--
-- 'direct' KEEPS ITS OLD MEANING forever: blunt, never insulting. It is what
-- every row written under the old "Direct" copy holds, and old app builds keep
-- writing it, so it cannot double as the roast opt-in. Encoding consent as a
-- new stored value (rather than reading 'direct' plus a client flag that only
-- describes the build) is what makes that safe.
--
-- Server behaviour (supabase/functions/_shared/conversationStyle.ts,
-- coachLevelFor): Solon text + voice speak the roast; every other surface
-- (Atlas chat, whisper, reports, check-in, and the Atlas Roast Me heat slider)
-- reads 'roast' as 'direct'. A server that predates this value reads it as
-- 'balanced' (normalizeCoachIntensity's fallthrough), the safe side.
--
-- A client enum value that is not in the live CHECK fails the write with a
-- silent 23514, so this migration ships in the same release as the client
-- enum. The constraint is the source of truth for lib/coachIntensity.ts
-- (COACH_INTENSITY_ORDER) and normalizeCoachIntensity in
-- supabase/functions/_shared/conversationStyle.ts.
--
-- Recreating the constraint (rather than adding a second one) keeps a single
-- definition to read. Live today: CHECK ((coach_intensity = ANY (ARRAY['gentle',
-- 'balanced', 'direct']))) named profiles_coach_intensity_check; widening it
-- validates no new rows because every existing value is still allowed.
ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_coach_intensity_check;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_coach_intensity_check
    CHECK (coach_intensity IN ('gentle', 'balanced', 'direct', 'roast'));

-- The column, its default and the column-level GRANT UPDATE were created by
-- 20260903120000_profiles_coach_intensity.sql and are unchanged here.
NOTIFY pgrst, 'reload schema';
