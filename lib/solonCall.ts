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
// ~100ms, flag the user as having spoken once the level crosses the speech
// threshold, then auto-stop after SILENCE_HOLD_MS of below-threshold audio.
//
// Pure turn logic (transcript classification, history trimming, error mapping)
// lives in ./voiceTurnLogic and is re-exported here so the screen and tests can
// import from one place without pulling in expo-av just for the helpers.

import { Audio } from 'expo-av';

import {
    getAtlasResponse,
    getSolonShopCheck,
    isAtlasErrorReply,
    type AtlasFinancialContext,
    type ShopSuggestion,
} from './gemini_v2';
import { transcribeAudioWithWhisperDetailed, type WhisperTranscription } from './voice/whisper';
import { stopVoicePlayback } from './voice/tts';
import {
    appendTurn,
    createSpeechGate,
    detectSwallowedBrainError,
    isBlankTranscript,
    shouldEndpoint,
    type ChatTurn,
    type SpeechEvidence,
    type VoiceCallState,
} from './voiceTurnLogic';

// Re-export the pure helpers + types so existing import sites / tests can get
// them from solonCall without loading the native audio stack themselves.
export {
    isBlankTranscript,
    appendTurn,
    classifyVoiceError,
    detectSwallowedBrainError,
    isAffirmativeReply,
    isNegativeReply,
    looksLikeSilenceHallucination,
} from './voiceTurnLogic';
export type { ChatTurn, SpeechEvidence, VoiceErrorKind } from './voiceTurnLogic';

// Silence-detection tuning. The ABSOLUTE threshold stays loose (-50 dB) because
// the iOS Simulator mic is quiet; real-world false positives are filtered by
// createSpeechGate's adaptive ambient floor (+10 dB margin) and ~300ms sustain
// instead of a tighter absolute number. The trailing-silence hold + min-recording
// floor live in shouldEndpoint (lib/voiceTurnLogic.ts) so endpointing is adaptive
// (short utterances keep the full hold; longer ones endpoint sooner).
const SPEECH_THRESHOLD_DB = -50;       // absolute floor for the speech gate
const MAX_RECORDING_MS = 12_000;       // hard cap: auto-send after 12s even if mid-speech
const NO_SPEECH_TIMEOUT_MS = 6_500;    // give up listening after 6.5s of no detected speech

// Metering tick cadence (ms). Used both as the recorder's update interval and to
// translate the "sustained speech" window below into a tick count.
const METERING_INTERVAL_MS = 100;

// Speech detection now runs through createSpeechGate (lib/voiceTurnLogic.ts):
// a tick counts as speech only when it clears BOTH the absolute threshold and
// the adaptive ambient floor by SPEECH_FLOOR_MARGIN_DB, and speech only latches
// (hasSpoken / onSpeechStart) after SPEECH_LATCH_TICKS consecutive qualifying
// ticks (~300ms) — or via the soft latch (~600ms of sustained near-floor
// energy) for a quiet talker who never clears the strict margin. One sustain
// window serves both the foreground listen (a breath/tap can no longer start
// a turn) and barge-in onset.
const SPEECH_ONSET_HOLD_MS = 300;

// Wall-clock cap on the model turn so a hung request can't freeze the call.
const ATLAS_TIMEOUT_MS = 20_000;

// Wall-clock cap on the shop-check search (Google-Search-grounded, so slower
// than a normal turn) so a hung request can't freeze the call. Mirrors the
// ATLAS_TIMEOUT_MS pattern above.
const SHOP_CHECK_TIMEOUT_MS = 15_000;

/** Delay before speaking a thinking filler during a slow brain turn. */
export const THINKING_FILLER_DELAY_MS = 1_800;

const METERED_PRESET: Audio.RecordingOptions = {
    ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
};

export type CallState = VoiceCallState;

export interface VoiceTurnResult {
    empty: boolean;
    transcript_in: string;
    transcript_out: string;
    history: ChatTurn[];
    /**
     * Present when Solon's reply asked for a shop check (persona solon,
     * server populated check_request). app/solon-call.tsx kicks off
     * shopCheckTurn for this item WHILE speaking the verdict, per the plan
     * ("let me have a quick look" is already the tail of transcript_out).
     */
    checkRequest?: {
        item: string;
        estPrice: number | null;
        /**
         * Solon ASKED whether the user wants alternatives rather than promising
         * them. The screen holds the item as a pending offer and only searches
         * once the user says yes — see the consent gate in app/solon-call.tsx.
         */
        askFirst: boolean;
    } | null;
}

