-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260726002713; name voice_usage_enable_rls; statements array length 1, joined with newlines

-- voice_usage is server-only (whisper-stt / tts-stream via _shared/voiceUsage.ts).
-- No client code touches it; lib/voice/types.ts budget helpers are AsyncStorage-only.
-- NO policies on purpose: service_role has rolbypassrls=true so edge functions are
-- unaffected, while anon/authenticated get deny-all. Same pattern as
-- notified_transactions / goal_chat_notification_dedup.
ALTER TABLE public.voice_usage ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.voice_usage IS
    'Server-only daily voice proxy usage (STT ms + TTS chars). Written by whisper-stt/tts-stream edge functions. Service-role only: RLS enabled with NO policies (deny-all to anon/auth).';
