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
 * The call's lifecycle states. Single source of truth — solonCall.ts aliases
 * its `CallState` to this so the pure helpers below (mapStateToHaptic) and the
 * screen never drift.
 */
export type VoiceCallState = 'idle' | 'connecting' | 'listening' | 'processing' | 'speaking' | 'error';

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

// ─────────────────────────────────────────────────────────────────────────────
// Streaming-playback + UX pure helpers (offline-testable; no native imports).
// These drive the chunked-TTS captions, the orb, haptics, the spoken greeting
// and adaptive endpointing, all from the screen, while staying unit-testable.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Append a freshly-revealed caption sentence to the running revealed text as
 * each TTS chunk begins to play (the "karaoke" reveal). Joins with a single
 * space and trims; appending an empty/whitespace sentence is a no-op so a stray
 * onChunkStart can't corrupt the caption.
 */
export function appendRevealedChunk(prev: string, sentence: string): string {
    const add = sentence.trim();
    if (!add) return prev.trim();
    return prev ? `${prev.trim()} ${add}` : add;
}

/**
 * Energy (0..1) for the orb WHILE Solon is speaking. expo-av exposes no playback
 * amplitude, so we synthesize a gentle speech-cadence oscillation around a mid
 * level and add a transient "kick" each time a new chunk starts — so the orb
 * visibly pulses per sentence instead of sitting at a dead constant.
 *
 * @param phase     a monotonically increasing radian phase (e.g. elapsed * speed)
 * @param chunkPulse 0..1 decaying impulse set to 1 on each onChunkStart
 */
export function speakingEnvelope(phase: number, chunkPulse = 0): number {
    const base = 0.5;
    const swing = 0.12 * Math.sin(phase);              // ~0.38..0.62 idle speech hum
    const kick = 0.3 * Math.max(0, Math.min(1, chunkPulse)); // up to +0.30 on a new sentence
    return Math.max(0, Math.min(1, base + swing + kick));
}

/**
 * A short, warm one-liner Solon SPEAKS first so the call doesn't open on dead
 * air. Deterministic (no randomness) for testability; personalised by name when
 * we have one.
 */
export function buildGreeting(opts: { userName?: string | null } = {}): string {
    const name = (opts.userName ?? '').trim();
    return name
        ? `Hey ${name}, it's Solon. What's on your mind?`
        : `Hey, it's Solon. What's on your mind?`;
}

/**
 * Decide whether a state transition deserves a haptic cue. Only GENUINE turn
 * boundaries buzz: entering `speaking` (Solon replying) and entering `listening`
 * (your turn). Silent re-listen loops (listening→listening) produce no
 * transition, error-retry re-listens (error→listening) are suppressed, and
 * transitions into `error`/`connecting`/`processing` never buzz.
 */
export function mapStateToHaptic(
    prev: VoiceCallState | null,
    next: VoiceCallState,
): 'turn' | 'reply' | null {
    if (next === 'speaking' && prev !== 'speaking') return 'reply';
    if (next === 'listening' && prev !== 'listening' && prev !== 'error') return 'turn';
    return null;
}

/**
 * On UNMUTE, should we immediately grab the mic and resume listening? "Mute" is
 * mic-only — Solon keeps talking through a mute — so we must NOT start a fresh
 * listen while he is still speaking (the playback-end re-listen resumes once he
 * finishes), nor while a turn is still being set up.
 *
 *   - playbackActive (Solon still talking) → false (re-listen will resume).
 *   - processing / connecting               → false (turn/setup in flight).
 *   - listening / speaking-but-finished / error / idle → true (take the mic now).
 */
export function shouldResumeListeningOnUnmute(
    state: VoiceCallState,
    playbackActive: boolean,
): boolean {
    if (playbackActive) return false;
    return state !== 'processing' && state !== 'connecting';
}

/** Floor below which we never auto-endpoint, mirroring MIN_RECORDING_MS. */
export const ENDPOINT_MIN_MS = 800;
/** Trailing-silence hold for a short utterance (Whisper benefits from context). */
export const ENDPOINT_HOLD_SHORT_MS = 900;
/** Trailing-silence hold once the utterance already has heft. */
export const ENDPOINT_HOLD_LONG_MS = 480;
/** An utterance at/over this length is "long" and can endpoint on a shorter hold. */
export const ENDPOINT_LONG_UTTERANCE_MS = 1500;

