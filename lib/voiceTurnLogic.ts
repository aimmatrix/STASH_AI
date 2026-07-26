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

/**
 * Consecutive no-speech cycles before the "Still there?" prompt / hang-up.
 *
 * Previously 3/4 against a 6.5s listen timeout — ~26s of a user sitting in
 * silence while the orb kept saying "Listening" ("it kept listening after I
 * went quiet"). Now 2/3 against a 5s timeout (~15s total), which still gives a
 * slow starter two full windows before Solon checks in.
 */
export const NO_SPEECH_PROMPT_AT = 2;
export const NO_SPEECH_END_AT = 3;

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
    /**
     * True when the latch came ONLY from the soft path (no strict 3-tick run
     * ever fired). Soft-only latches are the weakest evidence that a human
     * actually spoke — a marginal one is the classic precursor to Whisper
     * hallucinating words out of near-silence — so the STT guard
     * (looksLikeSilenceHallucination) treats them with more suspicion.
     */
    softLatchedOnly(): boolean;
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
        softLatchedOnly(): boolean {
            return softLatched;
        },
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Silence-hallucination guard — "I didn't say anything and it picked up a voice".
//
// The speech gate above stops NOISE from starting a turn, but it cannot stop
// Whisper from inventing words once a clip HAS been sent. Whisper (all sizes,
// including large-v3-turbo) is known to emit a small set of stock phrases when
// fed near-silence — "Thank you.", "Thanks for watching!", subtitle credits,
// a bare "You" — because those sequences are over-represented in its training
// data. isBlankTranscript only catches empty/punctuation-only text, so a
// hallucinated "Thank you." sailed straight through to the brain and Solon
// answered a question the user never asked.
//
// This guard rejects a transcript using TWO independent signals:
//
//   1. WHISPER'S OWN CONFIDENCE (preferred). With response_format=verbose_json
//      the server returns no_speech_prob + avg_logprob. The canonical Whisper
//      silence rule — no_speech_prob > 0.6 AND avg_logprob < -1 — is very
//      precise; a very high no_speech_prob alone is decisive too.
//   2. ACOUSTIC EVIDENCE + STOCK PHRASE (fallback, and belt-and-braces when the
//      confidence fields are absent). A SHORT transcript that exactly matches a
//      known hallucination, recorded over a clip whose speech barely rose above
//      the ambient floor, is rejected.
//
// Deliberately conservative: a stock phrase recorded with STRONG acoustics is
// kept (the user really did say "thank you"), and a long transcript is never
// rejected on the phrase rule however weak the audio. Dropping a real utterance
// is worse than answering one bogus one.
// ─────────────────────────────────────────────────────────────────────────────

/** Whisper's own silence call: canonical no_speech_prob / avg_logprob pairing. */
export const NO_SPEECH_PROB_STRONG = 0.6;
export const AVG_LOGPROB_SILENCE = -1;
/** A no_speech_prob at/above this is decisive on its own. */
export const NO_SPEECH_PROB_DECISIVE = 0.9;
/** Speech must clear the ambient floor by this much to count as solid evidence. */
export const MIN_SPEECH_SNR_DB = 12;
/** Utterances shorter than this are too brief to trust a stock phrase from. */
export const MIN_TRUSTED_SPEECH_MS = 320;
/** A soft-only latch needs a wider margin before a stock phrase is believed. */
export const SOFT_LATCH_SNR_DB = 16;
/** Stock-phrase rejection only applies to transcripts this short (in words). */
export const MAX_HALLUCINATION_WORDS = 6;

/**
 * Phrases Whisper emits when handed silence or room noise, across the languages
 * Stash supports (en, ar, de, fr, es, it, nl, tr). Matched against the
 * normalized transcript (lowercased, punctuation stripped) as a WHOLE STRING,
 * and only for short transcripts — so a genuine sentence that happens to
 * contain "thank you" is never touched.
 */