// Single shared recorder. The screen guarantees only one listen (foreground or
// barge-in) is active at any moment, so one slot is enough.
let recording: Audio.Recording | null = null;
let stopHandle: ReturnType<typeof setTimeout> | null = null;
let currentForceSend: (() => void) | null = null;
// Monotonic listen generation. Bumped whenever a new listen starts OR a listen
// is cancelled, so a stale metering tick / in-flight createAsync from a previous
// listen can detect it has been superseded and self-dispose instead of stomping
// the FRESH recorder (the barge-in → re-listen race that froze the mic).
let listenGeneration = 0;

export async function ensureMicPermission(): Promise<boolean> {
    const { status } = await Audio.requestPermissionsAsync();
    return status === 'granted';
}

/** Edge functions the call's per-turn latency depends on. */
const VOICE_PIPELINE_FUNCTIONS = ['whisper-stt', 'gemini-proxy', 'tts-stream'] as const;

/**
 * Boot the three edge functions a call turn depends on, so the FIRST turn
 * doesn't pay Deno cold-start on top of its own work.
 *
 * The reported symptom was "a lot of latency at first, then it got better" —
 * that shape is cold start: each function's isolate spins up on its first hit
 * and stays warm for subsequent turns. We warm them with a CORS preflight
 * (OPTIONS), which every one of these functions answers as its very first
 * statement — before auth, before quota accounting, before any AI call. So this
 * costs no tokens, no STT/TTS budget, and cannot fail the call: every error is
 * swallowed and the call proceeds exactly as before.
 *
 * Fire-and-forget from call mount; never awaited on the turn path.
 */
export function warmUpVoicePipeline(): void {
    const baseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
    if (!baseUrl) return;
    for (const fn of VOICE_PIPELINE_FUNCTIONS) {
        void fetch(`${baseUrl}/functions/v1/${fn}`, { method: 'OPTIONS' }).catch(() => {
            // Warm-up is pure optimisation — a failure just means the first turn
            // pays cold start, exactly as it did before.
        });
    }
}

// Whether this binary can hold the audio session while backgrounded. iOS only
// permits staysActiveInBackground when UIBackgroundModes contains "audio"
// (app.json ios.infoPlist + ios/StashAI/Info.plist); expo-av THROWS otherwise.
// Because JS can ship over-the-air ahead of a native rebuild, we probe once and
// remember the answer instead of assuming the capability is present — a binary
// without it simply keeps the old pause-on-background behaviour.
let backgroundAudioSupported: boolean | null = null;

/** True once a probe has confirmed this binary can keep audio alive in background. */
export function isBackgroundAudioSupported(): boolean {
    return backgroundAudioSupported === true;
}

/** Test seam — reset the cached capability probe. */
export function __resetBackgroundAudioProbe(): void {
    backgroundAudioSupported = null;
}

