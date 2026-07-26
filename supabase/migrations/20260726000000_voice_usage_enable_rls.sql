-- ============================================================================
-- voice_usage: enable RLS (deny-all to anon/authenticated)
-- ============================================================================
-- voice_usage is a SERVER-ONLY abuse guard: daily STT ms + TTS chars per user,
-- written exclusively by the whisper-stt / tts-stream edge functions via
-- supabase/functions/_shared/voiceUsage.ts. No client code touches this table —
-- the app's own voice budget helpers (lib/voice/types.ts) are AsyncStorage-only
-- and never query it.
--
-- It was created without RLS. Today that is not an actual exposure: the table's
-- ACL is {postgres, service_role} only, so anon/authenticated hold NO grants and
-- has_table_privilege() returns false for every verb. The Supabase advisor flags
-- any RLS-disabled table generically, without checking grants.
--
-- It is still worth closing, because the protection currently rests entirely on
-- the grant layer. A single broad `GRANT ... ON ALL TABLES IN SCHEMA public TO
-- authenticated` — a common Supabase convenience, and clearly something this
-- database has seen for other tables — would instantly make every user's voice
-- usage world-readable and world-writable. Enabling RLS makes that failure mode
-- safe instead of catastrophic: a stray grant alone would no longer be enough.
--
-- NO policies are created, on purpose. service_role has rolbypassrls = true, so
-- the edge functions are unaffected, while anon/authenticated get deny-all. This
-- is the same server-only pattern already used by notified_transactions and
-- goal_chat_notification_dedup in this schema.
--
-- Deliberately NOT using FORCE ROW LEVEL SECURITY: that would additionally
-- subject the table OWNER to RLS, which buys nothing here (the owner is not the
-- access path) and risks breaking maintenance/migration work run as postgres.
-- ============================================================================

ALTER TABLE public.voice_usage ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.voice_usage IS
    'Server-only daily voice proxy usage (STT ms + TTS chars). Written by whisper-stt/tts-stream edge functions. Service-role only: RLS enabled with NO policies (deny-all to anon/auth).';
