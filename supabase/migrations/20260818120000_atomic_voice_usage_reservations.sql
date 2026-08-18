-- Atomic daily voice quota reservation. Edge functions reserve before invoking
-- a paid provider and release the exact delta when the provider fails.

ALTER TABLE public.voice_usage
    ADD COLUMN IF NOT EXISTS stt_bytes bigint NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.reserve_voice_usage(
    p_user_id uuid,
    p_stt_bytes bigint,
    p_tts_chars bigint,
    p_stt_bytes_cap bigint,
    p_tts_chars_cap bigint
)
RETURNS TABLE(allowed boolean, limit_kind text, stt_bytes bigint, tts_chars bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
    v_day date := (now() AT TIME ZONE 'utc')::date;
    v_stt_bytes bigint;
    v_tts bigint;
BEGIN
    IF p_user_id IS NULL
       OR p_stt_bytes IS NULL OR p_tts_chars IS NULL
       OR p_stt_bytes_cap IS NULL OR p_tts_chars_cap IS NULL
       OR p_stt_bytes < 0 OR p_tts_chars < 0
       OR (p_stt_bytes = 0 AND p_tts_chars = 0)
       OR p_stt_bytes_cap <= 0 OR p_tts_chars_cap <= 0 THEN
        RAISE EXCEPTION 'invalid voice usage reservation';
    END IF;

    INSERT INTO public.voice_usage (user_id, day, stt_ms, stt_bytes, tts_chars)
    VALUES (p_user_id, v_day, 0, 0, 0)
    ON CONFLICT (user_id, day) DO NOTHING;

    SELECT vu.stt_bytes, vu.tts_chars
      INTO v_stt_bytes, v_tts
      FROM public.voice_usage AS vu
     WHERE vu.user_id = p_user_id AND vu.day = v_day
     FOR UPDATE;

    -- No row here means a concurrent inserter rolled back after this call's
    -- ON CONFLICT DO NOTHING already yielded to its speculative row. Without
    -- this guard both totals stay NULL, so each cap comparison evaluates to
    -- NULL (not true), the UPDATE matches zero rows, and the function would
    -- return allowed=true having reserved nothing. Fail closed instead --
    -- callers map an RPC error to 503.
    IF NOT FOUND THEN
        RAISE EXCEPTION 'voice usage reservation row missing';
    END IF;

    IF v_stt_bytes + p_stt_bytes > p_stt_bytes_cap THEN
        RETURN QUERY SELECT false, 'stt'::text, v_stt_bytes, v_tts;
        RETURN;
    END IF;
    IF v_tts + p_tts_chars > p_tts_chars_cap THEN
        RETURN QUERY SELECT false, 'tts'::text, v_stt_bytes, v_tts;
        RETURN;
    END IF;

    UPDATE public.voice_usage AS vu
       SET stt_bytes = v_stt_bytes + p_stt_bytes,
           tts_chars = v_tts + p_tts_chars
     WHERE vu.user_id = p_user_id AND vu.day = v_day
     RETURNING vu.stt_bytes, vu.tts_chars INTO v_stt_bytes, v_tts;

    RETURN QUERY SELECT true, NULL::text, v_stt_bytes, v_tts;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_voice_usage(
    p_user_id uuid,
    p_stt_bytes bigint,
    p_tts_chars bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
    v_day date := (now() AT TIME ZONE 'utc')::date;
BEGIN
    IF p_user_id IS NULL OR p_stt_bytes IS NULL OR p_tts_chars IS NULL
       OR p_stt_bytes < 0 OR p_tts_chars < 0 THEN
        RAISE EXCEPTION 'invalid voice usage release';
    END IF;

    UPDATE public.voice_usage AS vu
       SET stt_bytes = GREATEST(0, vu.stt_bytes - p_stt_bytes),
           tts_chars = GREATEST(0, vu.tts_chars - p_tts_chars)
     WHERE vu.user_id = p_user_id AND vu.day = v_day;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_voice_usage(uuid, bigint, bigint, bigint, bigint)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_voice_usage(uuid, bigint, bigint)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_voice_usage(uuid, bigint, bigint, bigint, bigint)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.release_voice_usage(uuid, bigint, bigint)
    TO service_role;

COMMENT ON FUNCTION public.reserve_voice_usage(uuid, bigint, bigint, bigint, bigint) IS
    'Atomically checks and reserves daily STT/TTS quota. Service-role edge functions only.';
COMMENT ON FUNCTION public.release_voice_usage(uuid, bigint, bigint) IS
    'Releases a failed upstream voice-provider reservation. Service-role edge functions only.';