export async function prepareCallAudioSession(forRecording: boolean): Promise<void> {
    const mode = {
        allowsRecordingIOS: forRecording,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
    };

    // Solon calls are real calls: the session must survive the user leaving the
    // app, so Solon keeps talking and keeps hearing them (UIBackgroundModes
    // "audio"). Probe once; on a binary without the background mode expo-av
    // rejects, and we fall back to a foreground-only session for the rest of the
    // process rather than failing the call.
    if (backgroundAudioSupported !== false) {
        try {
            await Audio.setAudioModeAsync({ ...mode, staysActiveInBackground: true });
            backgroundAudioSupported = true;
            return;
        } catch {
            backgroundAudioSupported = false;
        }
    }

    await Audio.setAudioModeAsync({ ...mode, staysActiveInBackground: false });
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
    /**
     * A clip was endpointed. `evidence` carries how strongly this clip actually
     * looked like speech (peak vs ambient floor, speech span, whether only the
     * soft latch fired) so the caller can reject a Whisper hallucination over
     * near-silence — see looksLikeSilenceHallucination.
     */
    onSilence: (uri: string, durationMs: number, evidence: SpeechEvidence) => void;
    onNoSpeech: () => void;
    onError: (err: Error) => void;
    onLevel?: (db: number) => void;
    onSpeechStart?: () => void;
    thresholdDb?: number;
}): Promise<void> {
    // Claim a new listen generation up-front. Any previous listen's still-firing
    // metering ticks or in-flight createAsync now belong to an OLDER generation
    // and will self-dispose instead of stomping this recorder.
    const myGen = ++listenGeneration;

    if (recording) {
        try { await recording.stopAndUnloadAsync(); } catch { /* noop */ }
        recording = null;
    }
    if (stopHandle) { clearTimeout(stopHandle); stopHandle = null; }

    const speechThreshold = typeof opts.thresholdDb === 'number' ? opts.thresholdDb : SPEECH_THRESHOLD_DB;

    const ok = await ensureMicPermission();
    if (!ok) {
        opts.onError(new Error('Microphone permission denied'));
        return;
    }
    if (myGen !== listenGeneration) return; // superseded while awaiting permission
    await prepareCallAudioSession(true);
    if (myGen !== listenGeneration) return; // superseded while configuring session

    const startedAt = Date.now();
    let hasSpoken = false;
    let firstSpeechAt = 0;
    let lastSpeechAt = 0;
    let peakDb = -160;
    let resolved = false;
    // The recorder THIS listen owns. finalize/the tick callback operate on this
    // local, never on the module slot directly, so a stale generation can never
    // unload a newer listen's recorder.
    let myRec: Audio.Recording | null = null;
    // Sustained-speech + ambient-floor gate. hasSpoken / firstSpeechAt /
    // lastSpeechAt / peakDb are driven ONLY by qualified speech ticks, so a
    // noise spike can't start a turn and ambient noise can't keep refreshing
    // the silence clock (the "listened too long" symptom).
    const gate = createSpeechGate({ thresholdDb: speechThreshold });

    // `manual` marks a finalize driven by the UI's Send button. The user
    // explicitly committed the clip, so the hallucination guard must not second-
    // guess it on acoustic grounds (a forced send has no latch timestamps, which
    // would otherwise read as "weak audio").
    const finalize = async (reason: 'silence' | 'noSpeech', manual = false) => {
        if (resolved) return;
        resolved = true;
        currentForceSend = null;
        if (stopHandle) { clearTimeout(stopHandle); stopHandle = null; }
        const rec = myRec ?? recording;
        // Only relinquish the shared slot if it still points at OUR recorder — a
        // newer listen may already own it.
        if (recording === myRec) recording = null;
        if (!rec) return;

        const uri = rec.getURI() ?? '';
        try { await rec.stopAndUnloadAsync(); } catch { /* noop */ }
        const durationMs = Date.now() - startedAt;

        if (reason === 'noSpeech') {
            opts.onNoSpeech();
        } else {
            opts.onSilence(uri, durationMs, {
                peakDb,
                floorDb: gate.noiseFloorDb(),
                // firstSpeechAt is backdated by the sustain window at onset, so
                // this spans the whole voiced burst. Zero when a manual Send
                // fired before any latch (hasSpoken forced true, no timestamps).
                speechMs: firstSpeechAt > 0 && lastSpeechAt > firstSpeechAt
                    ? lastSpeechAt - firstSpeechAt
                    : 0,
                softLatchOnly: gate.softLatchedOnly(),
                manualSend: manual,
            });
        }
    };

    // Expose a manual "send now" hook for the UI's Send button (this listen only).
    currentForceSend = () => {
        if (myGen !== listenGeneration) return; // a newer listen owns the mic now
        if (myRec == null) return; // recorder not live yet — ignore premature Send so we can't leak it
        if (!hasSpoken) hasSpoken = true; // treat as if they did speak
        void finalize('silence', true);
    };

    try {
        const { recording: rec } = await Audio.Recording.createAsync(
            METERED_PRESET,
            (status) => {
                if (!status.isRecording || resolved || myGen !== listenGeneration) return;
                const m = typeof status.metering === 'number' ? status.metering : -160;
                opts.onLevel?.(m);

                const tick = gate.feed(m);
                if (tick.onset) {
                    // Speech just LATCHED (~300ms sustained). Backdate the
                    // utterance start by the sustain window so the measured
                    // length covers the whole burst, and fire onSpeechStart
                    // once — barge-in cuts Solon off here while the recorder
                    // keeps running to capture the full clip for the turn.
                    hasSpoken = true;
                    firstSpeechAt = Date.now() - SPEECH_ONSET_HOLD_MS;
                    opts.onSpeechStart?.();
                }
                if (tick.isSpeech && hasSpoken) {
                    lastSpeechAt = Date.now();
                    if (m > peakDb) peakDb = m;
                }

                const now = Date.now();
                const elapsed = now - startedAt;

                // Adaptive trailing-silence endpoint after speech (shaves dead air
                // off most turns vs the old fixed 900ms; see shouldEndpoint).
                if (hasSpoken && shouldEndpoint({
                    elapsedMs: elapsed,
                    msSinceLastSpeech: now - lastSpeechAt,
                    hadSpeech: hasSpoken,
                    utteranceLenMs: now - firstSpeechAt,
                    recentPeakDb: peakDb,
                })) {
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

        // If a newer listen started (or this one was cancelled) while createAsync
        // was awaiting, this recorder is an orphan — dispose it and bail rather
        // than installing it over the newer one (and leaking a hot mic).
        if (myGen !== listenGeneration) {
            try { await rec.stopAndUnloadAsync(); } catch { /* noop */ }
            return;
        }

        myRec = rec;
        recording = rec;

        // Wall-clock backstop: every auto-stop above lives INSIDE the metering
        // callback, so if expo-av stops delivering ticks mid-recording (route
        // change, interruption, OS pause) finalize would never run and the call
        // would hang in "listening" forever with a hot mic. This guarantees a
        // finalize even if metering stalls. (stopHandle was previously declared
        // and cleared but NEVER set — this is the fix.)
        stopHandle = setTimeout(() => {
            void finalize(hasSpoken ? 'silence' : 'noSpeech');
        }, MAX_RECORDING_MS + 1000);
    } catch (err) {
        if (recording === myRec) recording = null;
        opts.onError(err instanceof Error ? err : new Error(String(err)));
    }
}

export async function cancelListening(): Promise<void> {
    currentForceSend = null;
    // Bump the generation so any in-flight createAsync / pending tick self-disposes.
    listenGeneration += 1;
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
    const { text } = await transcribeTurn(audioUri, durationMs);
    return brainTurn(text, history, context);
}

/**
 * STT half of a turn: transcribe the recorded clip (enforcing the daily STT
 * budget). Split out from runVoiceTurn so a transient BRAIN failure can be
 * retried with the SAME transcript — without re-recording and, crucially,
 * without committing the STT budget twice for one utterance.
 */
export async function transcribeTurn(
    audioUri: string,
    durationMs: number,
): Promise<WhisperTranscription> {
    // voiceCall:true — this is a Solon call turn, so the STT proxy allows a free
    // user's one-free-call window (Pro-only otherwise). The brain (consume_solon_call)
    // remains the single authority on the one-call limit.
    return transcribeAudioWithWhisperDetailed(audioUri, durationMs, true);
}

/**
 * Brain half of a turn: feed the (already-transcribed) utterance to the
 * context-aware Solon and return the reply + rolling history. A blank/
 * punctuation-only transcript short-circuits with empty:true and the history
 * untouched, so the screen can simply re-listen. Errors thrown here
 * (getAtlasResponse's PRO_REQUIRED/AUTH_ERROR/RATE_LIMIT/SERVER_CONFIG, the
 * swallowed-error sentinels, or ATLAS_TIMEOUT) are meant for classifyVoiceError.
 */
export async function brainTurn(
    transcript_in: string,
    history: ChatTurn[],
    context: AtlasFinancialContext,
): Promise<VoiceTurnResult> {
    if (isBlankTranscript(transcript_in)) {
        return { empty: true, transcript_in: '', transcript_out: '', history };
    }

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const resp = await Promise.race([
        // voiceCall:true — this is the live Solon call, so the server routes it
        // through the free-call gate (growth plan #7), not the Atlas daily cap.
        getAtlasResponse(history, context, transcript_in, 'solon', { voiceCall: true }),
        new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(() => reject(new Error('ATLAS_TIMEOUT')), ATLAS_TIMEOUT_MS);
        }),
    ]).finally(() => {
        if (timeoutHandle) clearTimeout(timeoutHandle);
    });

    if (isAtlasErrorReply(resp)) {
        throw new Error(resp.code);
    }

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

    // Solon shop check — only ever set for a solon turn whose check_request
    // survived gemini_v2's normalizeCheckRequest (well-formed, non-empty item).
    const checkRequest = resp.check_request
        ? {
            item: resp.check_request.item,
            estPrice: resp.check_request.est_price,
            askFirst: resp.check_request.ask_first,
        }
        : null;

    return { empty: false, transcript_in, transcript_out: reply, history: nextHistory, checkRequest };
}

/**
 * Run the shop-check search Solon promised after a brain turn returned
 * checkRequest ("let me have a quick look"). Wraps getSolonShopCheck in a
 * wall-clock cap (mirrors brainTurn's ATLAS_TIMEOUT pattern) so a hung search
 * can't freeze the call. Throws on timeout/error/malformed response — the
 * caller (app/solon-call.tsx) speaks a graceful localized fallback line
 * instead and does NOT count this as a call error.
 */
export async function shopCheckTurn(
    item: string,
    estPrice: number | null,
    context: AtlasFinancialContext,
): Promise<{ text_reply: string; suggestions: ShopSuggestion[] }> {
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
        getSolonShopCheck({ item, estPrice, context }),
        new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(() => reject(new Error('SHOP_CHECK_TIMEOUT')), SHOP_CHECK_TIMEOUT_MS);
        }),
    ]).finally(() => {
        if (timeoutHandle) clearTimeout(timeoutHandle);
    });
}

