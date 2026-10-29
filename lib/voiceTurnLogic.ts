// lib/voiceTurnLogic.ts
// PURE helpers + types for the Solon voice call turn loop.
//
// This module must stay free of react-native / expo / supabase imports so it
// can be unit-tested directly (jest-expo) without loading the native audio
// stack. solonCall.ts re-exports everything here for the screen + existing
// import sites.

import { getCallGreeting } from './voice/voiceStrings';
import type { LanguageCode } from '../constants/i18n/languages';
// Pure and import-free, so safe on the device. The server reads the lead-in this builds (see windowHistory).
import { pinnedLeadIn, stripPinnedLeadIn } from '../supabase/functions/_shared/standingRequests';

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

/**
 * Whisper's confidence signals for one transcription, forwarded verbatim by the
 * whisper-stt edge function (duration-weighted means across segments). `null`/
 * absent means the provider reported nothing usable — NOT "confident".
 */
export interface WhisperConfidenceMeta {
    no_speech_prob?: number | null;
    avg_logprob?: number | null;
}

/** no_speech_prob at/above which Whisper itself believes the clip was silence. */
export const SILENCE_NO_SPEECH_PROB = 0.6;
/** Mean token log-probability at/below which a SHORT transcript is guesswork. */
export const SILENCE_AVG_LOGPROB = -1.0;
/** A low-confidence transcript only counts as a hallucination if it is this short. */
export const SILENCE_MAX_WORDS = 6;

/**
 * The stock sentences Whisper INVENTS from near-silence: subtitle credits and
 * end-card boilerplate from its YouTube training data. Matched case- and
 * punctuation-insensitively on the WHOLE transcript, so a real sentence that
 * merely contains one ("thank you for watching my spending") is not filtered.
 *
 * EVERY entry here is three words or more, and that is a hard rule, not an
 * accident of the list. The short entries this list used to carry — "bye",
 * "thanks", "thank you", "you", "gracias", "merci", "danke" — are also the most
 * common REAL one-word turns in a voice call: a user ending the call, or
 * thanking Solon for an answer. Dropping those on the phrase check alone made
 * Solon ignore people saying goodbye. Short utterances now live in
 * SHORT_SILENCE_PHRASES and are only dropped when Whisper's own
 * no_speech_prob agrees the clip was silence.
 */
const WHISPER_SILENCE_PHRASES: readonly string[] = [
    // English
    'thank you for watching',
    'thanks for watching',
    'thank you for watching this video',
    'please subscribe',
    'subtitles by',
    'subtitles by the amara org community',
    'amara org',
    'amara org community',
    'transcription by castingwords',
    // Spanish
    'gracias por ver',
    'gracias por ver el video',
    'subtitulos realizados por la comunidad de amara org',
    // French
    "merci d'avoir regarde",
    "merci d'avoir regarde cette video",
    'sous titres realises par la communaute damara org',
    // German
    'danke furs zuschauen',
    'vielen dank furs zuschauen',
    'untertitel von stephanie geiges',
    // Turkish
    'izlediginiz icin tesekkurler',
    'izlediginiz icin tesekkur ederim',
    // Italian / Dutch / Arabic
    'grazie per aver guardato',
    'bedankt voor het kijken',
    'شكرا لمشاهدتكم',
    'ترجمة نانسي قنقر',
];

/**
 * One- and two-word transcripts that Whisper also emits from silence, but which
 * are equally plausible as a genuine short turn. These are ONLY treated as
 * hallucinations when Whisper independently reports the clip was probably
 * silence (no_speech_prob ≥ SHORT_PHRASE_NO_SPEECH_PROB). With no meta at all,
 * they are believed — a real "bye" costs nothing to answer, a dropped one ends
 * the call badly.
 */
const SHORT_SILENCE_PHRASES: readonly string[] = [
    'thank you',
    'thanks',
    'you',
    'bye',
    'bye bye',
    'subscribe',
    'gracias',
    'merci',
    'danke',
    'tesekkurler',
    'grazie',
    'bedankt',
    'شكرا',
];

/**
 * The bar a SHORT stock phrase must clear before it is discarded. Deliberately
 * far below SILENCE_NO_SPEECH_PROB: for these exact strings, a merely
 * suspicious clip is enough, whereas an arbitrary transcript needs 0.6.
 */
export const SHORT_PHRASE_NO_SPEECH_PROB = 0.3;

/**
 * Normalise a transcript for stock-phrase comparison: lowercase, strip every
 * character that is neither a letter nor a digit nor a space (so punctuation,
 * emoji and combining marks can't defeat the match), collapse whitespace.
 * Latin diacritics are folded (é → e) so "merci d'avoir regardé" matches its
 * ASCII table entry; non-Latin scripts (Arabic) are compared as written.
 */
