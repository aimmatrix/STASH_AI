// Daily voice usage caps for STT/TTS edge proxies (server-side abuse guard).
// Applies to Pro AND free users. Reads fail-closed (503) so a DB outage cannot
// be abused to bypass caps; writes stay best-effort post-success.

import { type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AuthError } from './auth.ts';

export const DAILY_STT_MS_CAP = 60 * 60 * 1000; // 60 minutes
export const DAILY_TTS_CHARS_CAP = 40_000;

function todayUtc(): string {
    return new Date().toISOString().slice(0, 10);
}

type UsageRow = { stt_ms: number | null; tts_chars: number | null };

async function fetchTodayUsage(
    serviceClient: SupabaseClient,
    userId: string,
): Promise<UsageRow | null> {
    const day = todayUtc();
    const { data, error } = await serviceClient
        .from('voice_usage')
        .select('stt_ms, tts_chars')
        .eq('user_id', userId)
        .eq('day', day)
        .maybeSingle();
    if (error) {
        console.warn('[voice-usage] fetch failed (fail-closed):', error.message);
        throw new AuthError(503, 'Voice usage check unavailable');
    }
    return data as UsageRow | null;
}

/** Reject with 429 when the request would exceed the daily cap. Fail-closed on read errors. */
export async function assertVoiceUsageAllowed(
    serviceClient: SupabaseClient,
    userId: string,
    delta: { sttMs?: number; ttsChars?: number },
): Promise<void> {
    const row = await fetchTodayUsage(serviceClient, userId);
    const currentStt = Number(row?.stt_ms ?? 0);
    const currentTts = Number(row?.tts_chars ?? 0);
    const sttDelta = delta.sttMs ?? 0;
    const ttsDelta = delta.ttsChars ?? 0;

    if (sttDelta > 0 && currentStt + sttDelta > DAILY_STT_MS_CAP) {
        throw new AuthError(429, 'Daily voice STT limit reached');
    }
    if (ttsDelta > 0 && currentTts + ttsDelta > DAILY_TTS_CHARS_CAP) {
        throw new AuthError(429, 'Daily voice TTS limit reached');
    }
}

/** Best-effort increment after a successful proxy call. Never throws. */
export async function recordVoiceUsage(
    serviceClient: SupabaseClient,
    userId: string,
    delta: { sttMs?: number; ttsChars?: number },
): Promise<void> {
    const sttMs = delta.sttMs ?? 0;
    const ttsChars = delta.ttsChars ?? 0;
    if (sttMs <= 0 && ttsChars <= 0) return;

    const day = todayUtc();
    try {
        const { data: existing } = await serviceClient
            .from('voice_usage')
            .select('stt_ms, tts_chars')
            .eq('user_id', userId)
            .eq('day', day)
            .maybeSingle();

        if (existing) {
            const { error } = await serviceClient
                .from('voice_usage')
                .update({
                    stt_ms: Number(existing.stt_ms ?? 0) + sttMs,
                    tts_chars: Number(existing.tts_chars ?? 0) + ttsChars,
                })
                .eq('user_id', userId)
                .eq('day', day);
            if (error) console.warn('[voice-usage] update failed (failing open):', error.message);
            return;
        }

        const { error } = await serviceClient
            .from('voice_usage')
            .insert({
                user_id: userId,
                day,
                stt_ms: sttMs,
                tts_chars: ttsChars,
            });
        if (error) console.warn('[voice-usage] insert failed (failing open):', error.message);
    } catch (e) {
        console.warn('[voice-usage] record threw (failing open):', e instanceof Error ? e.message : e);
    }
}
