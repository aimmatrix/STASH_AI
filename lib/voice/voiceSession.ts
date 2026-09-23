// lib/voice/voiceSession.ts
// Who is speaking, for the voice pipeline (STT + TTS), read from the LOCAL
// session instead of the network.
//
// whisper.ts and tts.ts used to call supabase.auth.getUser() on every turn: a
// network round trip (0.1–0.4 s, twice per turn) that resolves user:null on any
// fetch failure. The null became "Sign in required", classifyVoiceError made
// that a FATAL auth error, and one network blip hung the call up with
// "Session expired — sign out and back in."
//
// getSession() reads the stored session and only touches the network when the
// token is inside supabase-js's refresh margin; the session it returns is valid
// for at least that margin, so it is also the bearer the edge function checks.

import { supabase } from '../supabase';
import { classifySessionRead, type VoiceSessionState } from '../voiceTurnLogic';

/** Same ceiling lib/functionAuth.ts puts on getSession/refreshSession. */
const VOICE_AUTH_TIMEOUT_MS = 10_000;

/**
 * Thrown when the session read failed for a reason that says nothing about the
 * user being signed out (timeout, network). Deliberately free of "sign in" /
 * AUTH_ERROR wording, so classifyVoiceError treats it as a transient retry (the
 * call shows its translated "Connection hiccup" line), and it names the network
 * so push-to-talk's resolveVoiceUiError maps it to the translated network copy
 * instead of showing this English text.
 */
export const VOICE_SESSION_TRANSIENT_MESSAGE = 'Network hiccup while checking your voice session. Trying again.';

export interface VoiceIdentity {
    userId: string;
    /** Bearer headers for the voice edge functions (whisper-stt / tts-stream). */
    headers: Record<string, string>;
}

function withTimeout<T>(promise: PromiseLike<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
        Promise.resolve(promise),
        new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('voice session read timed out')), ms);
        }),
    ]).finally(() => {
        if (timer) clearTimeout(timer);
    });
}

/**
 * The signed-in user's id and bearer header for one voice request.
 *
 * Throws `signedOutMessage` (which must match /sign in required/i so the call
 * hangs up cleanly) ONLY when the device has no usable session. Any other
 * failure throws VOICE_SESSION_TRANSIENT_MESSAGE, which retries the turn.
 */
export async function getVoiceIdentity(signedOutMessage: string): Promise<VoiceIdentity> {
    let read: Awaited<ReturnType<typeof supabase.auth.getSession>>;
    try {
        read = await withTimeout(supabase.auth.getSession(), VOICE_AUTH_TIMEOUT_MS);
    } catch {
        throw new Error(VOICE_SESSION_TRANSIENT_MESSAGE);
    }
    const session = read.data?.session ?? null;
    const state = classifySessionRead({ hasSession: !!session, error: read.error });
    if (state === 'signed_out') throw new Error(signedOutMessage);
    const userId = session?.user?.id;
    const token = session?.access_token;
    if (state !== 'signed_in' || !userId || !token) {
        throw new Error(VOICE_SESSION_TRANSIENT_MESSAGE);
    }
    return { userId, headers: { Authorization: `Bearer ${token}` } };
}

/**
 * Called when a voice error was classified as auth (a 401, AUTH_ERROR from the
 * brain's token helper, or "Sign in required"). Forces a refresh, which is the
 * only definitive test: a revoked/expired refresh token is rejected by the auth
 * server (and supabase-js then drops the session), while a working one hands
 * back a fresh token the retried turn will use. A network failure or timeout
 * here returns 'unknown', which keeps the call alive.
 */
export async function probeVoiceSession(): Promise<VoiceSessionState> {
    try {
        const res = await withTimeout(supabase.auth.refreshSession(), VOICE_AUTH_TIMEOUT_MS);
        return classifySessionRead({ hasSession: !!res.data?.session, error: res.error });
    } catch {
        return 'unknown';
    }
}
