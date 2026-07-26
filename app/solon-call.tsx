// app/solon-call.tsx
// Full-screen "phone call with Solon" — context-aware, multi-turn voice call.
//
// Pipeline (all reused, client-orchestrated):
//   STT    → lib/voice/whisper.ts   (via runVoiceTurn)
//   brain  → lib/gemini_v2.ts       (getAtlasResponse, persona 'solon' — SAME
//                                     brain + data as the text Solon chat)
//   TTS    → lib/voice/tts.ts       (streaming playVoiceTts / stopVoicePlayback)
//
// Flow:
//   connecting (build finance context) → Listening → (silence) → Processing →
//   Speaking (streaming TTS) → Listening → … → idle
//
// On mount we build the SAME AtlasFinancialContext the text chat uses so Solon
// can actually see the user's pots, cards, obligations, net worth, etc., then
// carry a rolling history across turns. Tap-the-orb is the only cut-in while
// Solon speaks (no speak-to-interrupt — expo-av has no AEC). Pro-gating + daily
// STT/TTS budgets are inherited from the reused whisper-stt / tts-stream pipeline;
// classifyVoiceError decides whether an error is fatal (hang up) or transient
// (retry with backoff).

import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useNavigation } from '@react-navigation/native';
import { ChevronDown, ChevronUp, Mic, MicOff, PhoneOff, Send, Volume2, ExternalLink } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Text } from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ParticleOrb } from '../components/ParticleOrb';
import { ProPaywallModal } from '../components/ProPaywallModal';
import { SolonCallRecoveryPanel } from '../components/solon/SolonCallRecoveryPanel';
import { Analytics, markActivatedOnce } from '../lib/analytics';
import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS } from '../lib/featureNudges';
import { redeemPendingReferral } from '../lib/referral';
import { translateUiString } from '../lib/i18n/translationStore';
import { buildAtlasContext } from '../lib/atlasContext';
import type { AtlasFinancialContext, ShopSuggestion } from '../lib/gemini_v2';
import { supabase } from '../lib/supabase';
import {
    type CallState,
    type ChatTurn,
    type SpeechEvidence,
    type VoiceTurnResult,
    appendTurn,
    brainTurn,
    cancelListening,
    classifyVoiceError,
    endCallTeardown,
    forceSendListening,
    isAffirmativeReply,
    isBackgroundAudioSupported,
    looksLikeSilenceHallucination,
    setSpeakingAudioSession,
    shopCheckTurn,
    startListening,
    transcribeTurn,
    warmUpVoicePipeline,
    THINKING_FILLER_DELAY_MS,
} from '../lib/solonCall';
import { openShopSuggestion } from '../lib/solon/shopLinks';
import {
    canContinueCallInBackground,
    startCallForegroundService,
    stopCallForegroundService,
} from '../lib/solon/callForegroundService';
import { saveCallTranscript, type SolonCallTranscript, type SolonTranscriptTurn } from '../lib/solonTranscript';
import { resolveLanguage } from '../lib/languageService';
import { DEFAULT_LANGUAGE, type LanguageCode } from '../constants/i18n/languages';
import {
    appendRevealedChunk,
    buildVoiceAccessibilityAnnouncement,
    mapStateToHaptic,
    nextNoSpeechAction,
    normalizeVoiceErrorSubtitle,
    shouldOfferVoiceValueMomentPaywall,
    shouldResumeListeningOnUnmute,
    speakingEnvelope,
    type VoiceErrorKind,
} from '../lib/voiceTurnLogic';
import {
    isVoicePlaybackActive,
    playVoiceTtsChunked,
    stopVoicePlayback,
    subscribeVoicePlaybackEnd,
} from '../lib/voice/tts';
import { makeSpeakable } from '../lib/voice/speakableText';
import { getVoiceString } from '../lib/voice/voiceStrings';

const MAX_CONSECUTIVE_ERRORS = 3;
const RETRY_BACKOFF_MS = 800;
const BACKGROUND_END_MS = 3 * 60 * 1000;