function normalizeForSilenceMatch(text: string): string {
    return text
        .normalize('NFD')
        // Strip Latin combining accents only — leaves Arabic/CJK text intact.
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function wordCount(text: string): number {
    const t = text.trim();
    return t.length === 0 ? 0 : t.split(/\s+/).length;
}

/**
 * True when a NON-BLANK transcript is almost certainly Whisper hallucinating
 * words out of silence rather than something the user said. Three independent
 * signals, any of which is enough:
 *
 *   1. Whisper's own no_speech_prob ≥ 0.6 — the model says the clip was silence
 *      while still emitting text.
 *   2. avg_logprob ≤ -1.0 AND ≤ 6 words — a short, low-confidence guess. The
 *      length guard matters: a long transcript with a poor mean logprob is
 *      usually real speech in noise, and dropping it would eat a real turn.
 *   3. The text (case/punctuation-insensitive) IS one of Whisper's stock
 *      subtitle-credit phrases (≥3 words), in any of the languages we ship.
 *   4. The text is a SHORT stock phrase ("bye", "thanks") AND no_speech_prob
 *      ≥ 0.3. Short phrases never qualify on the text alone — they are the
 *      most common real one-word turns in a call.
 *
 * Callers treat `true` exactly like isBlankTranscript: re-listen, don't spend a
 * model turn. Missing meta falls back to the phrase check alone, which is why
 * whisper-stt returns null rather than 0 for an unreported field.
 */
export function looksLikeSilenceHallucination(
    text: string | null | undefined,
    meta?: WhisperConfidenceMeta | null,
): boolean {
    if (text == null) return false;
    const normalized = normalizeForSilenceMatch(text);
    if (normalized.length === 0) return false; // blank — isBlankTranscript's job

    const noSpeech = typeof meta?.no_speech_prob === 'number' ? meta.no_speech_prob : null;
    if (noSpeech != null && noSpeech >= SILENCE_NO_SPEECH_PROB) return true;

    const logprob = typeof meta?.avg_logprob === 'number' ? meta.avg_logprob : null;
    if (logprob != null && logprob <= SILENCE_AVG_LOGPROB && wordCount(normalized) <= SILENCE_MAX_WORDS) {
        return true;
    }

    if (WHISPER_SILENCE_PHRASES.some((phrase) => normalizeForSilenceMatch(phrase) === normalized)) {
        return true;
    }

    // Short stock phrases need corroboration from Whisper itself. No meta (or a
    // low no_speech_prob) means we believe the user actually said it.
    if (noSpeech != null && noSpeech >= SHORT_PHRASE_NO_SPEECH_PROB) {
        return SHORT_SILENCE_PHRASES.some((phrase) => normalizeForSilenceMatch(phrase) === normalized);
    }
    return false;
}

/** Rolling history window: 24 turns = 12 user/model exchanges. */
export const MAX_HISTORY_TURNS = 24;

const turnTextOf = (turn: ChatTurn): string => turn.parts.map((p) => p.text).join(' ');

/**
 * Trim a history to the LAST `maxTurns` turns (and, when given, to `maxChars` of
 * text), dropping leading 'model' turns so it starts with 'user' (Gemini
 * requires that). Never mutates the input.
 *
 * Trimming used to throw away what the user asked for early on: "don't call me
 * bestie" from the first minute of a call fell out of the 24-turn window and the
 * server stopped honouring it. When anything is dropped, the user's own surviving
 * restrictions (no jokes, no nickname, just the number, a roast tap-out — see
 * standingRequests.pinnedLeadIn) are carried as lead-in lines on the first turn
 * kept. No turn is added, so the history length and the server's item bound are
 * unchanged, and the server reads the lines exactly as it reads any user turn.
 */
export function windowHistory(
    history: ChatTurn[],
    opts: { maxTurns?: number; maxChars?: number } = {},
): ChatTurn[] {
    const maxTurns = opts.maxTurns ?? MAX_HISTORY_TURNS;
    if (maxTurns <= 0) return [];

    let kept = history.length > maxTurns ? history.slice(-maxTurns) : [...history];
    if (opts.maxChars !== undefined) {
        let chars = kept.reduce((n, turn) => n + turnTextOf(turn).length, 0);
        while (kept.length > 2 && chars > opts.maxChars) {
            chars -= turnTextOf(kept[0]!).length;
            kept = kept.slice(1);
        }
    }
    // Drop any leading 'model' turns so history starts with 'user'.
    let start = 0;
    while (start < kept.length && kept[start]!.role === 'model') {
        start += 1;
    }
    if (start > 0) kept = kept.slice(start);

    if (kept.length === history.length || kept.length === 0) return kept;

    // Something was dropped: carry the user's restrictions forward. The lead-in an earlier
    // trim put on the (old) first turn is part of `history`, so it is carried too.
    const leadIn = pinnedLeadIn(history);
    const withLeadIn = (turns: ChatTurn[]): ChatTurn[] => {
        const first = turns[0]!;
        const ownText = stripPinnedLeadIn(first.parts[0]?.text ?? '');
        if (leadIn === '' && ownText === (first.parts[0]?.text ?? '')) return turns;
        return [{ ...first, parts: [{ text: `${leadIn}${ownText}` }, ...first.parts.slice(1)] }, ...turns.slice(1)];
    };
    let out = withLeadIn(kept);
    // The lead-in counts towards maxChars too: drop the oldest exchange until it fits.
    if (opts.maxChars !== undefined) {
        const total = (turns: ChatTurn[]) => turns.reduce((n, turn) => n + turnTextOf(turn).length, 0);
        while (out.length > 2 && total(out) > opts.maxChars) {
            kept = kept.slice(1);
            while (kept.length > 0 && kept[0]!.role === 'model') kept = kept.slice(1);
            if (kept.length === 0) break;
            out = withLeadIn(kept);
        }
    }
    return out;
}

/**
 * Returns a NEW history array with `{ role, parts: [{ text }] }` appended, then
 * windowed (see windowHistory). Never mutates the input array.
 */
export function appendTurn(
    history: ChatTurn[],
    role: 'user' | 'model',
    text: string,
    maxTurns = MAX_HISTORY_TURNS,
): ChatTurn[] {
    return windowHistory([...history, { role, parts: [{ text }] }], { maxTurns });
}

/**
 * Merge consecutive same-role turns and drop empty ones, so a saved user message
 * whose reply never arrived cannot send "user, user" (the Gemini SDK rejects that
 * order in startChat history). Starts with a 'user' turn. Never mutates the input.
 */
export function normalizeHistoryRoles(history: ChatTurn[]): ChatTurn[] {
    const out: ChatTurn[] = [];
    for (const turn of history) {
        const text = turnTextOf(turn).trim();
        if (!text) continue;
        const prev = out[out.length - 1];
        if (prev && prev.role === turn.role) {
            out[out.length - 1] = { role: prev.role, parts: [{ text: `${turnTextOf(prev)}\n\n${text}` }] };
        } else if (prev || turn.role === 'user') {
            out.push({ role: turn.role, parts: [{ text }] });
        }
    }
    return out;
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
/**
 * The `kind` values lib/gemini_v2.ts's AtlasBrainError carries (source of truth:
 * its own AtlasBrainErrorKind union). Deliberately RE-DECLARED rather than
 * imported: this module must stay free of gemini_v2 (jest loads it directly, and
 * gemini_v2 pulls in the whole network/analytics stack), and duck-typing on
 * `.kind` means a rename of the exported class cannot silently break the
 * mapping — an unrecognised kind just falls through to the string matcher.
 * Keep this union in sync if gemini_v2 adds a kind.
 */
export type AtlasBrainErrorKind =
    | 'rate_limit'
    | 'pro_required'
    | 'auth'
    | 'server_config'
    | 'service_unavailable'
    | 'network'
    | 'timeout'
    | 'unknown';

const ATLAS_BRAIN_ERROR_KINDS: Record<AtlasBrainErrorKind, { kind: VoiceErrorKind; fatal: boolean; message: string }> = {
    pro_required: { kind: 'pro', fatal: true, message: 'Solon voice calls are a Pro feature.' },
    auth: { kind: 'auth', fatal: true, message: 'Session expired — sign out and back in.' },
    server_config: { kind: 'server', fatal: true, message: "Voice isn't configured on the server." },
    rate_limit: { kind: 'rate', fatal: false, message: "Solon's a bit busy — one sec." },
    service_unavailable: { kind: 'server', fatal: false, message: VOICE_SERVICE_UNAVAILABLE_MESSAGE },
    network: { kind: 'transient', fatal: false, message: 'Connection hiccup — trying again.' },
    timeout: { kind: 'transient', fatal: false, message: 'Connection hiccup — trying again.' },
    unknown: { kind: 'transient', fatal: false, message: 'Connection hiccup — trying again.' },
};

/**
 * Read a structured AtlasBrainError kind off a thrown value, if present. Pure
 * duck-typing on a string `.kind` that is one of the known values — a stray
 * object with an unrelated `.kind` (e.g. 'mic') simply doesn't match and falls
 * through to the string matcher below.
 */
function atlasBrainErrorKind(err: unknown): AtlasBrainErrorKind | null {
    const k = (err as { kind?: unknown } | null | undefined)?.kind;
    return typeof k === 'string' && Object.prototype.hasOwnProperty.call(ATLAS_BRAIN_ERROR_KINDS, k)
        ? (k as AtlasBrainErrorKind)
        : null;
}

export function classifyVoiceError(err: unknown): {
    kind: VoiceErrorKind;
    fatal: boolean;
    message: string;
} {
    // STRUCTURED first: getAtlasResponse(..., { voiceCall: true }) throws an
    // AtlasBrainError carrying an explicit `kind`, which is exact where the
    // string matching below is heuristic. Everything after this point is the
    // legacy path for errors that still arrive as bare messages (whisper-stt,
    // tts-stream, the swallowed-fallback sentinels, ATLAS_TIMEOUT).
    const brainKind = atlasBrainErrorKind(err);
    if (brainKind) return { ...ATLAS_BRAIN_ERROR_KINDS[brainKind] };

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
// Session checks — a network blip must never read as "signed out".
//
// supabase.auth.getUser() is a NETWORK call that resolves user:null on any
// fetch failure, and the voice pipeline used to call it on every turn. The null
// became "Sign in required", classifyVoiceError made that a FATAL auth error,
// and one dropped packet hung the call up with "Session expired — sign out and
// back in." These helpers decide "signed out" only from definitive evidence.
// ─────────────────────────────────────────────────────────────────────────────

/** What the device can prove about the user's session right now. */
export type VoiceSessionState = 'signed_in' | 'signed_out' | 'unknown';

/**
 * True only for an auth error that PROVES there is no usable session: supabase
 * rejected the refresh token (4xx from the auth server) or there is no session
 * to use at all. Network failures (AuthRetryableFetchError, status 0/5xx),
 * timeouts, and anything unrecognised are NOT definitive — they retry.
 * Duck-typed on name/status so it never needs supabase-js at test time.
 */
export function isDefinitiveAuthError(error: unknown): boolean {
    if (error == null || typeof error !== 'object') return false;
    const e = error as { name?: unknown; status?: unknown; __isAuthError?: unknown };
    if (e.name === 'AuthSessionMissingError') return true;
    if (e.name === 'AuthRetryableFetchError') return false;
    if (e.name !== 'AuthApiError' && e.__isAuthError !== true) return false;
    const status = typeof e.status === 'number' ? e.status : null;
    return status != null && status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/**
 * Classify one read of the local session (getSession / refreshSession).
 *   - the read itself threw or timed out     → 'unknown' (retry)
 *   - a session came back                    → 'signed_in'
 *   - no session and no error                → 'signed_out' (nothing stored)
 *   - no session, definitive auth error      → 'signed_out'
 *   - no session, network/unknown error      → 'unknown' (retry)
 */
export function classifySessionRead(read: {
    hasSession: boolean;
    error?: unknown;
    failed?: boolean;
}): VoiceSessionState {
    if (read.failed) return 'unknown';
    if (read.hasSession) return 'signed_in';
    if (read.error == null) return 'signed_out';
    return isDefinitiveAuthError(read.error) ? 'signed_out' : 'unknown';
}

/**
 * An auth-classified voice error only ends the call when the session check
 * agrees the user is signed out. Otherwise (the session is fine, or the check
 * itself hit the same blip) it becomes an ordinary transient retry, which the
 * call's consecutive-error budget still bounds.
 */
export function reconcileAuthClassification(
    classification: { kind: VoiceErrorKind; fatal: boolean; message: string },
    session: VoiceSessionState,
): { kind: VoiceErrorKind; fatal: boolean; message: string } {
    if (classification.kind !== 'auth' || session === 'signed_out') return classification;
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
 * Reveal a spoken caption up to a word boundary using the audio player's real
 * playback position. Keeping this pure makes the UI resilient to noisy or
 * missing progress events: 0 shows nothing, 1 always shows the full chunk, and
 * intermediate values never expose half a word.
 */
export function revealSpokenText(text: string, progress: number): string {
    const trimmed = text.trim();
    if (!trimmed || !Number.isFinite(progress) || progress <= 0) return '';
    if (progress >= 1) return trimmed;

    const words = trimmed.split(/\s+/);
    const visibleCount = Math.max(1, Math.min(words.length, Math.floor(words.length * progress)));
    return words.slice(0, visibleCount).join(' ');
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
    const base = 0.48;
    // The primary wave gives the phrase its rise and fall. A smaller, faster
    // wave creates syllable-like accents without looking jittery.
    const phrase = 0.16 * Math.sin(phase);
    const syllables = 0.055 * Math.sin(phase * 2.4 + 0.35);
    const kick = 0.3 * Math.max(0, Math.min(1, chunkPulse));
    return Math.max(0, Math.min(1, base + phrase + syllables + kick));
}

/** Consecutive no-speech cycles before the "Still there?" prompt / hang-up. */
export const NO_SPEECH_PROMPT_AT = 3;
export const NO_SPEECH_END_AT = 4;

export type NoSpeechAction = 'relisten' | 'prompt' | 'end';

/**
 * Opening line Solon speaks when the call connects. Delegates to the localized
 * voiceStrings table (deterministic for testability). A character greets as
 * ITSELF — introducing a character as "Solon" breaks the act in the first
 * sentence of the call.
 */
export function buildGreeting(
    opts: { language?: LanguageCode | string | null; character?: string | null } = {},
): string {
    return getCallGreeting(opts.language, opts.character);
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
export const ENDPOINT_HOLD_SHORT_MS = 2200;
/** Trailing-silence hold once the utterance already has heft. */
export const ENDPOINT_HOLD_LONG_MS = 3000;
/** An utterance at/over this length is "long" and receives more thinking time. */
export const ENDPOINT_LONG_UTTERANCE_MS = 1500;

/**
 * Allow thinking pauses: 2.2 seconds for short answers and 3 seconds for
 * longer explanations. Loudness never shortens the user's turn.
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
    // Longer explanations need MORE thinking time, even after a loud syllable.
    const hold = isLong ? ENDPOINT_HOLD_LONG_MS : ENDPOINT_HOLD_SHORT_MS;
    return args.msSinceLastSpeech >= hold;
}

// ─────────────────────────────────────────────────────────────────────────────
// Completion check — a finished QUESTION does not wait out the thinking hold.
//
// The 2.2 s / 3 s hold above exists so thinking pauses survive, and it is the
// biggest fixed wait in a turn. There is no live transcript (Whisper runs after
// the clip ends), so the check works on a clip: after ENDPOINT_EARLY_CHECK_MS of
// silence the recorder stops, that clip is transcribed (Groq p50 ~160 ms) while
// the mic reopens at once. If the words read as a complete question and the
// user has not started talking again, it goes to Solon now. Otherwise the
// reopened mic waits out the REST of the original hold and anything said is
// stitched onto the first clip — so a pause mid-thought still survives, and the
// total wait is never longer than before (the first clip's transcript is
// already done by then).
// ─────────────────────────────────────────────────────────────────────────────

/** Silence after which the clip is checked for a complete question. */
export const ENDPOINT_EARLY_CHECK_MS = 1200;
/** Below this much speech the full hold applies (too little to judge). */
export const ENDPOINT_EARLY_MIN_UTTERANCE_MS = 500;

/** Time to check the clip early (only when it could have ended with a question). */
export function shouldCheckEarly(args: {
    elapsedMs: number;
    msSinceLastSpeech: number;
    hadSpeech: boolean;
    utteranceLenMs: number;
}): boolean {
    if (!args.hadSpeech) return false;
    if (args.elapsedMs < ENDPOINT_MIN_MS) return false;
    if (args.utteranceLenMs < ENDPOINT_EARLY_MIN_UTTERANCE_MS) return false;
    return args.msSinceLastSpeech >= ENDPOINT_EARLY_CHECK_MS;
}

/** The part of the original hold still owed after the early check. */
export function earlyContinuationWindowMs(utteranceLenMs: number): number {
    const hold = utteranceLenMs >= ENDPOINT_LONG_UTTERANCE_MS ? ENDPOINT_HOLD_LONG_MS : ENDPOINT_HOLD_SHORT_MS;
    return Math.max(0, hold - ENDPOINT_EARLY_CHECK_MS);
}

/**
 * Words a sentence does not end on. A clip whose last word is one of these was
 * cut mid-thought even if Whisper closed it with a question mark.
 */
const DANGLING_LAST_WORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'so', 'because', 'cause', 'like', 'if', 'then', 'than',
    'to', 'for', 'of', 'with', 'on', 'in', 'at', 'from', 'by', 'about', 'my', 'your', 'our',
    'um', 'uh', 'er', 'erm', 'hmm', 'mm',
]);
const QUESTION_MARKS = /[?？؟]$/u;
const CLOSING_WRAP = /["'”’»)\]]+$/u;

/**
 * True when a transcript reads as a finished QUESTION: it ends in a question
 * mark (Whisper punctuates by prosody and meaning), has at least three words,
 * and does not end on a dangling word or a trailing "...". Deliberately narrow:
 * statements keep the full hold, because Whisper closes a cut-off statement
 * with a full stop just as happily as a finished one.
 */
export function looksLikeCompleteQuestion(text: string | null | undefined): boolean {
    if (typeof text !== 'string') return false;
    const t = text.trim().replace(CLOSING_WRAP, '').trim();
    if (!QUESTION_MARKS.test(t)) return false;
    const body = t.replace(/[?？؟]+$/u, '').trim();
    if (/(\.\.\.|…)$/u.test(body)) return false;
    const words = body.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    if (words.length < 3) return false;
    const last = words[words.length - 1]!.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
    return !DANGLING_LAST_WORDS.has(last);
}

/**
 * Stitch the early clip's transcript and the continuation's. Whisper closes a
 * cut clip with a full stop ("I want a new phone." + "for my sister."), so a
 * trailing '.'/',' is dropped when the second part carries on in lower case.
 */
export function joinTranscripts(first: string, second: string): string {
    const a = first.trim();
    const b = second.trim();
    if (!a) return b;
    if (!b) return a;
    const carriesOn = /^[\p{Ll}\p{N}]/u.test(b);
    const head = carriesOn ? a.replace(/[.,…]+$/u, '') : a;
    return `${head} ${b}`;
}

/** One clip's STT result, as the completion check sees it. */
export type EarlyClipStt =
    | { ok: true; value: { text: string } & WhisperConfidenceMeta }
    | { ok: false; error: unknown };

export type EarlyTurnOutcome =
    | { kind: 'transcript'; transcript: { text: string } & WhisperConfidenceMeta }
    | { kind: 'empty' }
    | { kind: 'error'; error: unknown };

function usableClip(clip: EarlyClipStt | null): clip is { ok: true; value: { text: string } & WhisperConfidenceMeta } {
    return !!clip && clip.ok
        && !isBlankTranscript(clip.value.text)
        && !looksLikeSilenceHallucination(clip.value.text, clip.value);
}

/**
 * Decide what the turn is from the early clip (`first`) and the continuation
 * clip (`second`, null when the user said nothing more). Both halves were
 * already filtered for blank/hallucinated text, so a stitched transcript
 * carries no confidence meta (null = "no data", never "confident").
 */
export function combineEarlyTurn(first: EarlyClipStt, second: EarlyClipStt | null): EarlyTurnOutcome {
    const a = usableClip(first) ? first.value : null;
    const b = usableClip(second) ? second.value : null;
    if (a && b) {
        return {
            kind: 'transcript',
            transcript: { text: joinTranscripts(a.text, b.text), no_speech_prob: null, avg_logprob: null },
        };
    }
    if (a) return { kind: 'transcript', transcript: a };
    if (b) return { kind: 'transcript', transcript: b };
    // Nothing usable. Surface an STT failure (the error path retries) rather
    // than silently re-listening, so a dead network is not mistaken for silence.
    if (!first.ok) return { kind: 'error', error: first.error };
    if (second && !second.ok) return { kind: 'error', error: second.error };
    return { kind: 'empty' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Speech gate — sustained-speech latch + adaptive ambient-noise floor.
//
// The old detector flagged speech on a SINGLE 150ms metering tick above the
// absolute threshold (-50 dB). Two real-world failures:
//   1. A breath / tap / noise spike started a "turn" — the noise clip went to
//      Whisper, which hallucinated words from it ("I didn't speak and it
//      picked up something").
//   2. EVERY above-threshold tick refreshed the silence clock, so steady
//      ambient noise kept pushing the endpoint away ("it listened too long").
// The gate fixes both: a tick only counts as speech when it clears the
// absolute threshold AND the adaptive ambient floor by a margin, and speech
// only LATCHES (hasSpoken) after consecutive qualifying ticks.
// ─────────────────────────────────────────────────────────────────────────────

/** A tick must clear the ambient floor by this many dB to count as speech. */
export const SPEECH_FLOOR_MARGIN_DB = 10;
/** Consecutive qualifying ~150ms ticks before speech latches (~300ms). */
export const SPEECH_LATCH_TICKS = 2;
/** While quiet, the floor creeps up at most this many dB per tick (~3 dB/s). */
export const FLOOR_CREEP_DB_PER_TICK = 0.5;

export interface SpeechGateTick {
    /** This tick qualified as speech (above threshold AND above floor+margin). */
    isSpeech: boolean;
    /** Fires exactly once, on the tick where speech first latches. */
    onset: boolean;
    /** Speech has latched at some point during this gate's lifetime. */
    latched: boolean;
}

export interface SpeechGate {
    feed(db: number): SpeechGateTick;
    /** Current adaptive ambient floor estimate (for debugging / tests). */
    noiseFloorDb(): number;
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
 */
export function createSpeechGate(opts: {
    thresholdDb: number;
    latchTicks?: number;
    floorMarginDb?: number;
}): SpeechGate {
    const latchTicks = opts.latchTicks ?? SPEECH_LATCH_TICKS;
    const margin = opts.floorMarginDb ?? SPEECH_FLOOR_MARGIN_DB;

    let floor: number | null = null;
    let run = 0;
    let latched = false;

    return {
        feed(db: number): SpeechGateTick {
            // A non-finite tick (iOS can hand back -inf from averagePowerForChannel
            // on a route change or interruption) carries no information. Skip it
            // entirely: it must not refresh the speech clock, reset the run, or
            // drag the floor. Returning `latched` here once held the mic open to
            // the 3-minute cap because `latched` is a lifetime flag, not "speaking now".
            if (!Number.isFinite(db)) return { isSpeech: false, onset: false, latched };
            if (floor == null) floor = Math.min(db, opts.thresholdDb);

            const continuationMargin = latched ? Math.min(margin, 6) : margin;
            const isSpeech = db > opts.thresholdDb && db >= floor + continuationMargin;

            if (isSpeech) {
                run += 1;
            } else {
                run = 0;
                // Quiet tick: snap down to the current level, creep up slowly.
                floor = Math.min(db, floor + FLOOR_CREEP_DB_PER_TICK);
            }

            let onset = false;
            if (!latched && run >= latchTicks) {
                latched = true;
                onset = true;
            }

            return { isSpeech: isSpeech && (!latched || run >= latchTicks), onset, latched };
        },
        noiseFloorDb(): number {
            return floor ?? -160;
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
 * Sentences are VERBATIM from gemini_v2.ts::buildAtlasErrorReply (the dash is
 * U+2014). Both persona variants are listed — a Solon turn gets Solon-branded
 * copy. Keep in sync if that builder changes.
 */
const BRAIN_FALLBACKS: readonly { sentence: string; sentinel: string }[] = [
    { sentence: "I've hit a temporary limit. Give me a minute, then try again.", sentinel: 'RATE_LIMIT' },
    { sentence: "You've used your 5 free Atlas messages. Your count resets 24 hours after your first message — or upgrade to Pro for unlimited chat.", sentinel: 'PRO_REQUIRED' },
    { sentence: "You've used your 5 free messages for today (Atlas and Solon share them). They come back 24 hours after your first one — or upgrade to Pro for unlimited chat.", sentinel: 'PRO_REQUIRED' },
    { sentence: 'Your session has expired. Please sign out and sign back in.', sentinel: 'AUTH_ERROR' },
    { sentence: 'AI service is not configured on the server. Please contact support.', sentinel: 'SERVER_CONFIG' },
    { sentence: "Can't reach Atlas right now — check your connection and try again.", sentinel: 'TRANSIENT' },
    { sentence: "Can't reach Solon right now — check your connection and try again.", sentinel: 'TRANSIENT' },
    { sentence: 'Something went wrong on my end. Try asking again!', sentinel: 'TRANSIENT' },
];

/**
 * LEGACY (kept as a secondary fallback). Once getAtlasResponse throws
 * AtlasBrainError for voiceCall turns, brain failures never reach the reply
 * string at all and this returns null. It stays because (a) a version skew
 * between the client bundle and gemini_v2 would otherwise reintroduce
 * "Solon speaks the error", and (b) the NON-voice fallback path in gemini_v2 is
 * unchanged. Delete only once the throwing path has shipped everywhere.
 */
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

// ── What the user actually heard (audit 28 Oct, finding 7; review 28 Oct) ──
//
// The full generated reply enters the call history before playback starts. When
// the user cuts Solon off, or the audio fails, the next turn used to assume they
// had heard all of it ("as I said, …"). The history now keeps only the sentences
// that finished playing and says plainly what was not heard.
//
// A sentence that had STARTED is not a sentence they heard: "Yes, but only if you
// get it for twenty pounds" cut after "Yes," loses its condition. Playback has no
// word timings (progress is a share of the clip's duration), so the sentence in
// progress is kept as clearly marked unheard, never as heard, and never trimmed
// to a guessed prefix.

/** Marker the server reads as "the user cut this reply off here". */
export const INTERRUPTED_REPLY_NOTE = '[They tapped to cut in here, so they did not hear the rest of this reply.]';
export const UNHEARD_REPLY_NOTE = '[They cut in before hearing this reply.]';
export const AUDIO_FAILED_NOTE = '[The audio cut out here, so they did not hear the rest of this reply.]';
export const AUDIO_FAILED_UNHEARD_NOTE = '[The audio failed, so they did not hear this reply.]';

/** The sentence playing at the cut, which they may not have heard (the model must not rely on it). */
export function partialSentenceNote(sentence: string): string {
    return `[They cut in during this sentence, so treat it as not heard: "${sentence.replace(/["“”]/g, "'").trim()}"]`;
}

/** Playback of one reply: sentences that finished, and the one playing now. */
export interface HeardReply {
    finished: Record<number, string>;
    playing: { index: number; sentence: string } | null;
}

export function startHeardReply(): HeardReply {
    return { finished: {}, playing: null };
}

/** onChunkStart: a sentence began playing. It is not heard until it ends. */
export function heardChunkStarted(r: HeardReply, index: number, sentence: string): HeardReply {
    return { finished: r.finished, playing: { index, sentence } };
}

/** onChunkEnd: the pipeline reports a chunk only when it played to the end (never on a cancel). */
export function heardChunkEnded(r: HeardReply, index: number): HeardReply {
    if (!r.playing || r.playing.index !== index) return r;
    return { finished: { ...r.finished, [index]: r.playing.sentence }, playing: null };
}

export type CutShortReason = 'tap' | 'audio_failed';

/**
 * Replace the LAST model turn with what was heard of it plus a note. Chunks are
 * the speakable text (amounts in words), which is exactly what was played. Accepts
 * a plain list of finished sentences (older callers) or a HeardReply. Never
 * mutates the input; returns it unchanged when the last turn is not a model turn.
 */
export function markReplyInterrupted(
    history: ChatTurn[],
    heard: readonly string[] | HeardReply,
    reason: CutShortReason = 'tap',
): ChatTurn[] {
    const last = history[history.length - 1];
    if (!last || last.role !== 'model') return history;
    const record: HeardReply = Array.isArray(heard)
        ? { finished: Object.fromEntries((heard as readonly string[]).map((c, i) => [i, c])), playing: null }
        : heard as HeardReply;
    const finished = Object.keys(record.finished).map(Number).sort((a, b) => a - b)
        .map((i) => record.finished[i]!.trim()).filter(Boolean).join(' ');
    const playing = reason === 'tap' && record.playing?.sentence.trim() ? partialSentenceNote(record.playing.sentence) : '';
    let text: string;
    if (reason === 'audio_failed') {
        text = finished ? `${finished} ${AUDIO_FAILED_NOTE}` : AUDIO_FAILED_UNHEARD_NOTE;
    } else if (finished) {
        text = playing ? `${finished} ${playing} ${INTERRUPTED_REPLY_NOTE}` : `${finished} ${INTERRUPTED_REPLY_NOTE}`;
    } else {
        text = playing ? `${UNHEARD_REPLY_NOTE} ${playing}` : UNHEARD_REPLY_NOTE;
    }
    return [...history.slice(0, -1), { role: 'model', parts: [{ text }] }];
}

/**
 * The call screen's record of the reply in flight, as one object so the screen
 * and the tests drive exactly the same transitions from the TTS pipeline hooks.
 * `cutShort` returns the history to keep and ends the record (a second cut, or the
 * playback-end that follows a tap, changes nothing).
 */
export function createHeardReplyTracker() {
    let record: HeardReply | null = null;
    return {
        begin(): void { record = startHeardReply(); },
        end(): void { record = null; },
        active(): boolean { return record !== null; },
        onChunkStart(index: number, sentence: string): void { if (record) record = heardChunkStarted(record, index, sentence); },
        onChunkEnd(index: number): void { if (record) record = heardChunkEnded(record, index); },
        cutShort(history: ChatTurn[], reason: CutShortReason): ChatTurn[] {
            if (!record) return history;
            const out = markReplyInterrupted(history, record, reason);
            record = null;
            return out;
        },
    };
}

export type HeardReplyTracker = ReturnType<typeof createHeardReplyTracker>;

// ── Call context freshness ───────────────────────────────────────────────────

/** A call's financial snapshot older than this is rebuilt between turns. */
export const CALL_CONTEXT_MAX_AGE_MS = 3 * 60_000;
/**
 * A call with no real snapshot yet (the first build failed or never landed) or
 * one missing a core reading retries this often, not every turn.
 */
export const CALL_CONTEXT_RETRY_MS = 30_000;

/**
 * Readings a money answer rests on. A snapshot missing one of these is
 * "degraded": it is retried sooner, and a rebuild that loses one never
 * replaces a snapshot that had it. 'all' is the builder's fully-failed marker.
 */
export const CALL_CONTEXT_CORE_FIELDS: readonly string[] = ['all', 'profile', 'transactions', 'safe_to_spend_today', 'true_safe_to_spend', 'runway'];

/** The shape of the call snapshot these helpers read (lib/atlasContext.ts AtlasFinancialContext). */
export interface CallContextHealth {
    data_incomplete?: boolean;
    data_incomplete_fields?: readonly string[];
    currency_code?: string;
}

/** What the snapshot says it is missing. An incomplete snapshot that does not say what is missing counts as fully failed. */
function missingFields(c: CallContextHealth): readonly string[] {
    if (Array.isArray(c.data_incomplete_fields) && c.data_incomplete_fields.length > 0) return c.data_incomplete_fields;
    return c.data_incomplete === true ? ['all'] : [];
}

/**
 * True when the snapshot cannot be trusted for money: fully failed, a core
 * reading missing, or no currency (spoken money would lose its currency).
 * A minor gap (net worth, card alerts) is not degraded.
 */
export function isDegradedCallContext(c: CallContextHealth | null | undefined): boolean {
    if (!c) return true;
    if (c.currency_code === '') return true;
    return missingFields(c).some((f) => CALL_CONTEXT_CORE_FIELDS.includes(f));
}

/**
 * The context was built once at call start and reused for the whole call, so a
 * long call, or a spend logged mid-call, answered from stale numbers. True when a
 * background rebuild should start (never while one is running):
 * - something changed (`changed`);
 * - there is no real snapshot (`builtAtMs` null: the first build failed or never
 *   landed) or it is `degraded`: retry every CALL_CONTEXT_RETRY_MS;
 * - otherwise the snapshot is CALL_CONTEXT_MAX_AGE_MS old.
 * Every retry is also spaced from the last ATTEMPT (`lastAttemptMs`), so a
 * rebuild that keeps failing (and so keeps the old snapshot and its old clock)
 * runs once per interval, not on every turn.
 */
export function shouldRefreshCallContext(args: {
    builtAtMs: number | null;
    nowMs: number;
    inFlight: boolean;
    changed?: boolean;
    maxAgeMs?: number;
    lastAttemptMs?: number | null;
    degraded?: boolean;
    retryMs?: number;
}): boolean {
    if (args.inFlight) return false;
    if (args.changed === true) return true;
    const maxAge = args.maxAgeMs ?? CALL_CONTEXT_MAX_AGE_MS;
    const sinceAttempt = args.lastAttemptMs == null ? Infinity : args.nowMs - args.lastAttemptMs;
    if (args.builtAtMs == null || args.degraded === true) return sinceAttempt >= (args.retryMs ?? CALL_CONTEXT_RETRY_MS);
    return args.nowMs - args.builtAtMs >= maxAge && sinceAttempt >= maxAge;
}

/**
 * Which snapshot to keep after a background rebuild. The builder never throws:
 * a failed read comes back flagged data_incomplete (fully failed: fields
 * ['all'] and possibly no currency). The fresh snapshot wins unless it is worse
 * where it matters: it lost the currency, or it is missing a core reading the
 * previous one had. A fresh snapshot missing only a minor field still wins (its
 * balance and safe-to-spend are newer).
 */
export function pickCallContext<C extends CallContextHealth>(previous: C | null, fresh: C): C {
    if (!previous) return fresh;
    if (fresh.currency_code === '' && !!previous.currency_code) return previous;
    const before = new Set(missingFields(previous));
    if (before.has('all')) return fresh;
    const lostCore = missingFields(fresh).some((f) => CALL_CONTEXT_CORE_FIELDS.includes(f) && !before.has(f));
    return lostCore ? previous : fresh;
}