const SILENCE_HALLUCINATIONS: readonly string[] = [
    // English — by far the most common offenders.
    'thank you', 'thank you very much', 'thanks', 'thanks for watching',
    'thank you for watching', 'thanks for watching this video',
    'you', 'yeah', 'yes', 'okay', 'ok', 'oh', 'uh', 'um', 'hmm', 'mm', 'mhm',
    'bye', 'bye bye', 'goodbye', 'hello', 'hi', 'so', 'and', 'the', 'well',
    'music', 'silence', 'applause', 'the end', 'please subscribe',
    'subscribe to my channel', 'like and subscribe', 'see you next time',
    'im sorry', 'i dont know', 'wow', 'right', 'yep', 'nope',
    // Subtitle/credit spam — Whisper picked these up from caption corpora.
    'subtitles by the amaraorg community', 'subtitles by amaraorg',
    'translated by', 'transcription by', 'subtitling by',
    // German
    'danke', 'vielen dank', 'dankeschon', 'danke schon', 'tschuss', 'ja', 'nein',
    'untertitel im auftrag des zdf', 'untertitelung im auftrag des zdf',
    // French
    'merci', 'merci beaucoup', 'au revoir', 'oui', 'non', 'sous titres',
    // Spanish
    'gracias', 'muchas gracias', 'adios', 'si', 'no', 'subtitulos',
    'suscribete', 'suscribete al canal',
    // Italian
    'grazie', 'grazie mille', 'ciao', 'arrivederci', 'sottotitoli',
    // Dutch
    'bedankt', 'dank je', 'dank u', 'dank u wel', 'doei', 'tot ziens',
    'ondertiteling', 'ondertitels',
    // Turkish
    'tesekkurler', 'tesekkur ederim', 'sagol', 'hosca kal', 'evet', 'hayir',
    'altyazi', 'altyazilar',
    // Arabic
    'شكرا', 'شكرا لك', 'شكرا جزيلا', 'نعم', 'لا', 'مرحبا', 'وداعا',
];

const SILENCE_HALLUCINATION_SET = new Set(SILENCE_HALLUCINATIONS);

/**
 * Substring markers of caption-corpus bleed. Unlike the exact list these match
 * ANYWHERE in a short transcript, because Whisper wraps them in varying filler
 * ("Subtitles by the Amara.org community" vs "Amara.org subtitles").
 */
const CAPTION_SPAM_MARKERS: readonly string[] = [
    'amara', 'subscribe to', 'subtitles by', 'ondertiteling door',
    'untertitel', 'sous titrage', 'subtitulado por',
];

/**
 * Letters that carry no combining mark to strip, so NFD leaves them alone.
 * Turkish dotless ı is the one that actually bites us here ("teşekkürler"),
 * but the rest are cheap insurance against transcripts in neighbouring scripts.
 */
const SPECIAL_LETTER_FOLD: Record<string, string> = {
    'ı': 'i', 'ł': 'l', 'ø': 'o', 'æ': 'ae', 'œ': 'oe', 'ß': 'ss', 'đ': 'd', 'ð': 'd', 'þ': 'th',
};

/**
 * Normalize for phrase matching: lowercase, fold diacritics, drop punctuation,
 * collapse whitespace. Folding matters — Whisper returns properly accented text
 * ("Teşekkürler", "Dankeschön"), so an unfolded comparison silently misses every
 * non-English hallucination. Decomposing to NFD and stripping combining marks
 * also removes Arabic harakat, which are optional in the languages we support.
 *
 * The phrase/affirmative tables above are written in this same folded, ASCII-ish
 * form — keep them that way or entries will never match.
 */
