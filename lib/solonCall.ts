// lib/solonCall.ts
// Auto-loop voice-call helpers for Solon. Sits on top of expo-av plus the
// reused voice pipeline:
//   STT      → lib/voice/whisper.ts  (transcribeAudioWithWhisper)
//   brain    → lib/gemini_v2.ts      (getAtlasResponse, persona 'solon')
//   TTS      → lib/voice/tts.ts      (playVoiceTts / stopVoicePlayback)
//
// State machine:
//   idle → connecting → listening → processing → speaking → listening → … → idle
//
// Silence detection uses expo-av's metering. We sample the dB level every
// ~150ms, flag the user as having spoken once the level crosses the speech
// threshold, then auto-stop after SILENCE_HOLD_MS of below-threshold audio.
//
// Pure turn logic (transcript classification, history trimming, error mapping)
// lives in ./voiceTurnLogic and is re-exported here so the screen and tests can
// import from one place without pulling in expo-av just for the helpers.

import { Audio } from 'expo-av';

import { getAtlasResponse, type AtlasFinancialContext } from './gemini_v2';
import { transcribeAudioWithWhisper } from './voice/whisper';
import { playVoiceTts, stopVoicePlayback } from './voice/tts';
import { appendTurn, isBlankTranscript, type ChatTurn } from './voiceTurnLogic';

// Re-export the pure helpers + types so existing import sites / tests can get
// them from solonCall without loading the native audio stack themselves.
export { isBlankTranscript, appendTurn, classifyVoiceError } from './voiceTurnLogic';
export type { ChatTurn, VoiceErrorKind } from './voiceTurnLogic';

// Silence-detection tuning. iOS Simulator mic is quiet — keep the threshold loose.
const SPEECH_THRESHOLD_DB = -50;       // anything louder than -50 dB counts as speech
const SILENCE_HOLD_MS = 900;           // stop after 0.9s of silence following speech
const MIN_RECORDING_MS = 800;          // don't auto-stop before 0.8s elapsed
const MAX_RECORDING_MS = 12_000;       // hard cap: auto-send after 12s even if mid-speech
const NO_SPEECH_TIMEOUT_MS = 10_000;   // give up listening after 10s of no detected speech

// Metering tick cadence (ms). Used both as the recorder's update interval and to
// translate the "sustained speech" window below into a tick count.
const METERING_INTERVAL_MS = 150;

// Speech-ONSET detection (barge-in). We want to interrupt Solon the INSTANT the
// user starts talking, NOT after they finish — so onSpeechStart fires once the
// level has stayed above threshold for ~300ms (≈2 consecutive 150ms ticks).
// That tiny sustain guards against a single transient spike (a tap, a thump)
// self-triggering, while still cutting in mid-sentence.
const SPEECH_ONSET_HOLD_MS = 300;
const SPEECH_ONSET_TICKS = Math.max(2, Math.round(SPEECH_ONSET_HOLD_MS / METERING_INTERVAL_MS));

// Barge-in threshold. expo-av has NO acoustic echo cancellation, so Solon's own
// TTS — routed to the iOS EARPIECE while we record (PlayAndRecord category, see
// startBargeInListen) — bleeds back into the mic. We keep this a touch less
// sensitive than the normal speech threshold so that quiet playback bleed is
// unlikely to self-trigger onSpeechStart, but sensitive enough that ordinary
// close-held speech crosses it. -42 dB is a deliberate middle ground: lower
// (more sensitive) than the old -35 so normal speech actually trips it.
//
// NOTE: on the iOS Simulator the Mac speaker → Mac mic loop GUARANTEES echo and
// there is no AEC, so barge-in self-triggering is expected there. ON-DEVICE
// testing (where the earpiece is far quieter than a laptop speaker) is required
// to validate the real sensitivity.
const BARGE_IN_THRESHOLD_DB = -42;

// Wall-clock cap on the model turn so a hung request can't freeze the call.
const ATLAS_TIMEOUT_MS = 20_000;

const METERED_PRESET: Audio.RecordingOptions = {
    ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
};

