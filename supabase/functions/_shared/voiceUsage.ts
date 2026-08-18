// Daily voice usage caps for STT/TTS edge proxies (server-side abuse guard).
// Applies to Pro AND free users. Quota is atomically reserved before a paid
// provider call and released if that call fails.

import { type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AuthError } from './auth.ts';

export const DAILY_STT_BYTES_CAP = 60 * 1024 * 1024; // ~60 MB decoded audio
export const DAILY_TTS_CHARS_CAP = 40_000;

export type VoiceUsageDelta = { sttBytes?: number; ttsChars?: number };

function normalizedDelta(delta: VoiceUsageDelta): { sttBytes: number; ttsChars: number } {
    const sttBytes = Math.floor(delta.sttBytes ?? 0);
    const ttsChars = Math.floor(delta.ttsChars ?? 0);
    if (!Number.isFinite(sttBytes) || !Number.isFinite(ttsChars) || sttBytes < 0 || ttsChars < 0) {
        throw new AuthError(400, 'Invalid voice usage amount');
    }
    return { sttBytes, ttsChars };
}

/** Atomically check and reserve quota before invoking a paid provider. */
export async function reserveVoiceUsage(
    serviceClient: SupabaseClient,
    userId: string,
    delta: VoiceUsageDelta,
): Promise<void> {
    const { sttBytes, ttsChars } = normalizedDelta(delta);
    if (sttBytes === 0 && ttsChars === 0) throw new AuthError(400, 'Invalid voice usage amount');

    const { data, error } = await serviceClient.rpc('reserve_voice_usage', {
        p_user_id: userId,
        p_stt_bytes: sttBytes,
        p_tts_chars: ttsChars,
        p_stt_bytes_cap: DAILY_STT_BYTES_CAP,
        p_tts_chars_cap: DAILY_TTS_CHARS_CAP,
    });
    if (error) {
        console.warn('[voice-usage] reserve RPC failed (fail-closed):', error.message);
        throw new AuthError(503, 'Voice usage check unavailable');
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.allowed) {
        const message = row?.limit_kind === 'tts'
            ? 'Daily voice TTS limit reached'
            : 'Daily voice STT limit reached';
        throw new AuthError(429, message);
    }
}

/**
 * Release a reservation after an upstream failure. Failure is deliberately
 * non-throwing: keeping the reservation is fail-safe and must not mask the
 * provider error that caused the release.
 */
export async function releaseVoiceUsage(
    serviceClient: SupabaseClient,
    userId: string,
    delta: VoiceUsageDelta,
): Promise<void> {
    const { sttBytes, ttsChars } = normalizedDelta(delta);
    if (sttBytes === 0 && ttsChars === 0) return;
    try {
        const { error } = await serviceClient.rpc('release_voice_usage', {
            p_user_id: userId,
            p_stt_bytes: sttBytes,
            p_tts_chars: ttsChars,
        });
        if (error) console.warn('[voice-usage] release RPC failed (reservation retained):', error.message);
    } catch (e) {
        console.warn('[voice-usage] release threw (reservation retained):', e instanceof Error ? e.message : e);
    }
}
