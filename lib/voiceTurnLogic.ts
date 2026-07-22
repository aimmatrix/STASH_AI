// lib/voiceTurnLogic.ts
// PURE helpers + types for the Solon voice call turn loop.
//
// This module must stay free of react-native / expo / supabase imports so it
// can be unit-tested directly (jest-expo) without loading the native audio
// stack. solonCall.ts re-exports everything here for the screen + existing
// import sites.

import { getVoiceString } from './voice/voiceStrings';
import type { LanguageCode } from '../constants/i18n/languages';

export type ChatTurn = { role: 'user' | 'model'; parts: { text: string }[] };

export type VoiceErrorKind = 'pro' | 'auth' | 'budget' | 'rate' | 'server' | 'mic' | 'transient';
export const VOICE_SERVICE_UNAVAILABLE_MESSAGE =
    'Voice is temporarily unavailable. Try again in a moment.';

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

/** Rolling history window: 24 turns = 12 user/model exchanges. */
export const MAX_HISTORY_TURNS = 24;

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
    maxTurns = MAX_HISTORY_TURNS,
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
    // Mic permission: startListening throws/reports 'Microphone permission
    // denied' when requestPermissionsAsync is refused. iOS only prompts once —
    // retrying can never succeed, so hang up with a pointer to Settings instead
    // of burning the retry budget on a guaranteed failure.
    if (/microphone permission/i.test(raw)) {
        return { kind: 'mic', fatal: true, message: 'Microphone access is off — enable it in Settings to call Solon.' };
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
    // Fail-closed quota / entitlement infrastructure failures are temporary,
    // but deliberately deny access while verification is unavailable. Retry
    // through the call's existing bounded consecutive-error budget; never leak
    // raw service codes or "Unable to verify..." server text into the UI.
    if (
        raw.includes('SERVICE_UNAVAILABLE') ||
        /\b503\b|service unavailable|quota_check_unavailable|rate_limit_unavailable|voice usage check unavailable|unable to verify (?:subscription|free call eligibility|atlas message quota|free action quota)/i.test(raw)
    ) {
        return {
            kind: 'server',
            fatal: false,
            message: VOICE_SERVICE_UNAVAILABLE_MESSAGE,
        };
    }
    return { kind: 'transient', fatal: false, message: 'Connection hiccup — trying again.' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Streaming-playback + UX pure helpers (offline-testable; no native imports).
// These drive the chunked-TTS captions, the orb, haptics, no-speech caps,
// and adaptive endpointing from the screen while staying unit-testable.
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

/** Consecutive no-speech cycles before the "Still there?" prompt / hang-up. */
export const NO_SPEECH_PROMPT_AT = 3;
export const NO_SPEECH_END_AT = 4;

export type NoSpeechAction = 'relisten' | 'prompt' | 'end';

/**
 * Opening line Solon speaks when the call connects. Delegates to the localized
 * voiceStrings table (deterministic for testability).
 */
export function buildGreeting(opts: { language?: LanguageCode | string | null } = {}): string {
    return getVoiceString('greeting', opts.language);
}

/**
 * Given the running count of consecutive no-speech listen cycles (already
 * incremented for the cycle that just fired), decide whether to re-listen,
 * speak the idle prompt, or end the call.
 */
export function nextNoSpeechAction(consecutiveNoSpeech: number): NoSpeechAction {
    if (consecutiveNoSpeech >= NO_SPEECH_END_AT) return 'end';
    if (consecutiveNoSpeech >= NO_SPEECH_PROMPT_AT) return 'prompt';
    return 'relisten';
}

/** User-facing error subtitles classifyVoiceError may produce (English keys). */
const KNOWN_VOICE_ERROR_SUBTITLES = new Set([
    'Solon voice calls are a Pro feature.',
    'Your free call has ended',
    'Session expired — sign out and back in.',
    "Solon's a bit busy — one sec.",
    "Voice isn't configured on the server.",
    VOICE_SERVICE_UNAVAILABLE_MESSAGE,
    'Connection hiccup — trying again.',
    'Microphone access is off — enable it in Settings to call Solon.',
    'Too many consecutive errors. Hanging up.',
]);

/**
 * Map raw server / unknown error text to a safe translated subtitle. Budget
 * messages and known classified copy pass through; everything else becomes the
 * generic connection-hiccup string so the UI never shows opaque server prose.
 */
export function normalizeVoiceErrorSubtitle(message: string | null | undefined): string {
    if (!message?.trim()) return 'Retrying…';
    const m = message.trim();
    if (KNOWN_VOICE_ERROR_SUBTITLES.has(m)) return m;
    if (/daily (voice|read-aloud|transcription|.*limit)/i.test(m)) return m;
    return 'Connection hiccup — trying again.';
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

// ─────────────────────────────────────────────────────────────────────────────
// Speech gate — sustained-speech latch + adaptive ambient-noise floor, with a
// SOFT LATCH fallback for quiet talkers.
//
// The old detector flagged speech on a SINGLE 150ms metering tick above the
// absolute threshold (-50 dB). Two real-world failures:
//   1. A breath / tap / noise spike started a "turn" — the noise clip went to
//      Whisper, which hallucinated words from it ("I didn't speak and it
//      picked up something").
//   2. EVERY above-threshold tick refreshed the silence clock, so steady
//      ambient noise kept pushing the endpoint away ("it listened too long").
// The STRICT gate fixes both: a tick only counts as speech when it clears the
// absolute threshold AND the adaptive ambient floor by SPEECH_FLOOR_MARGIN_DB,
// and speech only LATCHES (hasSpoken) after SPEECH_LATCH_TICKS consecutive
// qualifying ~100ms ticks (~300ms).
//
// SOFT LATCH — a third real-world failure the strict gate alone can't fix: a
// quiet talker in a noisy-ish room clears the absolute threshold but never
// clears floor+SPEECH_FLOOR_MARGIN_DB (their voice sits only a few dB above
// the ambient floor), so the gate never latches and the call sits until the
// no-speech timeout ("I talk and it doesn't send"). The gate tracks a
// cumulative `energyTicks` counter that increments whenever a tick clears the
// absolute threshold AND a NARROWER SPEECH_SOFT_MARGIN_DB above the floor.
// Settled ambient noise sits AT the (adapted) floor — the gap is ~0 and never
// accumulates; a quiet talker sits consistently several dB above it even
// after the floor has tracked them, so their ticks keep accumulating. Once
// energyTicks reaches SPEECH_SOFT_LATCH_TICKS (~600ms) without a strict latch
// having fired, the gate soft-latches: onset fires once, and from then on
// isSpeech relaxes to the narrower soft-margin test (not the bare absolute
// threshold — that would let steady ambient noise masquerade as speech and
// reopen the "listened too long" bug). The floor still freezes while isSpeech
// is true (same rule as strict mode) and keeps adapting while it's false, so
// endpointing in a noisy room still works after a soft latch.
// ─────────────────────────────────────────────────────────────────────────────

/** A tick must clear the ambient floor by this many dB to count as speech. */
export const SPEECH_FLOOR_MARGIN_DB = 10;
/** Consecutive qualifying ~100ms ticks before speech latches (~300ms). */
export const SPEECH_LATCH_TICKS = 3;
/** While quiet, the floor creeps up at most this many dB per tick (~3 dB/s at 100ms ticks). */
export const FLOOR_CREEP_DB_PER_TICK = 0.3;
/**
 * Ticks of sustained near-floor energy (~600ms at 100ms ticks) before the
 * SOFT LATCH fires, even without SPEECH_LATCH_TICKS consecutive STRICT
 * ticks. See the header comment above for the full rationale.
 */
export const SPEECH_SOFT_LATCH_TICKS = 6;
/**
 * Narrower margin used ONLY for soft-latch accounting (and isSpeech once
 * soft-latched) — deliberately smaller than SPEECH_FLOOR_MARGIN_DB so settled
 * ambient noise never accumulates soft-latch energy, while a quiet talker
 * sitting a few dB above the floor does.
 */
export const SPEECH_SOFT_MARGIN_DB = 6;

export interface SpeechGateTick {
    /** This tick qualified as speech (strict pre-latch; soft-margin once soft-latched). */
    isSpeech: boolean;
    /** Fires exactly once, on the tick where speech first latches (strict or soft). */
    onset: boolean;
    /** Speech has latched at some point during this gate's lifetime. */
    latched: boolean;
}

export interface SpeechGate {
    feed(db: number): SpeechGateTick;
    /** Current adaptive ambient floor estimate (for debugging / tests). */
    noiseFloorDb(): number;
    /** True once at least one tick has cleared the soft-margin test (debugging / tests only). */
    sawEnergy(): boolean;
}

/**
 * Create a per-listen speech gate. Feed it each metering tick's dB level.
 *
 * Floor behaviour: initialised to min(firstTickDb, thresholdDb) so a hot start
 * (user already talking) can't deafen the gate. While ticks are QUIET the
 * floor snaps DOWN to the current level instantly but creeps UP slowly
 * (FLOOR_CREEP_DB_PER_TICK), so it tracks rising ambient noise without ever
 * chasing the user's own voice. During a speech run the floor is FROZEN —
 * otherwise a long utterance would drag the floor up under itself and clip
 * the user mid-sentence. Worst case (constant loud ambient that never dips)
 * degrades to the old absolute-threshold behaviour — never worse than before.
 *
 * See the module-level comment above for the SOFT LATCH fallback.
 */
export function createSpeechGate(opts: {
    thresholdDb: number;
    latchTicks?: number;
    floorMarginDb?: number;
    softLatchTicks?: number;
}): SpeechGate {
    const latchTicks = opts.latchTicks ?? SPEECH_LATCH_TICKS;
    const margin = opts.floorMarginDb ?? SPEECH_FLOOR_MARGIN_DB;
    const softLatchTicks = opts.softLatchTicks ?? SPEECH_SOFT_LATCH_TICKS;
    const softMargin = SPEECH_SOFT_MARGIN_DB;

    let floor: number | null = null;
    let run = 0;
    let latched = false;
    let softLatched = false;
    let energyTicks = 0;

    return {
        feed(db: number): SpeechGateTick {
            if (floor == null) floor = Math.min(db, opts.thresholdDb);

            const strictQualifies = db > opts.thresholdDb && db >= floor + margin;
            // Soft-qualifying: clears the absolute threshold AND the narrower
            // soft margin above the floor. Any strict-qualifying tick also
            // satisfies this (margin > softMargin), so energyTicks covers both.
            const softQualifies = db > opts.thresholdDb && db >= floor + softMargin;
            // Soft energy DECAYS on non-qualifying ticks (never below 0) rather
            // than accumulating forever: a fluctuating noisy room (occasional
            // peaks clearing floor+soft-margin between dips) sheds energy in the
            // dips and never reaches the soft latch, while real speech — voiced
            // ~70%+ of ticks at 100ms granularity — accumulates through word
            // gaps easily. Cumulative-without-decay would let 6 scattered
            // ambient peaks anywhere in the listen window soft-latch from pure
            // noise, re-opening the false-pickup bug the strict gate fixed.
            if (softQualifies) energyTicks += 1;
            else energyTicks = Math.max(0, energyTicks - 1);

            // Pre-soft-latch, isSpeech is the STRICT test (unchanged behaviour).
            // Once soft-latched, it relaxes to the narrower soft-margin test —
            // never to the bare absolute threshold, which would let steady
            // ambient noise masquerade as speech again.
            const isSpeech = softLatched ? softQualifies : strictQualifies;

            if (strictQualifies) {
                run += 1;
            } else {
                run = 0;
            }
            // Floor freezes while actively speech (either mode) — otherwise a
            // long/quiet utterance would drag the floor up under itself.
            if (!isSpeech) {
                floor = Math.min(db, floor + FLOOR_CREEP_DB_PER_TICK);
            }

            let onset = false;
            if (!latched && run >= latchTicks) {
                latched = true;
                onset = true;
            } else if (!latched && energyTicks >= softLatchTicks) {
                latched = true;
                softLatched = true;
                onset = true;
            }

            return { isSpeech, onset, latched };
        },
        noiseFloorDb(): number {
            return floor ?? -160;
        },
        sawEnergy(): boolean {
            return energyTicks > 0;
        },
    };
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

/** Pro gate or daily voice budget exhaustion — offer an upgrade path in-call. */
export function isUpgradeVoiceErrorKind(kind: VoiceErrorKind): boolean {
    return kind === 'pro' || kind === 'budget';
}

/** Prevent a recovery upgrade and post-call value pitch from stacking. */
export function shouldOfferVoiceValueMomentPaywall(args: {
    isFreeCall: boolean;
    turnCount: number;
    recoveryUpgradeOffered: boolean;
}): boolean {
    return args.isFreeCall && args.turnCount >= 1 && !args.recoveryUpgradeOffered;
}

export interface VoiceFatalRecoveryCopy {
    title: string;
    body: string;
}

/** User-facing copy for the in-call fatal recovery panel (no native Alert). */
export function voiceFatalRecoveryCopy(
    kind: VoiceErrorKind | null,
    message: string,
): VoiceFatalRecoveryCopy {
    const m = message.trim();
    switch (kind) {
        case 'pro':
            return {
                title: 'Solon voice is a Pro feature',
                body: m || 'Solon voice calls are a Pro feature.',
            };
        case 'budget':
            return {
                title: 'Daily voice limit reached',
                body: m || 'You have used your voice budget for today. Upgrade to Pro for more, or try again tomorrow.',
            };
        case 'auth':
            return {
                title: 'Session expired',
                body: m || 'Session expired — sign out and back in.',
            };
        case 'mic':
            return {
                title: 'Microphone access needed',
                body: m || 'Microphone access is off — enable it in Settings to call Solon.',
            };
        case 'server':
            return {
                title: 'Voice unavailable',
                body: m || "Voice isn't configured on the server.",
            };
        default:
            return {
                title: 'Call ended',
                body: m || 'Too many consecutive errors. Hanging up.',
            };
    }
}

export interface VoiceAccessibilityInput {
    state: VoiceCallState;
    muted: boolean;
    prevState: VoiceCallState | null;
    /** Fatal recovery is announced by the recovery panel's single live region. */
    fatalEnded?: boolean;
    /** Prior announced label — suppress duplicate announcements. */
    prevAnnouncement?: string | null;
}

/**
 * Screen-reader announcement for meaningful Solon call state changes.
 * Skips silent re-listen loops, duplicate labels, and repeated transient retries.
 */
export function buildVoiceAccessibilityAnnouncement(input: VoiceAccessibilityInput): string | null {
    const {
        state,
        muted,
        prevState,
        fatalEnded = false,
        prevAnnouncement = null,
    } = input;

    if (fatalEnded) return null;

    if (muted && state !== 'speaking') {
        const label = 'Muted';
        return label === prevAnnouncement ? null : label;
    }

    if (state === 'error') {
        // Transient retry — announce once per error spell, not every backoff tick.
        if (prevState === 'error') return null;
        return 'Connection issue. Retrying.';
    }

    let label = '';
    if (state === 'listening') label = 'Listening. Go ahead.';
    else if (state === 'processing') label = 'Thinking.';
    else if (state === 'speaking') label = 'Solon is speaking.';
    else if (state === 'connecting') label = 'Connecting.';
    else return null;

    if (!label || label === prevAnnouncement) return null;
    // Suppress listening→listening style no-ops (shouldn't happen, but safe).
    if (state === prevState) return null;
    return label;
}