/**
 * getAtlasResponse (lib/gemini_v2.ts:924-945) has its OWN try/catch that
 * SWALLOWS brain-side failures and RETURNS a friendly fallback AtlasResponse
 * instead of throwing. For text chat that's the right call, but for a voice
 * turn it would mean Solon SPEAKS the error sentence and the call carries on —
 * the spec's fail-fast (pro/auth/server) and retry-on-rate would never fire.
 *
 * gemini_v2.ts is DO-NOT-MODIFY, so we detect those fallback sentences here by
 * stable substring and re-throw the matching sentinel Error. classifyVoiceError
 * then decides fatal-vs-retry exactly as if getAtlasResponse had thrown.
 *
 * Substrings are taken verbatim from gemini_v2.ts:928-944 and deliberately
 * avoid the em-dash so they survive any dash/encoding drift:
 *   RATE_LIMIT    → "running hot" / "rate limit hit"        (line 928)
 *   PRO_REQUIRED  → "free Atlas messages" / "upgrade to Pro" (line 933)
 *   AUTH_ERROR    → "session has expired"                    (line 936)
 *   SERVER_CONFIG → "not configured on the server"           (line 939)
 *   transient     → "reach Atlas" / "Something went wrong"   (lines 942,944)
 *
 * Returns the sentinel token to throw, or null when the reply is a genuine
 * model answer that should be spoken.
 */
export function detectSwallowedBrainError(reply: string): string | null {
    const r = reply.toLowerCase();
    if (r.includes('session has expired')) return 'AUTH_ERROR';
    if (r.includes('not configured on the server')) return 'SERVER_CONFIG';
    if (r.includes('free atlas messages') || r.includes('upgrade to pro')) return 'PRO_REQUIRED';
    if (r.includes('rate limit hit') || r.includes('running hot')) return 'RATE_LIMIT';
    if (r.includes('reach atlas') || r.includes('something went wrong')) return 'TRANSIENT';
    return null;
}

export type CallState = 'idle' | 'connecting' | 'listening' | 'processing' | 'speaking' | 'error';

export interface VoiceTurnResult {
    empty: boolean;
    transcript_in: string;
    transcript_out: string;
    history: ChatTurn[];
}

// Single shared recorder. The screen guarantees only one listen (foreground or
// barge-in) is active at any moment, so one slot is enough.
let recording: Audio.Recording | null = null;
let stopHandle: ReturnType<typeof setTimeout> | null = null;
let currentForceSend: (() => void) | null = null;

export async function ensureMicPermission(): Promise<boolean> {
    const { status } = await Audio.requestPermissionsAsync();
    return status === 'granted';
}

export async function prepareCallAudioSession(forRecording: boolean): Promise<void> {
    await Audio.setAudioModeAsync({
        allowsRecordingIOS: forRecording,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        staysActiveInBackground: false,
    });
}

/**
 * Start listening with voice-activity-based auto-stop. The callbacks fire
 * exactly once when their condition is met; after they fire, the recording is
 * stopped and unloaded and the URI is passed back.
 *
 * `thresholdDb` overrides the speech-detection threshold (default -50). Barge-in
 * passes a lower (more sensitive) value (~-42) tuned for close-held speech.
 *
 * `onSpeechStart` (optional) fires EXACTLY ONCE, mid-utterance, as soon as the
 * level has stayed above threshold for ~300ms (SPEECH_ONSET_TICKS consecutive
 * ticks) — i.e. BEFORE the utterance completes. Barge-in uses this to stop
 * Solon's playback the instant the user starts talking, while THIS SAME
 * recorder keeps running and later delivers the full clip via onSilence (which
 * becomes the next turn, so the user's words aren't lost). onSpeechStart does
 * NOT stop the recorder; only onSilence/onNoSpeech/forceSend finalize it.
 */