/**
 * Set a RECORD-CAPABLE audio session (PlayAndRecord on iOS) for the speaking
 * phase. The call sets this ONCE, BEFORE playback, and keeps it constant for the
 * whole turn: playVoiceTts is invoked with keepRecordingMode so it does NOT flip
 * the session to playback-only. Keeping the category constant is what stops the
 * playback being interrupted by a mid-stream category switch (the old bug:
 * switching the category mid-clip killed didJustFinish, so the call never
 * re-listened).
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
 * Set the audio session for the SPEAKING phase according to the speaker toggle.
 *
 *   speakerOn=false → PlayAndRecord (iOS routes to the EARPIECE — phone-call
 *                     style, the call's default; see reassertRecordSession).
 *   speakerOn=true  → Playback-only (iOS routes to the LOUDSPEAKER). expo-av
 *                     never sets AVAudioSessionCategoryOptionDefaultToSpeaker,
 *                     so dropping allowsRecordingIOS is the ONLY way to force
 *                     the speaker.
 *
 * Safe to use playback-only while Solon speaks: the mic is deliberately OFF
 * during playback (no AEC → no speak-to-interrupt detector), and the next
 * listen re-asserts a record-capable session itself (startListening →
 * prepareCallAudioSession(true)). The session is still set ONCE, before
 * playback, and kept constant for the whole clip — flipping the category
 * mid-clip is what interrupted playback in the old re-listen bug, which is
 * also why a speaker toggle during speech only applies from the next reply.
 */
export async function setSpeakingAudioSession(speakerOn: boolean): Promise<void> {
    await prepareCallAudioSession(!speakerOn);
}

/**
 * Tear the call down: stop any recording, stop TTS playback, and release the
 * recording audio session.
 */
export async function endCallTeardown(): Promise<void> {
    await cancelListening();
    await stopVoicePlayback();
    // Explicitly RELEASE the background audio session — prepareCallAudioSession
    // would re-claim it. Holding "audio" background mode after the call has
    // ended would keep the app alive (and the orange mic indicator lit) for no
    // reason, which is both a battery drain and an App Store review problem.
    await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        staysActiveInBackground: false,
    }).catch(() => {});
}