/**
 * Adaptive endpointing: should we stop recording now? Replaces the fixed 900ms
 * trailing-silence wait that was paid as dead air on EVERY turn. Once the user
 * has clearly said something substantial (utterance ≥ 1.5s) or ended on a strong
 * falling edge, a much shorter hold (~480ms) is enough — shaving ~350-450ms off
 * most turns. Very short utterances keep the full 900ms so a brief "yes" isn't
 * clipped and Whisper still gets trailing context. Never endpoints before the
 * MIN floor.
 */
export function shouldEndpoint(args: {
    elapsedMs: number;
    msSinceLastSpeech: number;
    hadSpeech: boolean;
    utteranceLenMs: number;
    recentPeakDb?: number;
}): boolean {
    if (!args.hadSpeech) return false;
    if (args.elapsedMs < ENDPOINT_MIN_MS) return false;

    const isLong = args.utteranceLenMs >= ENDPOINT_LONG_UTTERANCE_MS;
    // A clearly-voiced utterance (loud peak) that has now gone quiet is a strong
    // falling edge — safe to endpoint a touch sooner even if not yet "long".
    const strongFallingEdge = (args.recentPeakDb ?? -160) > -35 && args.elapsedMs >= 1100;

    const hold = isLong || strongFallingEdge ? ENDPOINT_HOLD_LONG_MS : ENDPOINT_HOLD_SHORT_MS;
    return args.msSinceLastSpeech >= hold;
}

/**
 * gemini_v2's getAtlasResponse (lib/gemini_v2.ts:924-945) SWALLOWS brain-side
 * failures and RETURNS one of a small set of FIXED fallback sentences instead of
 * throwing. For text chat that's fine; for a voice turn it would mean Solon
 * SPEAKS the error and the call carries on — fail-fast (pro/auth/server) and
 * retry-on-rate would never fire.
 *
 * gemini_v2.ts is DO-NOT-MODIFY, so we mirror those sentences and re-throw the
 * matching sentinel; classifyVoiceError then decides fatal-vs-retry exactly as
 * if getAtlasResponse had thrown.
 *
 * IMPORTANT: WHOLE-STRING equality, not substring. The previous matcher used
 * loose substrings ("upgrade to pro", "something went wrong", "session has
 * expired") and mis-fired on LEGITIMATE finance answers — e.g. "you could
 * upgrade to Pro to unlock more pots" or "something went wrong with that
 * transfer" — HANGING UP the call mid-conversation. Exact-match removes those
 * false positives; if gemini_v2's copy drifts we simply stop detecting (Solon
 * speaks the line) — strictly safer than a false hang-up.
 *
 * Sentences are VERBATIM from gemini_v2.ts:928-944 (the dash is U+2014). Keep in
 * sync if that catch block changes.
 */
const BRAIN_FALLBACKS: readonly { sentence: string; sentinel: string }[] = [
    { sentence: 'My circuits are running hot — rate limit hit. Give me a moment.', sentinel: 'RATE_LIMIT' },
    { sentence: "You've used your 5 free Atlas messages. Your count resets 24 hours after your first message — or upgrade to Pro for unlimited chat.", sentinel: 'PRO_REQUIRED' },
    { sentence: 'Your session has expired. Please sign out and sign back in.', sentinel: 'AUTH_ERROR' },
    { sentence: 'AI service is not configured on the server. Please contact support.', sentinel: 'SERVER_CONFIG' },
    { sentence: "Can't reach Atlas right now — check your connection and try again.", sentinel: 'TRANSIENT' },
    { sentence: 'Something went wrong on my end. Try asking again!', sentinel: 'TRANSIENT' },
];

export function detectSwallowedBrainError(reply: string): string | null {
    const r = reply.trim();
    for (const { sentence, sentinel } of BRAIN_FALLBACKS) {
        if (r === sentence) return sentinel;
    }
    return null;
}
