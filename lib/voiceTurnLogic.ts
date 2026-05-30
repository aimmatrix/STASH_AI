// lib/voiceTurnLogic.ts
// PURE helpers + types for the Solon voice call turn loop.
//
// This module must stay free of react-native / expo / supabase imports so it
// can be unit-tested directly (jest-expo) without loading the native audio
// stack. solonCall.ts re-exports everything here for the screen + existing
// import sites.

export type ChatTurn = { role: 'user' | 'model'; parts: { text: string }[] };

export type VoiceErrorKind = 'pro' | 'auth' | 'budget' | 'rate' | 'server' | 'transient';

/**
 * True when the transcript carries no real content: null/undefined, empty,
 * whitespace-only, or punctuation-only (no letters or digits). Whisper
 * sometimes returns stray punctuation ("." / "?") for silence or breath, and
 * those should re-listen rather than waste a model turn.
 */
export function isBlankTranscript(t: string | null | undefined): boolean {
    if (t == null) return true;
    if (t.trim().length === 0) return true;
    // No letters (any script) and no digits → punctuation/symbol only.
    return !/[\p{L}\p{N}]/u.test(t);
}

/**
 * Returns a NEW history array with `{ role, parts: [{ text }] }` appended, then
 * trimmed to the LAST `maxTurns` items. If trimming leaves a leading 'model'
 * turn, leading 'model' turns are dropped so the result starts with a 'user'
 * turn (Gemini requires conversation history to begin with a user turn).
 * Never mutates the input array.
 */
export function appendTurn(
    history: ChatTurn[],
    role: 'user' | 'model',
    text: string,
    maxTurns = 12,
): ChatTurn[] {
    const next: ChatTurn[] = [...history, { role, parts: [{ text }] }];

    // Keep only the last maxTurns items.
    const trimmed = maxTurns > 0 ? next.slice(-maxTurns) : [];

    // Drop any leading 'model' turns so history starts with 'user'.
    let start = 0;
    while (start < trimmed.length && trimmed[start]!.role === 'model') {
        start += 1;
    }
    return start === 0 ? trimmed : trimmed.slice(start);
}

/**
 * Maps a thrown error to a UI-actionable classification. The thrown messages
 * come from getAtlasResponse (gemini_v2 mapProxyHttpError: 'PRO_REQUIRED',
 * 'AUTH_ERROR', 'RATE_LIMIT', 'SERVER_CONFIG'), from the swallowed-error
 * sentinels runVoiceTurn re-throws for the brain path, and from whisper-stt /
 * tts-stream:
 *   - Pro gate: requireProUser throws 'Pro subscription required' (HTTP 402),
 *     re-thrown verbatim by transcribeAudioWithWhisper / playVoiceTts.
 *   - Auth gate: whisper.ts / tts.ts throw 'Sign in required …' when there is
 *     no signed-in user.
 *   - Budget guards: "Daily voice/read-aloud/transcription … limit reached".
 *
 * `fatal: true` means hang up the call; `fatal: false` means retry the turn.
 */
export function classifyVoiceError(err: unknown): {
    kind: VoiceErrorKind;
    fatal: boolean;
    message: string;
} {
    const raw =
        err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : String((err as { message?: unknown })?.message ?? err ?? '');

    // Pro gate: the brain path throws 'PRO_REQUIRED'; the STT/TTS gate
    // (requireProUser → whisper-stt / tts-stream) throws 'Pro subscription
    // required'. Both mean the same thing for voice.
    if (/PRO_REQUIRED/.test(raw) || /pro subscription required/i.test(raw)) {
        return { kind: 'pro', fatal: true, message: 'Solon voice calls are a Pro feature.' };
    }
    // Auth gate: the brain path throws 'AUTH_ERROR'; whisper.ts / tts.ts throw
    // 'Sign in required …' for an expired/absent session. Hang up cleanly
    // rather than retrying a turn that can never succeed.
    if (raw.includes('AUTH_ERROR') || /sign in required/i.test(raw)) {
        return { kind: 'auth', fatal: true, message: 'Session expired — sign out and back in.' };
    }
    // Daily budget guards (STT / TTS) — keep the original, user-facing message.
    if (/daily (voice|read-aloud|transcription|.*limit)/i.test(raw)) {
        return { kind: 'budget', fatal: true, message: raw };
    }
    if (raw.includes('RATE_LIMIT') || raw.includes('429')) {
        return { kind: 'rate', fatal: false, message: "Solon's a bit busy — one sec." };
    }
    if (raw.includes('SERVER_CONFIG')) {
        return { kind: 'server', fatal: true, message: "Voice isn't configured on the server." };
    }
    return { kind: 'transient', fatal: false, message: 'Connection hiccup — trying again.' };
}
