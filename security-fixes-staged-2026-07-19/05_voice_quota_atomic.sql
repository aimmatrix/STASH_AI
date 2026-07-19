-- Fix (cost abuse, HIGH + MEDIUM): voice STT quota is bypassable and racy.
--
--  (a) whisper-stt meters the daily STT cap on the CLIENT-supplied `duration_ms`
--      (zod-defaulted to 0), so `{ audio_base64: <24MB clip>, duration_ms: 0 }`
--      records zero usage and never trips the cap — unbounded paid Whisper calls.
--  (b) The counter is a JS read-modify-write with no row lock (_shared/voiceUsage.ts
--      assertVoiceUsageAllowed reads then compares; recordVoiceUsage SELECT→UPDATE),
--      so concurrent requests all read the same value and clobber each other's
--      increments — permanent undercount.
--
-- Fix: (a) meter on the SERVER-measured decoded byte length instead of a
-- client field, and (b) do the check-and-increment atomically in one FOR UPDATE
-- statement (same pattern as consume_free_action / consume_atlas_message).
--
-- This adds a byte column and an atomic consume RPC. The paired edge-function
-- changes are in 05_voice_quota_edge_changes.md and MUST deploy together.

-- Server-measured STT magnitude (bytes of decoded audio) — unspoofable, unlike
-- the old client duration_ms. Existing stt_ms/tts_chars columns are retained.
ALTER TABLE public.voice_usage
  ADD COLUMN IF NOT EXISTS stt_bytes bigint NOT NULL DEFAULT 0;

-- Atomic check-and-increment for both STT (bytes) and TTS (chars). Fail-open only
-- on null user; the app layer treats an RPC error as fail-closed. service_role
-- only — same lockdown as the other consume_* RPCs.
CREATE OR REPLACE FUNCTION public.consume_voice_usage(
  p_user_id       uuid,
  p_stt_bytes     bigint,
  p_tts_chars     integer,
  p_stt_bytes_cap bigint,
  p_tts_chars_cap integer
)
RETURNS TABLE(allowed boolean, stt_bytes bigint, tts_chars integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
  v_day  date := (now() AT TIME ZONE 'utc')::date;
  v_stt  bigint;
  v_tts  integer;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN QUERY SELECT true, 0::bigint, 0; RETURN;
  END IF;

  INSERT INTO voice_usage (user_id, day, stt_ms, tts_chars, stt_bytes)
  VALUES (p_user_id, v_day, 0, 0, 0)
  ON CONFLICT (user_id, day) DO NOTHING;

  SELECT vu.stt_bytes, vu.tts_chars
    INTO v_stt, v_tts
    FROM voice_usage vu
   WHERE vu.user_id = p_user_id AND vu.day = v_day
   FOR UPDATE;

  v_stt := COALESCE(v_stt, 0);
  v_tts := COALESCE(v_tts, 0);

  IF (COALESCE(p_stt_bytes, 0) > 0 AND v_stt + p_stt_bytes > p_stt_bytes_cap)
     OR (COALESCE(p_tts_chars, 0) > 0 AND v_tts + p_tts_chars > p_tts_chars_cap) THEN
    RETURN QUERY SELECT false, v_stt, v_tts; RETURN;
  END IF;

  UPDATE voice_usage
     SET stt_bytes = v_stt + GREATEST(COALESCE(p_stt_bytes, 0), 0),
         tts_chars = v_tts + GREATEST(COALESCE(p_tts_chars, 0), 0)
   WHERE user_id = p_user_id AND day = v_day
   RETURNING voice_usage.stt_bytes, voice_usage.tts_chars INTO v_stt, v_tts;

  RETURN QUERY SELECT true, v_stt, v_tts;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_voice_usage(uuid, bigint, integer, bigint, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_voice_usage(uuid, bigint, integer, bigint, integer) TO service_role;