export async function startListening(opts: {
    onSilence: (uri: string, durationMs: number) => void;
    onNoSpeech: () => void;
    onError: (err: Error) => void;
    onLevel?: (db: number) => void;
    onSpeechStart?: () => void;
    thresholdDb?: number;
}): Promise<void> {
    if (recording) {
        try { await recording.stopAndUnloadAsync(); } catch { /* noop */ }
        recording = null;
    }

    const speechThreshold = typeof opts.thresholdDb === 'number' ? opts.thresholdDb : SPEECH_THRESHOLD_DB;

    const ok = await ensureMicPermission();
    if (!ok) {
        opts.onError(new Error('Microphone permission denied'));
        return;
    }
    await prepareCallAudioSession(true);

    const startedAt = Date.now();
    let hasSpoken = false;
    let lastSpeechAt = 0;
    let resolved = false;
    // Speech-onset tracking: count consecutive above-threshold ticks so a single
    // transient spike can't fire onSpeechStart. Fires once, then latches.
    let aboveThresholdTicks = 0;
    let onsetFired = false;

    const finalize = async (reason: 'silence' | 'noSpeech') => {
        if (resolved) return;
        resolved = true;
        currentForceSend = null;
        if (stopHandle) { clearTimeout(stopHandle); stopHandle = null; }
        const rec = recording;
        recording = null;
        if (!rec) return;

        const uri = rec.getURI() ?? '';
        try { await rec.stopAndUnloadAsync(); } catch { /* noop */ }
        const durationMs = Date.now() - startedAt;

        if (reason === 'noSpeech') {
            opts.onNoSpeech();
        } else {
            opts.onSilence(uri, durationMs);
        }
    };

    // Expose a manual "send now" hook for the UI's Send button.
    currentForceSend = () => {
        if (!hasSpoken) hasSpoken = true; // treat as if they did speak
        void finalize('silence');
    };

    try {
        const { recording: rec } = await Audio.Recording.createAsync(
            METERED_PRESET,
            (status) => {
                if (!status.isRecording || resolved) return;
                const m = typeof status.metering === 'number' ? status.metering : -160;
                opts.onLevel?.(m);

                if (m > speechThreshold) {
                    hasSpoken = true;
                    lastSpeechAt = Date.now();
                    // Sustained-speech onset: only after SPEECH_ONSET_TICKS
                    // consecutive above-threshold ticks (~300ms) do we treat
                    // this as a real utterance starting. Fire onSpeechStart once
                    // — barge-in cuts Solon off here while the recorder keeps
                    // running to capture the full clip for the next turn.
                    aboveThresholdTicks += 1;
                    if (!onsetFired && aboveThresholdTicks >= SPEECH_ONSET_TICKS) {
                        onsetFired = true;
                        opts.onSpeechStart?.();
                    }
                } else {
                    // A below-threshold tick breaks the run; require a fresh
                    // sustained burst before (re)considering onset.
                    aboveThresholdTicks = 0;
                }

                const elapsed = Date.now() - startedAt;

                // Auto-stop on trailing silence after speech.
                if (
                    hasSpoken
                    && elapsed > MIN_RECORDING_MS
                    && Date.now() - lastSpeechAt > SILENCE_HOLD_MS
                ) {
                    void finalize('silence');
                    return;
                }

                // Hard cap: send whatever we have if the user keeps talking past 12s.
                if (hasSpoken && elapsed > MAX_RECORDING_MS) {
                    void finalize('silence');
                    return;
                }

                // Give up if no speech detected at all.
                if (!hasSpoken && elapsed > NO_SPEECH_TIMEOUT_MS) {
                    void finalize('noSpeech');
                }
            },
            METERING_INTERVAL_MS,
        );
        recording = rec;
    } catch (err) {
        recording = null;
        opts.onError(err instanceof Error ? err : new Error(String(err)));
    }
}

export async function cancelListening(): Promise<void> {
    currentForceSend = null;
    if (stopHandle) { clearTimeout(stopHandle); stopHandle = null; }
    const rec = recording;
    recording = null;
    if (rec) {
        try { await rec.stopAndUnloadAsync(); } catch { /* noop */ }
    }
}

/** Trigger the active listener's onSilence callback immediately — used by the UI's Send button. */
export function forceSendListening(): boolean {
    if (currentForceSend) {
        currentForceSend();
        return true;
    }
    return false;
}

/**
 * Run one full voice turn: transcribe → context-aware Solon → reply text.
 *
 * `history` is the PRIOR turns only (must start with a 'user' turn — Gemini
 * requirement); `getAtlasResponse` receives the new utterance separately as the
 * userMessage. Returns the new rolling history with both the user + model turns
 * appended. A blank/punctuation-only transcript short-circuits with empty:true
 * and the history untouched, so the screen can simply re-listen.
 *
 * Inherits Pro-gating + daily STT/TTS budget enforcement from
 * transcribeAudioWithWhisper and (downstream) playVoiceTts. Errors thrown here
 * (whisper budget/auth, getAtlasResponse's PRO_REQUIRED/AUTH_ERROR/RATE_LIMIT/
 * SERVER_CONFIG, or ATLAS_TIMEOUT) are meant to be passed to classifyVoiceError.
 */