function normalizeForHallucinationMatch(text: string): string {
    let s = text.toLowerCase();
    try {
        s = s.normalize('NFD');
    } catch {
        // Very old Hermes without full Unicode normalize — the explicit fold
        // below still covers the letters that matter most.
    }
    return s
        .replace(/\p{M}+/gu, '')
        .replace(/[ıłøæœßđðþ]/g, (c) => SPECIAL_LETTER_FOLD[c] ?? c)
        // Apostrophes are DELETED, not spaced: a contraction is one word, so
        // "I'm good" → "im good" and "d'accord" → "daccord", matching how the
        // tables above are written. Spacing them instead would make every
        // apostrophe entry unreachable. Other punctuation (hyphens included)
        // becomes a space, so "sous-titres" → "sous titres".
        .replace(/['’‘ʼ`´]/g, '')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Acoustic + model-confidence evidence for one recorded clip. */
export interface SpeechEvidence {
    /** Loudest QUALIFIED speech tick in the clip, dB (-160 when none). */
    peakDb: number;
    /** Adaptive ambient floor when the listen ended, dB. */
    floorDb: number;
    /** Span from first to last qualified speech tick, ms. */
    speechMs: number;
    /** True when only the soft latch fired (see SpeechGate.softLatchedOnly). */
    softLatchOnly: boolean;
    /**
     * The user committed this clip with the Send button. An explicit send is
     * never rejected on acoustic grounds — it carries no latch timestamps, which
     * would otherwise look like weak audio.
     */
    manualSend?: boolean;
    /** Whisper's silence probability, when the server reported it. */
    noSpeechProb?: number | null;
    /** Whisper's mean token log-probability, when the server reported it. */
    avgLogprob?: number | null;
}

/**
 * Should this transcript be discarded as a hallucination over silence?
 *
 * Returns true only when the evidence is genuinely poor — see the module comment
 * above for the two independent signals and why each is deliberately narrow.
 * Callers treat a true result exactly like "no speech detected": drop the turn,
 * count it toward the still-there / auto-end tally, and re-listen. Never counts
 * as a call error.
 */
export function looksLikeSilenceHallucination(
    transcript: string,
    evidence: SpeechEvidence,
): boolean {
    if (isBlankTranscript(transcript)) return true;

    const { noSpeechProb, avgLogprob } = evidence;

    // ── Signal 1: Whisper's own confidence ──────────────────────────────────
    if (typeof noSpeechProb === 'number') {
        if (noSpeechProb >= NO_SPEECH_PROB_DECISIVE) return true;
        if (
            noSpeechProb > NO_SPEECH_PROB_STRONG &&
            typeof avgLogprob === 'number' &&
            avgLogprob < AVG_LOGPROB_SILENCE
        ) {
            return true;
        }
    }

    // ── Signal 2: stock phrase over weak audio ──────────────────────────────
    const normalized = normalizeForHallucinationMatch(transcript);
    if (!normalized) return true;

    // An explicit Send is the user's own commitment — trust it. (Signal 1 above
    // still applies: if Whisper itself is sure the clip held no speech, there is
    // nothing to send on regardless of which button finalized it.)
    if (evidence.manualSend === true) return false;

    const wordCount = normalized.split(' ').length;
    if (wordCount > MAX_HALLUCINATION_WORDS) return false;

    const isStockPhrase =
        SILENCE_HALLUCINATION_SET.has(normalized) ||
        CAPTION_SPAM_MARKERS.some((marker) => normalized.includes(marker));
    if (!isStockPhrase) return false;

    // Signal-to-noise over the adaptive ambient floor is the honest measure of
    // "did a human actually project into the mic".
    const snrDb = evidence.peakDb - evidence.floorDb;
    const weakAudio =
        snrDb < MIN_SPEECH_SNR_DB ||
        evidence.speechMs < MIN_TRUSTED_SPEECH_MS ||
        (evidence.softLatchOnly && snrDb < SOFT_LATCH_SNR_DB);

    return weakAudio;
}

// ─────────────────────────────────────────────────────────────────────────────
// Yes/no detection for the "want other recommendations?" offer.
//
// When Solon flags a purchase as over-budget he now ASKS before searching
// ("want me to look at cheaper options?") instead of searching unprompted. The
// user's next utterance decides. Matching a plain yes/no locally lets the
// answer skip a whole brain round trip — the search starts the instant they say
// "yes" — while anything ambiguous falls through to the normal brain turn,
// which has the full history and handles it conversationally.
// ─────────────────────────────────────────────────────────────────────────────

/** Bare affirmations across the supported languages, plus common English carriers. */
const AFFIRMATIVES: readonly string[] = [
    'yes', 'yes please', 'yeah', 'yeah please', 'yep', 'yup', 'sure',
    'sure thing', 'ok', 'okay', 'okay please', 'please', 'please do', 'go on',
    'go ahead', 'do it', 'yes do it', 'definitely', 'absolutely', 'of course',
    'why not', 'that would be great', 'that would be good', 'sounds good',
    'alright', 'all right', 'i would', 'id like that', 'yes id like that',
    'show me', 'lets see', 'lets do it', 'find me some', 'yes find some',
    // de / fr / es / it / nl / tr / ar. A bare "please" is a yes in every one of
    // these — it is the most natural answer to "want me to find cheaper options?"
    'ja', 'ja bitte', 'ja gerne', 'gerne', 'klar', 'naturlich', 'bitte',
    'oui', 'oui merci', 'oui sil te plait', 'sil te plait', 'sil vous plait',
    'bien sur', 'daccord', 'vas y',
    'si', 'si por favor', 'claro', 'claro que si', 'vale', 'por favor',
    'si grazie', 'certo', 'va bene', 'volentieri', 'per favore',
    'graag', 'ja graag', 'jawel', 'zeker', 'prima', 'doe maar', 'alsjeblieft',
    'evet', 'evet lutfen', 'lutfen', 'tabii', 'tabii ki', 'olur', 'peki',
    'نعم', 'نعم شكرا', 'اجل', 'بالتاكيد', 'حسنا', 'من فضلك',
];

/** Bare refusals — used to clear the offer without spending a brain turn. */
const NEGATIVES: readonly string[] = [
    'no', 'no thanks', 'no thank you', 'nope', 'nah', 'not now', 'not really',
    'im good', 'im fine', 'its fine', 'thats fine', 'dont worry', 'leave it',
    'forget it', 'maybe later', 'not right now', 'no im good',
    'nein', 'nein danke', 'schon gut', 'lass es',
    'non', 'non merci', 'ca va', 'laisse tomber',
    'no gracias', 'esta bien', 'dejalo',
    'no grazie', 'va bene cosi', 'lascia stare',
    'nee', 'nee bedankt', 'laat maar', 'is goed zo',
    'hayir', 'hayir tesekkurler', 'gerek yok', 'birak',
    'لا', 'لا شكرا', 'لا حاجة',
];

const AFFIRMATIVE_SET = new Set(AFFIRMATIVES);
const NEGATIVE_SET = new Set(NEGATIVES);

/**
 * A clear, unqualified YES to the pending recommendations offer.
 *
 * WHOLE-STRING match on the normalized transcript, and only for short replies:
 * "yes" is a yes, but "yes but I still want the expensive ones" is a
 * conversation Solon's brain should handle, not a search trigger. Negatives are
 * checked first so "no thanks" can never be read as the "thanks" affirmation.
 */
export function isAffirmativeReply(transcript: string): boolean {
    const normalized = normalizeForHallucinationMatch(transcript);
    if (!normalized) return false;
    if (normalized.split(' ').length > 5) return false;
    if (NEGATIVE_SET.has(normalized)) return false;
    return AFFIRMATIVE_SET.has(normalized);
}

/** A clear, unqualified NO to the pending recommendations offer. */
export function isNegativeReply(transcript: string): boolean {
    const normalized = normalizeForHallucinationMatch(transcript);
    if (!normalized) return false;
    if (normalized.split(' ').length > 5) return false;
    return NEGATIVE_SET.has(normalized);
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