export default function SolonCall() {
    const insets = useSafeAreaInsets();
    const navigation = useNavigation();
    // The chat screen passes ?freeCall=1 when this is the user's one free Solon
    // call (free user, first 7 days). The free call is a peak value moment, so
    // on hang-up we warmly ask "Want this every day?" once (growth plan #8).
    const params = useLocalSearchParams<{ freeCall?: string }>();
    const isFreeCall = params.freeCall === '1';
    const [valuePaywallVisible, setValuePaywallVisible] = useState(false);
    const [gatePaywallVisible, setGatePaywallVisible] = useState(false);
    const [state, setState] = useState<CallState>('connecting');
    const [lastTurn, setLastTurn] = useState<VoiceTurnResult | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [fatalErrorKind, setFatalErrorKind] = useState<VoiceErrorKind | null>(null);
    const [recoveryVisible, setRecoveryVisible] = useState(false);
    const [level, setLevel] = useState(-160);
    const [muted, setMuted] = useState(false);
    // Speakerphone: routes Solon's voice to the LOUDSPEAKER instead of the
    // earpiece. iOS routing is category-driven (see setSpeakingAudioSession),
    // so the toggle takes effect when the next speaking phase sets its session.
    const [speakerOn, setSpeakerOn] = useState(false);
    const [turnCount, setTurnCount] = useState(0);
    // Solon's reply, revealed sentence-by-sentence as each TTS chunk starts
    // (the "karaoke" caption) instead of popping in all at once after the turn.
    const [revealedText, setRevealedText] = useState('');
    // Synthesized orb energy while Solon speaks (expo-av exposes no playback
    // amplitude, so we animate a speech-cadence envelope + per-sentence kick).
    const [speakingEnergy, setSpeakingEnergy] = useState(0.5);
    const [callPrompt, setCallPrompt] = useState<string | null>(null);
    const [reduceMotion, setReduceMotion] = useState(false);
    // Shop-check suggestions for the CURRENTLY shown transcript card turn
    // (Unit C2). Cleared whenever a fresh non-check turn is shown.
    const [checkSuggestions, setCheckSuggestions] = useState<ShopSuggestion[] | null>(null);
    // The transcript is COLLAPSED by default — a call should look like a call,
    // not a chat log. The orb and the state label carry it; the text is one tap
    // away via "More" for anyone who wants to read along. Deliberately NOT
    // persisted: each call starts clean, matching the phone-call metaphor.
    const [transcriptExpanded, setTranscriptExpanded] = useState(false);

    const activeRef = useRef(true);                       // false once the user ends the call
    const allowExitRef = useRef(false);                   // true once teardown + paywall handled
    const endingRef = useRef(false);                       // prevents double end-call from swipe + button
    const mutedRef = useRef(false);                       // mirror of `muted` for callbacks
    const speakerRef = useRef(false);                     // mirror of `speakerOn` for callbacks
    const stateRef = useRef<CallState>('connecting');
    const bgPausedRef = useRef(false);                    // suppress metering while backgrounded
    const bgAtRef = useRef<number | null>(null);
    const bgResumeListeningRef = useRef(false);
    const noSpeechCountRef = useRef(0);
    const consecutiveErrorsRef = useRef(0);
    // Analytics tallies for the single solon_call_ended event fired from the
    // unmount teardown. Refs (not state) because the teardown runs inside a
    // []-effect cleanup closure, where state would be stale at mount values.
    const callStartRef = useRef(0);
    const turnCountRef = useRef(0);
    const errorCountRef = useRef(0);
    const endReasonRef = useRef<'user' | 'fatal' | 'unmount'>('unmount');
    const historyRef = useRef<ChatTurn[]>([]);            // rolling conversation memory
    const ctxRef = useRef<AtlasFinancialContext | null>(null);
    // The in-flight finance-context build, kicked off at mount. Listening starts
    // IMMEDIATELY (no "connecting" wait); the first turn's brain phase awaits
    // this same promise, so it always gets the user's REAL context — never the
    // anonymous fallback — while the build cost hides under the user's first
    // utterance instead of being paid as dead air up front.
    const ctxPromiseRef = useRef<Promise<void> | null>(null);
    // Cached transcript of the in-flight turn so a transient BRAIN failure can
    // retry without re-recording / re-transcribing (no double STT commit).
    const pendingTranscriptRef = useRef<string | null>(null);
    // Pending retry timer so mute / end / unmount can cancel it deterministically
    // instead of relying on activeRef/listenGuardRef to absorb a stray re-listen.
    const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Previous call state, for genuine-transition haptics (mapStateToHaptic).
    const prevStateRef = useRef<CallState | null>(null);
    // Orb speaking-envelope phase + decaying per-chunk pulse.
    const speakingPhaseRef = useRef(0);
    const chunkPulseRef = useRef(0);
    const languageRef = useRef<LanguageCode>(DEFAULT_LANGUAGE);
    const fillerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const fillerSpokenThisTurnRef = useRef(false);
    const fillerPromiseRef = useRef<Promise<void> | null>(null);
    const lastA11yAnnouncementRef = useRef<string | null>(null);
    const a11yPrevStateRef = useRef<CallState | null>(null);
    // Once a fatal Pro/budget recovery has offered its upgrade path, this call
    // must never chain into the separate post-call value-moment paywall.
    const recoveryUpgradeOfferedRef = useRef(false);

    // ── Unit C3: persisted call transcript ───────────────────────────────────
    // Every non-filler/prompt/greeting turn (user utterance, Solon reply, and
    // any shop-check reply with its suggestions) is accumulated here for the
    // whole call. Saved once on call end (user hang-up OR fatal error) if
    // there's at least one turn — never blocks teardown itself; see
    // buildAndSaveTranscript. transcriptSavedRef guards against a double-save
    // when multiple exit paths (button, swipe-dismiss → handleEndCall, fatal,
    // final unmount) all run in sequence.
    const transcriptTurnsRef = useRef<SolonTranscriptTurn[]>([]);
    const transcriptSavedRef = useRef(false);
    // True when the user tap-interrupted the CURRENT playback. Reset before a
    // shop-check verdict is spoken; if set when the verdict ends, the user cut
    // in wanting the mic — the check result is attached to the transcript
    // silently instead of being force-spoken at them (tap-to-interrupt
    // contract: a tap always yields a clean turn to speak).
    const tapInterruptRef = useRef(false);
    // A live "want me to find cheaper options?" offer. Solon now ASKS before
    // searching when a purchase busts the user's numbers (server rule
    // solonShopRuleBlock sets check_request.ask_first), so the item is parked
    // here until the next utterance answers. A plain "yes" runs the search
    // straight away — skipping a whole brain round trip — while anything else
    // clears the offer and goes to the brain, which has the full history and
    // handles "no thanks" or a change of subject naturally.
    const pendingOfferRef = useRef<{ item: string; estPrice: number | null } | null>(null);
    // Set by handleEndCall when it has already saved >=1 turn, so the deferred
    // value-moment paywall's onClose knows whether to route to the transcripts
    // screen once dismissed (navigation was deferred, not the save itself).
    const pendingTranscriptNavRef = useRef(false);

    // Single-recorder discipline: only ONE listen may be active at a time.
    // `listenGuardRef` prevents double-entry from racing callbacks.
    const listenGuardRef = useRef(false);
    // Unsubscriber for the one-shot playback-end listener armed per spoken turn.
    const playbackEndUnsubRef = useRef<(() => void) | null>(null);

    // ── Forward declaration plumbing ─────────────────────────────────────────
    // beginListening, processTurn and speakTurn are mutually recursive (a turn
    // leads to speaking, speaking's end leads back to listening, a barge-in
    // leads back to a turn). Hold them in refs so each callback can reference
    // the others without a declaration-order problem.
    const beginListeningRef = useRef<() => void>(() => {});
    const processTurnRef = useRef<
        (uri: string, durationMs: number, evidence: SpeechEvidence) => Promise<void>
    >(async () => {});
    const speakTextRef = useRef<(text: string, opts?: SpeakTextOpts) => Promise<void>>(async () => {});
    const handleEndCallRef = useRef<() => Promise<void>>(async () => {});
    const maybeShowSolonValuePaywallRef = useRef<() => Promise<boolean>>(async () => false);

    type SpeakTextOpts = {
        isGreeting?: boolean;
        /** Filler / still-there prompts — no turn tally or caption card. */
        isPrompt?: boolean;
        resumeListeningOnEnd?: boolean;
    };

    // Tear down whatever playback-end subscription is currently armed.
    const clearPlaybackEndSub = useCallback(() => {
        if (playbackEndUnsubRef.current) {
            playbackEndUnsubRef.current();
            playbackEndUnsubRef.current = null;
        }
    }, []);

    // Cancel a pending retry timer (mute / end / unmount must stop a scheduled
    // re-listen so it can't fire after the user has moved on).
    const clearRetryTimer = useCallback(() => {
        if (retryTimerRef.current) {
            clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
        }
    }, []);

    // Schedule a single re-listen after a transient error backoff, replacing any
    // previously-pending one. Centralised so it is always cancellable.
    const scheduleReListen = useCallback((delayMs: number) => {
        clearRetryTimer();
        retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            if (activeRef.current && !mutedRef.current) beginListeningRef.current();
        }, delayMs);
    }, [clearRetryTimer]);

    // Persist the accumulated transcript once, if there's at least one turn.
    // Idempotent via transcriptSavedRef — safe to call from multiple exit
    // paths (user hang-up, fatal, final unmount) without double-saving.
    // Storage write is small (AsyncStorage) so callers that need to know
    // whether a saved transcript exists before navigating (handleEndCall) can
    // safely await this; other callers (hangUpFatal, unmount) fire-and-forget.
    const buildAndSaveTranscript = useCallback(async (): Promise<boolean> => {
        if (transcriptSavedRef.current) return transcriptTurnsRef.current.length > 0;
        transcriptSavedRef.current = true;
        const turns = transcriptTurnsRef.current;
        if (turns.length === 0) return false;
        const transcript: SolonCallTranscript = {
            id: `${callStartRef.current || Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            startedAt: callStartRef.current || Date.now(),
            endedAt: Date.now(),
            turns,
        };
        try {
            await saveCallTranscript(transcript);
        } catch {
            // Best-effort — losing a transcript is never worth surfacing an error.
        }
        return true;
    }, []);

    // A new TTS chunk started: append its sentence to the caption + kick the orb.
    const onSolonChunkStart = useCallback((_index: number, sentence: string) => {
        setRevealedText((prev) => appendRevealedChunk(prev, sentence));
        chunkPulseRef.current = 1; // decays in the speaking-envelope interval
        Haptics.selectionAsync().catch(() => {});
    }, []);

    const exitCallAfterRecovery = useCallback(async () => {
        setRecoveryVisible(false);
        setGatePaywallVisible(false);
        if (
            !recoveryUpgradeOfferedRef.current &&
            isFreeCall &&
            turnCountRef.current >= 1 &&
            await maybeShowSolonValuePaywallRef.current()
        ) {
            return;
        }
        allowExitRef.current = true;
        router.back();
    }, [isFreeCall]);

    // Fatal error → in-call recovery surface (no native Alert / immediate navigation).
    const hangUpFatal = useCallback(async (message: string, kind?: VoiceErrorKind) => {
        activeRef.current = false;
        endReasonRef.current = 'fatal';
        const freeCallExpired = isFreeCall && kind === 'pro';
        const displayMessage = freeCallExpired
            ? translateUiString('Your free call has ended')
            : message;
        if (kind === 'pro' || kind === 'budget') {
            recoveryUpgradeOfferedRef.current = true;
        }
        setFatalErrorKind(kind ?? null);
        setRecoveryVisible(true);
        setState('error');
        setErrorMessage(displayMessage);
        clearPlaybackEndSub();
        clearRetryTimer();
        await endCallTeardown().catch(() => {});
        // Fire-and-forget — a fatal ending must never wait on a storage write.
        void buildAndSaveTranscript();
    }, [clearPlaybackEndSub, clearRetryTimer, isFreeCall, buildAndSaveTranscript]);

    const handleRecoveryClose = useCallback(() => {
        void exitCallAfterRecovery();
    }, [exitCallAfterRecovery]);

    const handleRecoveryUpgrade = useCallback(() => {
        recoveryUpgradeOfferedRef.current = true;
        setGatePaywallVisible(true);
    }, []);

    // Map a thrown error to fatal-hangup vs transient-retry. Shared by the
    // recorder, STT and brain phases so all three honour the consecutive-error
    // budget + backoff. (Declared before beginListening, which routes its
    // recorder failures here.)
    const handleTurnError = useCallback(async (err: unknown, onRetry: () => void) => {
        if (!activeRef.current) return;
        const e = classifyVoiceError(err);
        if (e.fatal) {
            await hangUpFatal(e.message, e.kind);
            return;
        }
        consecutiveErrorsRef.current += 1;
        errorCountRef.current += 1;
        setErrorMessage(e.message);
        setState('error');
        if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
            await hangUpFatal(
                e.kind === 'server' ? e.message : 'Too many consecutive errors. Hanging up.',
                e.kind === 'server' ? 'server' : undefined,
            );
            return;
        }
        clearRetryTimer();
        retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null;
            if (activeRef.current && !mutedRef.current) onRetry();
        }, RETRY_BACKOFF_MS);
    }, [hangUpFatal, clearRetryTimer]);

    const playStillTherePrompt = useCallback(async () => {
        if (!activeRef.current || mutedRef.current) return;
        const msg = translateUiString('Still there?');
        setCallPrompt(msg);
        setState('speaking');
        await setSpeakingAudioSession(speakerRef.current).catch(() => {});
        if (!activeRef.current) return;
        try {
            await playVoiceTtsChunked(makeSpeakable(msg, {
                language: languageRef.current,
                currencyCode: ctxRef.current?.currency_code,
            }), {
                keepRecordingMode: true,
            });
        } catch {
            // Best-effort — the subtitle still shows the prompt.
        }
        setCallPrompt(null);
        if (activeRef.current && !mutedRef.current) beginListeningRef.current();
    }, []);

    const handleNoSpeech = useCallback(() => {
        listenGuardRef.current = false;
        if (!activeRef.current || mutedRef.current) return;
        noSpeechCountRef.current += 1;
        const action = nextNoSpeechAction(noSpeechCountRef.current);
        if (action === 'end') {
            void handleEndCallRef.current();
            return;
        }
        if (action === 'prompt') {
            void playStillTherePrompt();
            return;
        }
        beginListeningRef.current();
    }, [playStillTherePrompt]);

    // ── The auto-loop ────────────────────────────────────────────────────────
    const beginListening = useCallback(() => {
        if (!activeRef.current || mutedRef.current) return;
        // Guard against double-entry (barge-in interrupt racing the
        // playback-end listener). Only one recorder may be live.
        if (listenGuardRef.current) return;
        listenGuardRef.current = true;

        setState('listening');
        setErrorMessage(null);

        // Recorder failures go through the SAME classify → backoff-retry →
        // consecutive-budget → hang-up path as STT/brain errors. (Previously they
        // parked the call in 'error' with no retry and no hang-up — a mic
        // permission denial or a recorder hiccup stranded the screen until the
        // user ended the call themselves.)
        void startListening({
            onLevel: (db) => {
                if (!bgPausedRef.current) setLevel(db);
            },
            onSilence: (uri, durationMs, evidence) => {
                listenGuardRef.current = false;
                if (!activeRef.current) return;
                // Deliberately does NOT reset noSpeechCountRef — a clip that
                // turns out to be room noise (rejected by the hallucination
                // guard in processTurn) must still count toward the
                // still-there / auto-end tally. Resetting here let ambient
                // noise keep a call alive indefinitely. processTurn resets it
                // once a transcript actually survives the guard.
                void processTurnRef.current(uri, durationMs, evidence);
            },
            onNoSpeech: handleNoSpeech,
            onError: (err) => {
                listenGuardRef.current = false;
                void handleTurnError(err, () => beginListeningRef.current());
            },
        }).catch((err) => {
            listenGuardRef.current = false;
            void handleTurnError(err, () => beginListeningRef.current());
        });
    }, [handleTurnError, handleNoSpeech]);

    const clearFillerTimer = useCallback(() => {
        if (fillerTimerRef.current) {
            clearTimeout(fillerTimerRef.current);
            fillerTimerRef.current = null;
        }
    }, []);

    const waitForPlaybackEnd = useCallback((): Promise<void> => {
        if (!isVoicePlaybackActive()) return Promise.resolve();
        return new Promise((resolve) => {
            const unsub = subscribeVoicePlaybackEnd(() => {
                unsub();
                resolve();
            });
        });
    }, []);

    // Speak any TTS text (reply, greeting, filler, still-there). Shared playback
    // path so interrupt handling and audio session setup stay consistent.
    //
    // The audio session is set to PlayAndRecord ONCE here, BEFORE playback, and
    // kept constant for the whole turn (playVoiceTts gets keepRecordingMode so it
    // never flips it): the clip actually finishes → didJustFinish → playback-end
    // → re-listen fires. There is NO speak-to-interrupt detector (expo-av has no
    // AEC — the mic would hear Solon and self-trigger); the user cuts in by
    // tapping the orb, which stops playback → playback-end → a fresh listen.
    // NOTE: we deliberately do NOT bail on mutedRef here. Mute is mic-only —
    // Solon should still speak his reply through a mute (you just won't be
    // recorded). The playback-end re-listen won't grab the mic while muted.
    const speakText = useCallback(async (rawText: string, opts: SpeakTextOpts = {}) => {
        if (!activeRef.current) return;

        const isGreeting = opts.isGreeting === true;
        const isPrompt = opts.isPrompt === true;
        const resumeListening = opts.resumeListeningOnEnd !== false;

        if (!isGreeting && !isPrompt) {
            consecutiveErrorsRef.current = 0;
        }
        if (!isPrompt) {
            setRevealedText('');
        }
        chunkPulseRef.current = 0;
        setState('speaking');

        await setSpeakingAudioSession(speakerRef.current).catch(() => {});
        if (!activeRef.current) return;

        clearPlaybackEndSub();
        let ended = false;
        const onEnd = () => {
            if (ended) return;
            ended = true;
            clearPlaybackEndSub();
            void cancelListening()
                .catch(() => {})
                .finally(() => {
                    if (!activeRef.current) return;
                    if (resumeListening) {
                        if (mutedRef.current) {
                            setState('listening');
                            return;
                        }
                        beginListeningRef.current();
                        return;
                    }
                    if (pendingTranscriptRef.current != null) {
                        setState('processing');
                    }
                });
        };
        playbackEndUnsubRef.current = subscribeVoicePlaybackEnd(onEnd);

        const onChunkStart = isPrompt
            ? undefined
            : onSolonChunkStart;

        try {
            await playVoiceTtsChunked(
                makeSpeakable(rawText, {
                    language: languageRef.current,
                    currencyCode: ctxRef.current?.currency_code,
                }),
                {
                    keepRecordingMode: true,
                    onChunkStart,
                },
            );
        } catch (err) {
            clearPlaybackEndSub();
            await cancelListening().catch(() => {});
            // Muted: we won't retry/re-listen now (unmute recovers), so drop to a
            // muted-idle — otherwise state stays 'speaking' and the orb keeps
            // pretending Solon is talking while he's silent and the mic is off.
            if (mutedRef.current) {
                if (activeRef.current) setState('listening');
                return;
            }
            if (isGreeting || isPrompt) {
                if (activeRef.current && resumeListening) beginListeningRef.current();
                else if (activeRef.current) setState('processing');
                return;
            }
            const e = classifyVoiceError(err);
            if (e.fatal) {
                await hangUpFatal(e.message, e.kind);
                return;
            }
            consecutiveErrorsRef.current += 1;
            errorCountRef.current += 1;
            setErrorMessage(e.message);
            if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
                await hangUpFatal(
                    e.kind === 'server' ? e.message : 'Too many consecutive errors. Hanging up.',
                    e.kind === 'server' ? 'server' : undefined,
                );
                return;
            }
            scheduleReListen(RETRY_BACKOFF_MS);
        }
    }, [clearPlaybackEndSub, hangUpFatal, onSolonChunkStart, scheduleReListen]);

    useEffect(() => { speakTextRef.current = speakText; }, [speakText]);

    // Speak Solon's reply, then ALWAYS return to listening when it ends.
    //
    // The audio session is set to PlayAndRecord ONCE here, BEFORE playback, and
    // kept constant for the whole turn (playVoiceTts gets keepRecordingMode so it
    // never flips it). That single change fixes BOTH reported bugs: (a) the clip
    // actually finishes → didJustFinish → playback-end → re-listen fires; and
    // (b) the barge-in mic detector can run during playback. The previous code
    // flipped the session mid-playback, which interrupted the clip (no
    // didJustFinish → never re-listened) and thrashed the mic (no interrupt).
    const speakTurn = useCallback(async (
        turn: VoiceTurnResult,
        opts?: { isGreeting?: boolean; resumeListeningOnEnd?: boolean },
    ) => {
        if (!activeRef.current) return;

        const isGreeting = opts?.isGreeting === true;
        // A pending shop check (Unit C2) keeps the mic closed after the verdict
        // — the check runs and speaks its own result before re-listening.
        const resumeListeningOnEnd = opts?.resumeListeningOnEnd !== false;
        historyRef.current = turn.history;
        if (!isGreeting) {
            setLastTurn(turn);
            turnCountRef.current += 1;
            setTurnCount((n) => n + 1);
        }
        await speakText(turn.transcript_out, { isGreeting, resumeListeningOnEnd });
    }, [speakText]);

    // Speak the outcome of a shop check and hand the mic back. Shared by both
    // routes into a search — the auto path (user had already asked for options,
    // so the search runs WHILE Solon speaks his verdict) and the consent path
    // (Solon asked first and the user said yes) — so the result is logged,
    // rendered and spoken identically whichever way it was reached.
    //
    // Takes an already-created promise rather than the search arguments: the
    // auto path must kick the search off BEFORE it starts speaking, to hide the
    // latency under the verdict playback.
    const deliverShopCheck = useCallback(async (
        checkPromise: Promise<{ text_reply: string; suggestions: ShopSuggestion[] } | null>,
    ) => {
        // Orb shows "thinking" (not a frozen "Speaking…") while the grounded
        // search finishes.
        setState('processing');
        const checkResult = await checkPromise;
        if (!activeRef.current) return; // user hung up mid-check — drop silently

        if (checkResult) {
            historyRef.current = appendTurn(historyRef.current, 'model', checkResult.text_reply);
            transcriptTurnsRef.current.push({
                role: 'solon',
                text: checkResult.text_reply,
                at: Date.now(),
                suggestions: checkResult.suggestions,
            });
            setLastTurn((prev) => (prev ? { ...prev, transcript_out: checkResult.text_reply } : prev));
            setCheckSuggestions(checkResult.suggestions.length > 0 ? checkResult.suggestions : null);
            await speakText(checkResult.text_reply, { resumeListeningOnEnd: true });
            return;
        }
        // Timeout/error — a flaky search must never look like a call error: no
        // consecutiveErrorsRef bump, just a graceful spoken line and resume.
        const fallback = getVoiceString('shopCheckFail', languageRef.current);
        transcriptTurnsRef.current.push({ role: 'solon', text: fallback, at: Date.now() });
        await speakText(fallback, { resumeListeningOnEnd: true });
    }, [speakText]);

    // Run one turn: STT (once) → context-aware Solon → reply, then speak it. A
    // transient BRAIN failure retries the brain with the SAME transcript (no
    // re-record, no second STT commit); an STT failure re-listens.
    const processTurn = useCallback(async (
        uri: string,
        durationMs: number,
        evidence: SpeechEvidence,
    ) => {
        if (!activeRef.current) return;
        await cancelListening();
        clearPlaybackEndSub();
        clearRetryTimer();
        setState('processing');

        // The context build runs CONCURRENTLY with the first listen (see mount
        // effect); usually it has long finished by the time the user stops
        // talking. If the first utterance was very quick, wait for the same
        // build here — never rebuild anonymously, which would hand Solon a
        // minimal context with the user's finances missing.
        if (!ctxRef.current && ctxPromiseRef.current) {
            await ctxPromiseRef.current;
            if (!activeRef.current) return;
        }
        // buildAtlasContext is contractually non-throwing (always returns a
        // structurally-complete context, minimal on failure). Guard defends a
        // theoretical null by rebuilding a real minimal context rather than
        // casting `{}` — an empty object would make getAtlasResponse read
        // .currency_symbol / .wallet_balance.toFixed on undefined.
        if (!ctxRef.current) {
            ctxRef.current = await buildAtlasContext('');
            if (!activeRef.current) return;
        }

        // ── STT phase ───────────────────────────────────────────────────────
        let transcript: string;
        let noSpeechProb: number | null = null;
        let avgLogprob: number | null = null;
        try {
            const stt = await transcribeTurn(uri, durationMs);
            transcript = stt.text;
            noSpeechProb = stt.noSpeechProb;
            avgLogprob = stt.avgLogprob;
        } catch (err) {
            // STT failed → there is nothing to retry with; re-listen.
            await handleTurnError(err, () => beginListeningRef.current());
            return;
        }
        if (!activeRef.current) return;

        // Reject a transcript Whisper invented out of near-silence ("I didn't
        // say anything and it picked up a voice"). Routed through handleNoSpeech,
        // not a bare re-listen: a false pickup is semantically "we heard nothing",
        // so it must advance the still-there → auto-end tally rather than looping
        // forever on room noise. Never counts as a call error.
        if (looksLikeSilenceHallucination(transcript, {
            ...evidence,
            noSpeechProb,
            avgLogprob,
        })) {
            handleNoSpeech();
            return;
        }
        noSpeechCountRef.current = 0;

        // ── Answering a pending "want cheaper options?" offer ───────────────
        // Cleared on ANY reply, not just a yes: leaving it armed would let an
        // unrelated "yes" three turns later fire a stale search for an item the
        // conversation has moved on from.
        const pendingOffer = pendingOfferRef.current;
        if (pendingOffer) {
            pendingOfferRef.current = null;
            if (isAffirmativeReply(transcript) && ctxRef.current) {
                // Straight to the search — no brain round trip. Solon already
                // said everything he needs to; re-asking the model here would
                // just add a second of latency to a question already answered.
                historyRef.current = appendTurn(historyRef.current, 'user', transcript);
                transcriptTurnsRef.current.push({ role: 'user', text: transcript, at: Date.now() });
                setCheckSuggestions(null);
                turnCountRef.current += 1;
                setTurnCount((n) => n + 1);
                await deliverShopCheck(
                    shopCheckTurn(pendingOffer.item, pendingOffer.estPrice, ctxRef.current)
                        .catch(() => null),
                );
                return;
            }
            // Anything else (a no, a new question, a change of subject) falls
            // through to the brain with the offer already cleared.
        }

        pendingTranscriptRef.current = transcript;

        // ── Brain phase (retryable with the cached transcript) ──────────────
        const runBrain = async () => {
            const cached = pendingTranscriptRef.current;
            if (!activeRef.current || !ctxRef.current || cached == null) return;
            setState('processing');
            fillerSpokenThisTurnRef.current = false;
            fillerPromiseRef.current = null;
            clearFillerTimer();
            fillerTimerRef.current = setTimeout(() => {
                fillerTimerRef.current = null;
                if (!activeRef.current || fillerSpokenThisTurnRef.current || pendingTranscriptRef.current == null) return;
                fillerSpokenThisTurnRef.current = true;
                // Capture the playback promise SYNCHRONOUSLY: isVoicePlaybackActive()
                // stays false during the filler's pre-playback network window, so a
                // reply landing in that window would otherwise race the filler on the
                // global chunk session and one of them gets cancelled (possibly the
                // real reply, parking the call in 'speaking').
                fillerPromiseRef.current = speakTextRef.current(
                    getVoiceString('thinkingFiller', languageRef.current),
                    { isPrompt: true, resumeListeningOnEnd: false },
                ).catch(() => {}).finally(() => { fillerPromiseRef.current = null; });
            }, THINKING_FILLER_DELAY_MS);
            try {
                const turn = await brainTurn(cached, historyRef.current, ctxRef.current);
                clearFillerTimer();
                if (!activeRef.current) return;
                pendingTranscriptRef.current = null;
                if (fillerPromiseRef.current) await fillerPromiseRef.current;
                await waitForPlaybackEnd();

                // Unit C3 — log the committed turn (user utterance + Solon's
                // reply) into the persisted call transcript. Fillers/prompts/
                // greetings never reach here, only committed brain turns.
                transcriptTurnsRef.current.push({ role: 'user', text: cached, at: Date.now() });
                transcriptTurnsRef.current.push({ role: 'solon', text: turn.transcript_out, at: Date.now() });
                setCheckSuggestions(null);

                if (turn.checkRequest && ctxRef.current) {
                    const { item, estPrice, askFirst } = turn.checkRequest;

                    if (askFirst) {
                        // Solon ENDED the verdict by asking whether the user
                        // wants alternatives. Park the item and hand the mic
                        // back — searching now would mean reading out options
                        // nobody agreed to, which is exactly the behaviour the
                        // question is there to replace. The search only runs if
                        // the next utterance is a yes (see the consent gate in
                        // processTurn above).
                        pendingOfferRef.current = { item, estPrice };
                        await speakTurn(turn);
                        return;
                    }

                    // Unit C2 — the user had ALREADY asked for options, so Solon
                    // promised to look ("give me a second"). Kick the search off
                    // IMMEDIATELY, WHILE he speaks the verdict, then speak the
                    // result once the verdict finishes.
                    // Catch attached at CREATION, not at the later await — the
                    // search runs for the whole verdict playback, and a fast
                    // rejection (e.g. instant network failure) would otherwise
                    // sit unhandled for seconds (RN's unhandled-rejection
                    // warning; the null result is the handled failure path).
                    const checkPromise: Promise<{ text_reply: string; suggestions: ShopSuggestion[] } | null> =
                        shopCheckTurn(item, estPrice, ctxRef.current).catch(() => null);

                    tapInterruptRef.current = false;
                    await speakTurn(turn, { resumeListeningOnEnd: false });
                    if (!activeRef.current) return; // user hung up mid-verdict — drop silently

                    if (tapInterruptRef.current) {
                        // User cut the verdict off — they want the mic, not a
                        // forced result readout. Open the mic now; when the
                        // search lands, attach it SILENTLY to the history,
                        // transcript, and suggestion card so nothing is lost.
                        void checkPromise.then((res) => {
                            if (!activeRef.current || !res) return;
                            historyRef.current = appendTurn(historyRef.current, 'model', res.text_reply);
                            transcriptTurnsRef.current.push({
                                role: 'solon',
                                text: res.text_reply,
                                at: Date.now(),
                                suggestions: res.suggestions,
                            });
                            setCheckSuggestions(res.suggestions.length > 0 ? res.suggestions : null);
                        });
                        if (!mutedRef.current) beginListeningRef.current();
                        else setState('listening');
                        return;
                    }

                    await deliverShopCheck(checkPromise);
                    return;
                }

                await speakTurn(turn);
            } catch (err) {
                clearFillerTimer();
                // Don't let the error path re-open the mic while the filler is still
                // audible (no AEC — Solon would hear himself).
                if (fillerPromiseRef.current) await fillerPromiseRef.current;
                await waitForPlaybackEnd();
                await handleTurnError(err, () => { void runBrain(); });
            }
        };
        await runBrain();
    // speakText is no longer a dependency: the shop-check result is spoken by
    // deliverShopCheck now, so processTurn only reaches TTS via speakTurn.
    }, [clearFillerTimer, clearPlaybackEndSub, clearRetryTimer, speakTurn, handleTurnError, handleNoSpeech, deliverShopCheck, waitForPlaybackEnd]);

    // Keep the refs pointed at the latest callbacks.
    useEffect(() => { beginListeningRef.current = beginListening; }, [beginListening]);
    useEffect(() => { processTurnRef.current = processTurn; }, [processTurn]);
    useEffect(() => { stateRef.current = state; }, [state]);

    // Leaving the app used to KILL the in-flight listen and end the call after
    // 3 minutes away. A call shouldn't behave like that: on a binary with the
    // "audio" background mode (see prepareCallAudioSession) the loop keeps
    // running, so Solon keeps talking and keeps hearing the user while they're
    // in another app. We only stop pushing the dB meter into React state, which
    // is pure UI nobody can see while backgrounded.
    //
    // An ABANDONED background call still ends itself: with no speech coming in,
    // the existing no-speech tally reaches its "Still there?" prompt and then
    // hangs up — the same guard a foregrounded silent call gets.
    //
    // On a binary WITHOUT the background mode (JS shipped over-the-air ahead of
    // a native rebuild) the audio session can't survive backgrounding at all, so
    // we keep the original cancel-and-resume behaviour.
    const pauseForBackground = useCallback(async () => {
        bgPausedRef.current = true;
        // Android needs the microphone foreground service on top of the audio
        // session before the mic survives backgrounding — see
        // canContinueCallInBackground.
        if (canContinueCallInBackground(isBackgroundAudioSupported())) {
            bgResumeListeningRef.current = false;
            return;
        }
        bgResumeListeningRef.current = stateRef.current === 'listening' && !mutedRef.current;
        if (stateRef.current === 'listening') {
            listenGuardRef.current = false;
            clearRetryTimer();
            pendingTranscriptRef.current = null;
            await cancelListening().catch(() => {});
        }
    }, [clearRetryTimer]);

    // ── Mount: start listening NOW, build the finance context in parallel ────
    useEffect(() => {
        activeRef.current = true;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

        // Solon was completely dark in analytics. Mark the call attempt and treat
        // reaching the voice agent as an activation moment (it's the headline
        // differentiator); no-ops if the user already activated elsewhere.
        callStartRef.current = Date.now();
        // Boot the STT / brain / TTS edge functions NOW so the first turn doesn't
        // pay Deno cold-start on top of its own latency (the "slow at first, then
        // it got better" symptom). Zero-cost CORS preflights; never awaited.
        warmUpVoicePipeline();
        // Claim the Android microphone foreground service NOW, while the screen
        // is unambiguously foregrounded. It cannot be started reactively from
        // the AppState 'background' handler: Android 12+ rejects a foreground
        // service started from the background (ForegroundServiceStartNotAllowed),
        // so by the time we knew we needed it, it would be too late to get it.
        // No-op on iOS, and a failure here just degrades to foreground-only
        // calling via canContinueCallInBackground.
        void startCallForegroundService();
        Analytics.solonCallStarted({ is_free_call: isFreeCall });
        void markActivatedOnce('solon_call');
        // Activation just fired — redeem any pending referral so the reward is
        // credited on activation, not install (growth plan #6).
        void redeemPendingReferral({ force: true });

        // Kick off the context build in the background. processTurn awaits this
        // promise before the brain phase, so the first turn still sees the real
        // finances — the build just overlaps the user's first utterance instead
        // of holding the call in "connecting" first.
        ctxPromiseRef.current = (async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                // buildAtlasContext never throws — degrades to a minimal valid
                // context on failure, so the call still works with partial data.
                ctxRef.current = await buildAtlasContext(user?.id ?? '');
            } catch {
                // Even getUser failing shouldn't block the call; fall back to a
                // built (minimal) context so Solon can still chat.
                ctxRef.current = await buildAtlasContext('');
            }
        })();

        // Solon speaks first so the call doesn't open on dead air, then listens.
        // Language + context build run concurrently — neither blocks the other.
        void (async () => {
            try {
                const lang = await resolveLanguage();
                languageRef.current = lang.code;
            } catch {
                languageRef.current = DEFAULT_LANGUAGE;
            }
            if (!activeRef.current) return;
            await speakTextRef.current(
                getVoiceString('greeting', languageRef.current),
                { isGreeting: true, resumeListeningOnEnd: true },
            );
        })();

        return () => {
            activeRef.current = false;
            listenGuardRef.current = false;
            if (retryTimerRef.current) {
                clearTimeout(retryTimerRef.current);
                retryTimerRef.current = null;
            }
            if (fillerTimerRef.current) {
                clearTimeout(fillerTimerRef.current);
                fillerTimerRef.current = null;
            }
            if (playbackEndUnsubRef.current) {
                playbackEndUnsubRef.current();
                playbackEndUnsubRef.current = null;
            }
            endCallTeardown().catch(() => {});
            // Release the ongoing-call notification + microphone service on the
            // one cleanup path every exit runs through, so a hang-up, a fatal
            // error and a back-gesture all drop it. Idempotent, so the call
            // below can never double-stop.
            void stopCallForegroundService();
            // Unit C3 — defensive catch-all save. handleEndCall / hangUpFatal
            // already save on their own exit paths; transcriptSavedRef makes
            // this a no-op then. This only matters for an exit path that skips
            // both (should not happen, but never blocks unmount — fire-and-forget).
            void buildAndSaveTranscript();
            // Every exit (hang-up button, fatal error, back-gesture) unmounts the
            // screen, so this []-cleanup is the one place that always runs once.
            Analytics.solonCallEnded({
                duration_sec: callStartRef.current
                    ? Math.round((Date.now() - callStartRef.current) / 1000)
                    : 0,
                turns: turnCountRef.current,
                error_count: errorCountRef.current,
                end_reason: endReasonRef.current,
                is_free_call: isFreeCall,
            });
        };
    }, [isFreeCall, buildAndSaveTranscript]);

    // AppState: cancel in-flight listen while backgrounded; resume on return;
    // end gracefully after 3+ minutes away (with free-call paywall when applicable).
    useEffect(() => {
        const sub = AppState.addEventListener('change', (nextState) => {
            if (nextState === 'background' || nextState === 'inactive') {
                if (bgAtRef.current == null) bgAtRef.current = Date.now();
                void pauseForBackground();
                return;
            }
            if (nextState !== 'active') return;

            bgPausedRef.current = false;
            const bgMs = bgAtRef.current != null ? Date.now() - bgAtRef.current : 0;
            bgAtRef.current = null;
            if (!activeRef.current) return;

            // Only the no-background-audio fallback force-ends on a long absence.
            // When the call genuinely kept running there is nothing to recover
            // from — ending it here would hang up on a live conversation.
            if (!canContinueCallInBackground(isBackgroundAudioSupported()) && bgMs > BACKGROUND_END_MS) {
                void handleEndCallRef.current();
                return;
            }

            const shouldResume = bgResumeListeningRef.current
                && !mutedRef.current
                && stateRef.current !== 'speaking'
                && stateRef.current !== 'processing'
                && !isVoicePlaybackActive();
            bgResumeListeningRef.current = false;
            if (shouldResume) beginListeningRef.current();
        });
        return () => sub.remove();
    }, [pauseForBackground]);

    // Haptic cue on GENUINE turn boundaries only (mapStateToHaptic filters out
    // silent re-listen loops and error-retries): a soft tap when it's your turn,
    // a medium tap when Solon starts replying.
    useEffect(() => {
        const prev = prevStateRef.current;
        prevStateRef.current = state;
        if (muted) return;
        const cue = mapStateToHaptic(prev, state);
        if (cue === 'reply') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        else if (cue === 'turn') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }, [state, muted]);

    // Screen-reader: announce meaningful state changes without spamming retries.
    useEffect(() => {
        const previousState = a11yPrevStateRef.current;
        a11yPrevStateRef.current = state;
        // Fatal recovery is announced once by SolonCallRecoveryPanel's assertive
        // live region. Do not duplicate it through the imperative API.
        if (recoveryVisible) return;
        const label = buildVoiceAccessibilityAnnouncement({
            state,
            muted,
            prevState: previousState,
            prevAnnouncement: lastA11yAnnouncementRef.current,
        });
        if (!label) return;
        lastA11yAnnouncementRef.current = label;
        AccessibilityInfo.announceForAccessibility(translateUiString(label));
    }, [state, muted, recoveryVisible]);

    // Respect Reduce Motion — the orb drops its spin/oscillation for a calm glow.
    useEffect(() => {
        let mounted = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .then((v) => { if (mounted) setReduceMotion(v); })
            .catch(() => {});
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setReduceMotion(v));
        return () => { mounted = false; sub?.remove?.(); };
    }, []);

    // Synthesized orb energy while Solon speaks. expo-av exposes no playback
    // amplitude, so we oscillate a speech-cadence envelope and add a decaying
    // "kick" set on each new sentence (onSolonChunkStart) — the orb breathes per
    // sentence instead of sitting at a dead constant. Reduce Motion skips it.
    useEffect(() => {
        // Runs whenever Solon is speaking — INCLUDING while muted, since mute is
        // mic-only and Solon keeps talking, so the orb should stay alive.
        if (state !== 'speaking' || reduceMotion) {
            setSpeakingEnergy(0.5);
            return;
        }
        const id = setInterval(() => {
            speakingPhaseRef.current += 0.45;
            setSpeakingEnergy(speakingEnvelope(speakingPhaseRef.current, chunkPulseRef.current));
            chunkPulseRef.current *= 0.8; // decay the per-chunk kick
        }, 90);
        return () => clearInterval(id);
    }, [state, reduceMotion]);

    // Growth #8 — after the FREE Solon call ends, warmly upsell once. Gated by
    // the shared value-moment nudge key so the user only ever sees one warm
    // paywall across Atlas + Solon, and never again. Returns true when the
    // paywall was shown, so the caller can defer navigating back until it's
    // dismissed. Best-effort: any failure just lets the call exit normally.
    const maybeShowSolonValuePaywall = useCallback(async (): Promise<boolean> => {
        // Only after a FREE call where they actually had a conversation — an
        // instant hang-up isn't a value moment worth upselling. A Pro/budget
        // recovery already offered an upgrade, so never stack a second pitch.
        if (!shouldOfferVoiceValueMomentPaywall({
            isFreeCall,
            turnCount: turnCountRef.current,
            recoveryUpgradeOffered: recoveryUpgradeOfferedRef.current,
        })) return false;
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return false;
            if (await hasSeenNudge(user.id, NUDGE_KEYS.valueMomentPaywall)) return false;
            await markNudgeSeen(user.id, NUDGE_KEYS.valueMomentPaywall, 'acted');
            setValuePaywallVisible(true);
            return true;
        } catch {
            return false;
        }
    }, [isFreeCall]);

    const handleEndCall = useCallback(async () => {
        if (endingRef.current) return;
        endingRef.current = true;
        activeRef.current = false;
        endReasonRef.current = 'user';
        clearRetryTimer();
        clearPlaybackEndSub();
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        await endCallTeardown();
        // Unit C3 — persist the transcript BEFORE navigating (teardown, the
        // actual audio/mic release, has already completed above — this only
        // adds a small AsyncStorage write, not a call-ending delay) so a
        // router.replace to the transcripts screen never races an empty list.
        pendingTranscriptNavRef.current = await buildAndSaveTranscript();
        // If the warm value-moment paywall is shown, defer navigation until it's
        // dismissed (its onClose / onSubscribe route based on pendingTranscriptNavRef).
        if (await maybeShowSolonValuePaywall()) return;
        allowExitRef.current = true;
        if (pendingTranscriptNavRef.current) router.replace('/solon-transcripts');
        else router.back();
    }, [clearPlaybackEndSub, clearRetryTimer, maybeShowSolonValuePaywall, buildAndSaveTranscript]);

    useEffect(() => { handleEndCallRef.current = handleEndCall; }, [handleEndCall]);
    useEffect(() => { maybeShowSolonValuePaywallRef.current = maybeShowSolonValuePaywall; }, [maybeShowSolonValuePaywall]);

    // Swipe-down modal dismiss runs the same end-of-call paywall path as End call.
    useEffect(() => {
        const unsub = navigation.addListener('beforeRemove', (e) => {
            if (allowExitRef.current) return;
            e.preventDefault();
            void handleEndCallRef.current();
        });
        return unsub;
    }, [navigation]);

    // Mute is MIC-ONLY — like muting yourself on a phone call. It silences your
    // microphone (stops the foreground listen + the barge-in mic detector) but
    // does NOT stop Solon: if he's mid-sentence he keeps talking, and you keep
    // hearing him. Unmute resumes listening once Solon isn't currently speaking.
    const handleToggleMute = useCallback(async () => {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        if (mutedRef.current) {
            // Unmute → take the mic back, unless Solon is still talking (the
            // playback-end re-listen resumes then) or a turn is still in setup.
            mutedRef.current = false;
            setMuted(false);
            if (shouldResumeListeningOnUnmute(state, isVoicePlaybackActive())) {
                beginListeningRef.current();
            }
        } else {
            // Mute → turn OFF the mic only: cancel any in-flight recording and the
            // barge-in detector, cancel a pending retry. Crucially we do NOT call
            // stopVoicePlayback — Solon keeps speaking — and we keep the
            // playback-end subscription armed so it can resume once he finishes.
            mutedRef.current = true;
            setMuted(true);
            listenGuardRef.current = false;
            clearRetryTimer();
            // Muting is a clean break for your mic: drop any cached transcript from
            // an in-flight turn so unmute starts fresh (the brain retry, if any,
            // was just cancelled by clearRetryTimer).
            pendingTranscriptRef.current = null;
            await cancelListening();
        }
    }, [state, clearRetryTimer]);

    // Speakerphone toggle. iOS routing is category-driven and the session must
    // stay constant for a whole clip (flipping it mid-playback interrupts the
    // clip — the old never-re-listened bug), so the toggle only flips the flag:
    // the route is applied when the next speaking phase sets its session. A
    // toggle while Solon is mid-reply therefore applies from his NEXT reply.
    const handleToggleSpeaker = useCallback(async () => {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        const next = !speakerRef.current;
        speakerRef.current = next;
        setSpeakerOn(next);
    }, []);

    const handleToggleTranscript = useCallback(async () => {
        await Haptics.selectionAsync().catch(() => {});
        setTranscriptExpanded((v) => !v);
    }, []);

    const handleSendNow = useCallback(async () => {
        // Guard on muted too: while muted, state==='listening' is a muted-idle
        // sentinel (no live recorder), so "Send" must be a no-op.
        if (state !== 'listening' || mutedRef.current) return;
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        forceSendListening();
    }, [state]);

    // RELIABLE tap-to-interrupt: tapping the orb while Solon is speaking always
    // cuts him off. stopVoicePlayback fires playback-end, and the listener
    // starts a fresh foreground listen — giving the user a clean turn to speak.
    const handleTapInterrupt = useCallback(async () => {
        if (state !== 'speaking' || mutedRef.current || !activeRef.current) return;
        tapInterruptRef.current = true;
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        await cancelListening().catch(() => {});
        await stopVoicePlayback().catch(() => {});
    }, [state]);

    // ── Visual mapping ───────────────────────────────────────────────────────
    // `speaking` takes precedence over `muted`: mute is mic-only, so while Solon
    // is talking we keep showing him speak (orb alive) and just flag the mic.
    const stateInfo = (() => {
        if (state === 'speaking') {
            return {
                label: translateUiString('Speaking…'),
                color: '#3B82F6',
                subtitle: callPrompt
                    ?? (muted
                        ? translateUiString('Mic muted — tap the mic to reply')
                        : translateUiString('Tap the orb to cut in')),
            };
        }
        if (muted) {
            return {
                label: translateUiString('Muted'),
                color: '#6B7280',
                subtitle: translateUiString('Tap the mic to talk'),
            };
        }
        switch (state) {
            case 'listening':
                return {
                    label: translateUiString('Listening…'),
                    color: '#10B981',
                    subtitle: callPrompt ?? translateUiString('Speak — tap Send when done'),
                };
            case 'processing':
                return {
                    label: translateUiString('Thinking…'),
                    color: '#F59E0B',
                    subtitle: translateUiString('Checking your finances'),
                };
            case 'error':
                return {
                    label: translateUiString('Connection issue'),
                    color: '#EF4444',
                    subtitle: translateUiString(
                        normalizeVoiceErrorSubtitle(errorMessage),
                    ),
                };
            case 'connecting':
                return {
                    label: translateUiString('Connecting…'),
                    color: '#6B7280',
                    subtitle: translateUiString('Getting your finances ready…'),
                };
            default:
                return {
                    label: translateUiString('Connecting…'),
                    color: '#6B7280',
                    subtitle: translateUiString('Getting your finances ready…'),
                };
        }
    })();

    // Map call state → particle-sphere energy (0..1).
    //   speaking:  synthesized speech-cadence envelope + per-sentence kick (alive
    //              even while muted — Solon is still talking)
    //   listening: tracks live dB level (loud speech → high energy)
    //   processing/connecting: high energy while it works
    //   muted (not speaking) / idle / error: dormant
    const orbEnergy = useMemo(() => {
        if (state === 'speaking') return reduceMotion ? 0.5 : speakingEnergy;
        if (muted) return 0;
        if (state === 'processing' || state === 'connecting') return 0.75;
        if (state === 'listening') {
            // dB level is roughly -160 (silent) to -10 (loud). Map [-60, -10] → [0, 1].
            const normalized = Math.max(0, Math.min(1, (level + 60) / 50));
            return 0.15 + normalized * 0.7;
        }
        return 0.05;
    }, [state, level, muted, speakingEnergy, reduceMotion]);

    const connecting = state === 'connecting';

    return (
        <View style={[styles.container, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 }]}>
            {/* Everything above the controls scrolls. A long reply used to grow
                this column past the screen: the flex:1 spacer below collapsed to
                zero and then the transcript simply pushed the controls — End call
                included — off the bottom edge, with no way to reach them. The
                controls now live OUTSIDE the scroll view, so they are always
                on screen no matter how much Solon says. */}
            <ScrollView
                style={styles.scrollArea}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                // The orb is a tap-to-interrupt target; without this a tap that
                // lands during the scroll view's touch-slop window is swallowed
                // instead of cutting Solon off.
                keyboardShouldPersistTaps="handled"
            >
                <View style={styles.header}>
                    <Text style={styles.headerEyebrow}>VOICE CALL</Text>
                    <Text style={styles.headerTitle}>Solon</Text>
                </View>

            <View style={styles.orbWrapper}>
                {/* Tap-to-interrupt: while Solon speaks, the orb is a guaranteed
                    cut-in even if VAD barge-in is flaky. Disabled otherwise so it
                    never intercepts touches in other states. */}
                <Pressable
                    onPress={handleTapInterrupt}
                    disabled={state !== 'speaking' || muted}
                    style={styles.orbPressable}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: state !== 'speaking' || muted }}
                    accessibilityLabel={translateUiString('Interrupt Solon')}
                    accessibilityHint={translateUiString('Stops Solon talking so you can speak')}
                >
                    <ParticleOrb
                        state={muted && state !== 'speaking' ? 'idle' : state}
                        energy={orbEnergy}
                        reduceMotion={reduceMotion}
                    />
                </Pressable>
                {/* No spinner overlay while thinking — the orb's processing state
                    (fast spin, contraction, scan-line) IS the thinking indicator. */}
            </View>

            {/* Keyed on the label so each state change gently fades the new label
                in (no exiting animation — avoids a double-render flash). The
                subtitle can change within a state (mute, error detail) without
                re-triggering the entrance. */}
            {!recoveryVisible ? (
                <Animated.View
                    key={stateInfo.label}
                    entering={reduceMotion ? undefined : FadeIn.duration(220)}
                    style={styles.stateBlock}
                    accessibilityLiveRegion="polite"
                >
                    <Text style={[styles.stateLabel, { color: stateInfo.color }]}>{stateInfo.label}</Text>
                    <Text style={styles.stateSubtitle}>{stateInfo.subtitle}</Text>
                </Animated.View>
            ) : null}

            {recoveryVisible && errorMessage ? (
                <SolonCallRecoveryPanel
                    message={errorMessage}
                    kind={fatalErrorKind}
                    reduceMotion={reduceMotion}
                    onUpgrade={handleRecoveryUpgrade}
                    onClose={handleRecoveryClose}
                />
            ) : null}

            {/* Product links live OUTSIDE the collapsible transcript and are
                always visible: they're the actionable part of a shop check, so
                hiding them behind "More" would bury the one thing the user wants
                to tap. Cleared whenever a fresh non-check turn starts (see
                setCheckSuggestions(null) in runBrain). */}
            {!!checkSuggestions?.length && !connecting && !recoveryVisible && (
                <Animated.View
                    style={styles.suggestionsCard}
                    entering={reduceMotion ? undefined : FadeInDown.duration(320)}
                    layout={reduceMotion ? undefined : LinearTransition.duration(180)}
                >
                    <Text style={styles.transcriptCaption}>OPTIONS SOLON FOUND</Text>
                    <View style={styles.suggestionsWrap}>
                        {checkSuggestions.slice(0, 3).map((s, idx) => (
                            <Pressable
                                key={`${s.url}-${idx}`}
                                onPress={() => {
                                    // openShopSuggestion allow-lists the scheme
                                    // (these URLs are model output) and falls
                                    // back to a shopping search for the product
                                    // if its own link won't open — a tap on a
                                    // priced-up product always goes somewhere.
                                    void openShopSuggestion(s, ctxRef.current?.region).then((outcome) => {
                                        Analytics.solonCallSuggestionOpened({
                                            outcome,
                                            was_search_link: s.is_search === true,
                                        });
                                    });
                                }}
                                style={styles.suggestionRow}
                                accessibilityRole="link"
                                accessibilityLabel={`${s.title}, ${s.price_label}`}
                                accessibilityHint={s.is_search
                                    ? translateUiString('Opens shopping results for this item')
                                    : translateUiString('Opens the retailer')}
                            >
                                <ExternalLink size={13} color="#60A5FA" />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.suggestionTitle} numberOfLines={1} translate={false}>{s.title}</Text>
                                    <Text style={styles.suggestionMeta} numberOfLines={1} translate={false}>
                                        {s.price_label}{s.source ? ` · ${s.source}` : ''}
                                    </Text>
                                </View>
                                {/* Says outright that this row is a search, not
                                    the product page — otherwise landing on a
                                    results list reads as a broken link. */}
                                {s.is_search ? (
                                    <Text style={styles.suggestionBadge}>{translateUiString('Search')}</Text>
                                ) : null}
                            </Pressable>
                        ))}
                    </View>
                </Animated.View>
            )}

            {/* Transcript is COLLAPSED by default — a call should look like a
                call, not a chat log. The orb plus the state label carry it; the
                text is one tap away for anyone who wants to read along. */}
            {(lastTurn || revealedText) && !connecting && !recoveryVisible && (
                <Pressable
                    onPress={handleToggleTranscript}
                    style={styles.transcriptToggle}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: transcriptExpanded }}
                    accessibilityLabel={transcriptExpanded
                        ? translateUiString('Hide transcript')
                        : translateUiString('Show transcript')}
                >
                    <Text style={styles.transcriptToggleText}>
                        {transcriptExpanded
                            ? translateUiString('Hide transcript')
                            : translateUiString('More')}
                    </Text>
                    {transcriptExpanded
                        ? <ChevronUp size={14} color="#9CA3AF" />
                        : <ChevronDown size={14} color="#9CA3AF" />}
                </Pressable>
            )}

            {(lastTurn || revealedText) && transcriptExpanded && !connecting && !recoveryVisible && (
                <Animated.View
                    style={styles.transcriptCard}
                    entering={reduceMotion ? undefined : FadeInDown.duration(320)}
                    layout={reduceMotion ? undefined : LinearTransition.duration(180)}
                >
                    {!!lastTurn?.transcript_in && (
                        <>
                            <Text style={styles.transcriptCaption}>YOU SAID</Text>
                            {/* No line cap: the point of expanding the transcript
                                is to read it, and it scrolls now, so truncating
                                mid-sentence just hides what the user asked for. */}
                            <Text style={styles.transcriptIn} translate={false}>
                                {lastTurn.transcript_in}
                            </Text>
                        </>
                    )}
                    <Text style={[styles.transcriptCaption, lastTurn?.transcript_in ? { marginTop: 10 } : undefined]}>
                        SOLON
                    </Text>
                    {/* Captions reveal sentence-by-sentence as each chunk plays;
                        falls back to the full reply once the turn has finished. */}
                    <Text style={styles.transcriptOut} translate={false}>
                        {revealedText || lastTurn?.transcript_out || '…'}
                    </Text>
                    {!!lastTurn && (
                        <Text style={styles.transcriptMeta}>
                            {turnCount === 1
                                ? translateUiString('1 turn')
                                // F2 — "{n} turns" is a template key (mirrors the
                                // "Send {n} invites" fillTemplate pattern); a plain
                                // `${turnCount} turns` string never matches a table
                                // key, so previously the plural case never translated.
                                : translateUiString('{n} turns').split('{n}').join(String(turnCount))}
                        </Text>
                    )}
                </Animated.View>
            )}

            </ScrollView>

            {/* Listening level + dB readout — helps spot a dead mic */}
            {state === 'listening' && !muted && (
                <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(220)}>
                    <Text style={styles.levelText}>
                        {level <= -150 ? 'no audio' : `${level.toFixed(0)} dB`}
                    </Text>
                </Animated.View>
            )}

            <View style={styles.controlsRow}>
                <View style={styles.controlSlot}>
                    <Pressable
                        onPress={handleToggleMute}
                        disabled={connecting}
                        style={[styles.smallButton, muted && styles.smallButtonActive, connecting && styles.smallButtonDisabled]}
                        accessibilityRole="button"
                        accessibilityLabel={muted ? translateUiString('Unmute mic') : translateUiString('Mute mic')}
                    >
                        {muted
                            ? <MicOff size={22} color="#fff" />
                            : <Mic size={22} color="#fff" />}
                    </Pressable>
                    <Text style={styles.controlLabel}>{muted ? 'Unmute' : 'Mute'}</Text>
                </View>

                <View style={styles.controlSlot}>
                    <Pressable
                        onPress={handleToggleSpeaker}
                        disabled={connecting}
                        style={[styles.smallButton, speakerOn && styles.smallButtonSpeakerOn, connecting && styles.smallButtonDisabled]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: speakerOn }}
                        accessibilityLabel={speakerOn ? translateUiString('Speaker on') : translateUiString('Speaker off')}
                        accessibilityHint={translateUiString('Plays Solon through the loudspeaker')}
                    >
                        <Volume2 size={22} color="#fff" />
                    </Pressable>
                    <Text style={styles.controlLabel}>Speaker</Text>
                </View>

                <View style={styles.controlSlot}>
                    <Pressable
                        onPress={handleEndCall}
                        style={styles.endCallButton}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('End call')}
                    >
                        <PhoneOff size={28} color="#fff" />
                    </Pressable>
                    <Text style={styles.controlLabel}>End call</Text>
                </View>

                <View style={styles.controlSlot}>
                    <Pressable
                        onPress={handleSendNow}
                        disabled={state !== 'listening' || muted}
                        style={[
                            styles.smallButton,
                            styles.smallButtonSend,
                            (state !== 'listening' || muted) && styles.smallButtonDisabled,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Send now')}
                    >
                        <Send size={20} color="#fff" />
                    </Pressable>
                    <Text style={styles.controlLabel}>Send</Text>
                </View>
            </View>

            {/* Pro / budget gate — single paywall from the in-call recovery surface. */}
            <ProPaywallModal
                visible={gatePaywallVisible}
                trigger="solon_gate"
                onClose={() => setGatePaywallVisible(false)}
                onSubscribe={() => {
                    setGatePaywallVisible(false);
                    void exitCallAfterRecovery();
                }}
            />

            {/* Growth #8 — warm "Want this every day?" upsell shown once after the
                free Solon call ends. Dismissing (or subscribing) returns to chat. */}
            <ProPaywallModal
                visible={valuePaywallVisible}
                trigger="value_moment"
                variant="warm"
                onClose={() => {
                    setValuePaywallVisible(false);
                    allowExitRef.current = true;
                    if (pendingTranscriptNavRef.current) router.replace('/solon-transcripts');
                    else router.back();
                }}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#070A12', alignItems: 'center', paddingHorizontal: 24 },
    // alignSelf stretch: the container centres its children, which would
    // otherwise shrink the scroll view to its content width.
    scrollArea: { flex: 1, alignSelf: 'stretch' },
    // flexGrow keeps the short-transcript layout identical to before (content
    // top-aligned, controls pinned to the bottom) instead of letting the scroll
    // view collapse around a small amount of content.
    scrollContent: { flexGrow: 1, alignItems: 'center', paddingBottom: 16 },
    header: { alignItems: 'center', marginBottom: 32 },
    headerEyebrow: { color: '#6B7280', fontSize: 11, letterSpacing: 2, fontWeight: '700' },
    headerTitle: { color: '#F9FAFB', fontSize: 32, fontWeight: '800', marginTop: 4 },
    orbWrapper: { alignItems: 'center', justifyContent: 'center', height: 240, width: 240 },
    orbPressable: { alignItems: 'center', justifyContent: 'center', height: 240, width: 240 },
    stateBlock: { alignItems: 'center', marginTop: 28 },
    stateLabel: { fontSize: 22, fontWeight: '700' },
    stateSubtitle: { color: '#9CA3AF', fontSize: 13, marginTop: 6 },
    transcriptCard: {
        marginTop: 24,
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        width: '100%',
    },
    transcriptCaption: { color: '#6B7280', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
    transcriptToggle: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 18,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#1F2937',
        backgroundColor: 'rgba(31, 41, 55, 0.5)',
    },
    transcriptToggleText: { color: '#9CA3AF', fontSize: 12, fontWeight: '600' },
    suggestionsCard: {
        marginTop: 20,
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#1F2937',
        width: '100%',
    },
    transcriptIn: { color: '#D1D5DB', fontSize: 14, marginTop: 4, fontStyle: 'italic' },
    transcriptOut: { color: '#F9FAFB', fontSize: 14, marginTop: 4 },
    transcriptMeta: { color: '#6B7280', fontSize: 11, marginTop: 10, textAlign: 'right' },
    suggestionsWrap: { marginTop: 10, gap: 8 },
    suggestionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(96, 165, 250, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(96, 165, 250, 0.25)',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    suggestionTitle: { color: '#60A5FA', fontSize: 13, fontWeight: '600' },
    suggestionMeta: { color: '#6B7280', fontSize: 11, marginTop: 1 },
    suggestionBadge: {
        color: '#6B7280',
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        borderWidth: 1,
        borderColor: 'rgba(107, 114, 128, 0.4)',
        borderRadius: 6,
        paddingHorizontal: 5,
        paddingVertical: 2,
    },
    endCallButton: {
        width: 76,
        height: 76,
        borderRadius: 38,
        backgroundColor: '#DC2626',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#DC2626',
        shadowOpacity: 0.5,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
    },
    controlsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        paddingHorizontal: 8,
    },
    controlSlot: { alignItems: 'center', flex: 1 },
    smallButton: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#374151',
    },
    smallButtonActive: { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
    smallButtonSpeakerOn: { backgroundColor: '#1D4ED8', borderColor: '#3B82F6' },
    smallButtonSend: { backgroundColor: '#065F46', borderColor: '#10B981' },
    smallButtonDisabled: { opacity: 0.35 },
    controlLabel: { color: '#9CA3AF', fontSize: 11, marginTop: 8, fontWeight: '600' },
    levelText: { color: '#6B7280', fontSize: 11, marginBottom: 10, fontFamily: 'Inter_600SemiBold' },
});