export async function runVoiceTurn(
    audioUri: string,
    durationMs: number,
    history: ChatTurn[],
    context: AtlasFinancialContext,
): Promise<VoiceTurnResult> {
    const transcript_in = await transcribeAudioWithWhisper(audioUri, durationMs);

    if (isBlankTranscript(transcript_in)) {
        return { empty: true, transcript_in: '', transcript_out: '', history };
    }

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const resp = await Promise.race([
        getAtlasResponse(history, context, transcript_in, 'solon'),
        new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(() => reject(new Error('ATLAS_TIMEOUT')), ATLAS_TIMEOUT_MS);
        }),
    ]).finally(() => {
        if (timeoutHandle) clearTimeout(timeoutHandle);
    });

    const reply = (resp.text_reply || '').trim() || "Sorry, I didn't catch that — say it again?";

    // getAtlasResponse swallows brain-side errors into a friendly fallback
    // string. Catch those here and re-throw the matching sentinel so the screen
    // fails fast / retries instead of SPEAKING the error sentence and
    // continuing the call. (See detectSwallowedBrainError.)
    const sentinel = detectSwallowedBrainError(reply);
    if (sentinel) {
        throw new Error(sentinel);
    }

    const nextHistory = appendTurn(appendTurn(history, 'user', transcript_in), 'model', reply);

    return { empty: false, transcript_in, transcript_out: reply, history: nextHistory };
}

/**
 * Set a RECORD-CAPABLE audio session (PlayAndRecord on iOS) for the speaking
 * phase. The call sets this ONCE, BEFORE playback, and keeps it constant for the
 * whole turn: playVoiceTts is invoked with keepRecordingMode so it does NOT flip
 * the session to playback-only. Keeping the category constant is what lets the
 * barge-in mic detector run during playback AND stops the playback being
 * interrupted by a mid-stream category switch (the old bug: switching the
 * category mid-clip killed didJustFinish, so the call never re-listened).
 *
 * iOS routing tradeoff (unavoidable with expo-av): PlayAndRecord routes playback
 * to the EARPIECE, not the loudspeaker, and expo-av exposes no "force speaker"
 * flag. So during the call Solon is heard through the earpiece (phone-call
 * style), which suits a voice "call". playsInSilentModeIOS stays true.
 */
export async function reassertRecordSession(): Promise<void> {
    await prepareCallAudioSession(true);
}

/**
 * Arm a barge-in DETECTOR while Solon is speaking, so the user can cut in by
 * SPEAKING. It is metering-only: onSpeechStart fires once on speech ONSET
 * (~300ms sustained above BARGE_IN_THRESHOLD_DB) and the screen reacts by
 * stopping Solon's playback. It deliberately does NOT capture the turn — once
 * playback stops, the screen starts a FRESH foreground listen (Solon now silent,
 * so no echo) that records the user's reply cleanly. onSilence / onNoSpeech are
 * therefore no-ops; the detector's recorder is torn down by that re-listen.
 *
 * Requires a record-capable (PlayAndRecord) session, which the call sets ONCE
 * before playback (see speakTurn + reassertRecordSession) and keeps constant —
 * playVoiceTts is invoked with keepRecordingMode so it never flips the session.
 *
 * Echo caveat: expo-av has NO acoustic echo cancellation, and PlayAndRecord
 * routes Solon's TTS to the iOS earpiece, which still bleeds into the mic. The
 * threshold is tuned so quiet earpiece bleed is unlikely to cross it while
 * close-held speech does — but it is not real AEC. On the iOS Simulator the Mac
 * speaker → Mac mic loop guarantees echo, so self-triggering is expected there;
 * ON-DEVICE testing is required. Tap-to-interrupt (the orb) is the guaranteed
 * fallback regardless.
 */
export async function startBargeInListen(opts: {
    onSpeechStart: () => void;
    onLevel?: (db: number) => void;
}): Promise<void> {
    await startListening({
        thresholdDb: BARGE_IN_THRESHOLD_DB,
        onSpeechStart: opts.onSpeechStart,
        onLevel: opts.onLevel,
        onSilence: () => { /* no-op — the clean re-listen captures the turn */ },
        onNoSpeech: () => { /* no-op — playback-end drives the re-listen */ },
        onError: () => { /* best-effort; swallow mic errors */ },
    });
}

/** Cancel the barge-in recording (shares the single recorder slot). */
export async function stopBargeInListen(): Promise<void> {
    await cancelListening();
}

/**
 * Tear the call down: stop any recording (foreground listen or barge-in), stop
 * TTS playback, and release the recording audio session.
 */
export async function endCallTeardown(): Promise<void> {
    await cancelListening();
    await stopBargeInListen();
    await stopVoicePlayback();
    await prepareCallAudioSession(false);
}
