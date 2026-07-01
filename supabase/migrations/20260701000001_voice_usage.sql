-- ============================================================================
-- Daily voice usage caps (STT ms + TTS chars per user per UTC day)
-- ============================================================================
-- Server-only metering for whisper-stt / tts-stream abuse guard. Applies to
-- Pro AND free users (60 min STT / 40k chars TTS — generous vs client budgets).
-- Edge functions write via service_role; clients have no access.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.voice_usage (
    user_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    day       date NOT NULL,
    stt_ms    bigint NOT NULL DEFAULT 0,
    tts_chars bigint NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day)
);

COMMENT ON TABLE public.voice_usage IS
    'Server-only daily voice proxy usage (STT ms + TTS chars). Written by whisper-stt/tts-stream edge functions.';

ALTER TABLE public.voice_usage DISABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.voice_usage FROM anon, authenticated;
GRANT ALL ON public.voice_usage TO service_role;
