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
import { ChevronDown, Mic, MicOff, MoreVertical, PhoneOff, Send, Volume2 } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Text } from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accent, border, danger, radius, surface, text as textTok } from '../constants/designTokens';

import { isFinanceLookupLine } from '../lib/solonFinanceAction';
import { SolonCallVisual } from '../components/SolonCallVisual';
import { ProPaywallModal } from '../components/ProPaywallModal';
import { SolonCallRecoveryPanel } from '../components/solon/SolonCallRecoveryPanel';
import { SolonCharacterPickerSheet } from '@/components/SolonCharacterPicker';
import { Analytics, markActivatedOnce } from '../lib/analytics';
import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS } from '../lib/featureNudges';
import { claimReferrerRewardOnce } from '../lib/referral';
import { translateUiString } from '../lib/i18n/translationStore';
import { buildAtlasContext } from '../lib/atlasContext';
import type { AtlasFinancialContext } from '../lib/gemini_v2';
import { supabase } from '../lib/supabase';
import { useCoachIntensity } from '../hooks/useCoachIntensity';
import { currentSolonCharacter, loadSolonCharacter, useSolonCharacter } from '../hooks/useSolonCharacter';
import { useSolonSwearing } from '../hooks/useSolonSwearing';
import { CALL_CHARACTER_DEADLINE_MS, CALL_GREETING_IDENTITY_DEADLINE_MS, awaitWithDeadline, resolveCallIdentity } from '../lib/solonCallIdentity';
import { markSolonCallMounted } from '../lib/solonCallRoute';
import { SOLON_CHARACTER_CHIP_A11Y, type SolonCharacter } from '../lib/solonCharacter';
import { moodForReply, type AvatarMood, type AvatarReaction } from '../lib/solonAvatarMood';
import { createCallFingerGate } from '../lib/solonCallFinger';
import { readNativeAppVersion, solonSwearingActive } from '../lib/solonSwearing';
import {
    type CallState,
    type ChatTurn,
    type VoiceTurnResult,
    type WhisperTranscription,
    brainTurn,
    cancelListening,
    beginSolonCallAudioActivity,
    classifyVoiceError,
    endCallTeardown,
    forceSendListening,
    isBlankTranscript,
    looksLikeSilenceHallucination,
    setSpeakingAudioSession,
    startListening,
    transcribeTurnDetailed,
    THINKING_FILLER_DELAY_MS,
    FINANCE_PROP_DELAY_MS,
} from '../lib/solonCall';
import { resolveLanguage, onLanguageChange, getLanguageAccount, withLanguageRequest, assertLanguageRequestCurrent } from '../lib/languageService';
import { DEFAULT_LANGUAGE, type LanguageCode } from '../constants/i18n/languages';
import {
    buildVoiceAccessibilityAnnouncement,
    earlyContinuationWindowMs,
    mapStateToHaptic,
    createHeardReplyTracker,
    nextNoSpeechAction,
    pickCallContext,
    isDegradedCallContext,
    normalizeVoiceErrorSubtitle,
    reconcileAuthClassification,
    revealSpokenText,
    shouldOfferVoiceValueMomentPaywall,
    shouldRefreshCallContext,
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
import { currencyUnitWordsFor, makeSpeakable } from '../lib/voice/speakableText';
import { probeVoiceSession } from '../lib/voice/voiceSession';
import { startEarlyTurn, type EarlyTurn } from '../lib/voice/earlyTurn';
import { getCallGreeting, getVoiceString } from '../lib/voice/voiceStrings';
import { saveCallTranscript, type SolonTranscriptTurn } from '../lib/solonTranscript';

/** One rendered row. `spokenSolon` never runs ahead of audible playback. */
type TranscriptEntry = { id: string; you: string | null; solon: string; spokenSolon: string };

const MAX_CONSECUTIVE_ERRORS = 3;
const RETRY_BACKOFF_MS = 800;
// Completion check (lib/voice/earlyTurn.ts): a finished question is sent after
// 1.2 s of silence instead of the full 2.2 s / 3 s thinking hold; anything else
// still gets the whole hold. false restores the full hold for every turn.
const EARLY_ENDPOINT_ENABLED = true;
const BACKGROUND_END_MS = 3 * 60 * 1000;
// The installed binary (not app.json, which an OTA carries): swearing, and the
// middle finger with it, needs a store version rated for it.
const NATIVE_APP_VERSION = readNativeAppVersion();

/**
 * STT vocabulary hint: the user's currency unit words in the reply language
 * ("pounds", "pence") first, so Whisper hears a localized amount correctly,
 * then merchant names (where they shop first, then subscriptions). Units go
 * first because the hint is capped at 8 terms; they are code-derived words,
 * never user data, and add at most two terms.
 */
function buildMerchantVocabulary(ctx: AtlasFinancialContext | null, language: LanguageCode): string[] {
    const shops = [...(ctx?.merchant_averages ?? [])]
        .sort((a, b) => (b.visits ?? 0) - (a.visits ?? 0))
        .map((m) => m.merchant);
    const subscriptions = (ctx?.subscriptions ?? []).map((sub) => sub.merchant);
    const merchants = [...shops, ...subscriptions]
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0);
    return [...currencyUnitWordsFor(ctx?.currency_code, language), ...merchants];
}

export default function SolonCall() {
    const insets = useSafeAreaInsets();
    const navigation = useNavigation();
    // The chat screen passes ?freeCall=1 when this is the user's one free Solon
    // call (free user, once ever). The free call is a peak value moment, so
    // on hang-up we warmly ask "Want this every day?" once (growth plan #8).
    const params = useLocalSearchParams<{ freeCall?: string }>();
    const isFreeCall = params.freeCall === '1';
    const [valuePaywallVisible, setValuePaywallVisible] = useState(false);
    const [gatePaywallVisible, setGatePaywallVisible] = useState(false);
    const [state, setState] = useState<CallState>('connecting');
    const [lastTurn, setLastTurn] = useState<VoiceTurnResult | null>(null);
    // The character's feelings: the mood of the reply being spoken, and
    // one-shot beats (a double-take at a big spend, being cut off).
    const [checkingFinances, setCheckingFinances] = useState(false);
    useEffect(() => {
        if (state !== 'speaking' && state !== 'processing') setCheckingFinances(false);
    }, [state]);
    const [avatarMood, setAvatarMood] = useState<AvatarMood>('neutral');
    const [avatarCue, setAvatarCue] = useState<{ reaction: AvatarReaction; id: number } | null>(null);
    const avatarCueSeqRef = useRef(0);
    const cueAvatar = useCallback((reaction: AvatarReaction) => {
        avatarCueSeqRef.current += 1;
        setAvatarCue({ reaction, id: avatarCueSeqRef.current });
    }, []);
    // Full on-screen conversation. `lastTurn` still drives the live turn tally /
    // karaoke fallback, but the transcript itself is now the whole call so the
    // user can scroll back through it (previously only the last turn rendered,
    // truncated to a couple of lines with no way to read the rest).
    const [entries, setEntries] = useState<TranscriptEntry[]>([]);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [fatalErrorKind, setFatalErrorKind] = useState<VoiceErrorKind | null>(null);
    const [recoveryVisible, setRecoveryVisible] = useState(false);
    const [level, setLevel] = useState(-160);
    // Becomes true only after the recorder's sustained-speech gate latches.
    // This is honest live feedback from the mic, not a made-up interim STT.
    const [heardSpeech, setHeardSpeech] = useState(false);
    const [muted, setMuted] = useState(false);
    // Speakerphone: routes Solon's voice to the LOUDSPEAKER instead of the
    // earpiece. iOS routing is category-driven (see setSpeakingAudioSession).
    //
    // Defaults ON. This is a call with an app, not with a person: nobody holds
    // a phone to their ear to talk to Solon, and off meant PlayAndRecord routed
    // him to the earpiece — silent on a simulator, and near-silent on a device
    // held normally. It also made the characters impossible to screen-record,
    // which is the entire point of them. Safe to default on because the
    // voice-activated barge-in detector is deliberately dormant for this call
    // (see onSpeechStart in lib/solonCall.ts — expo-av has no echo
    // cancellation), so loudspeaker playback cannot trip Solon into barging in
    // on himself; cutting in is a deliberate tap on the orb.
    const [speakerOn, setSpeakerOn] = useState(true);
    const [turnCount, setTurnCount] = useState(0);
    // Synthesized orb energy while Solon speaks (expo-av exposes no playback
    // amplitude, so we animate a speech-cadence envelope + per-sentence kick).
    const [speakingEnergy, setSpeakingEnergy] = useState(0.5);
    const [callPrompt, setCallPrompt] = useState<string | null>(null);
    const [reduceMotion, setReduceMotion] = useState(false);
    // Solon character (comedic personality) — shared with the chat header,
    // Roast Me sheet and Profile row via the single in-memory store.
    const [userId, setUserId] = useState<string | null>(null);
    const { character, setCharacter } = useSolonCharacter(userId);
    // Style + swearing in the call's own "Who's talking?" sheet, the same
    // controls as the Solon chat sheet. The server reads both from the profile
    // on every turn, so a change takes effect on the next thing Solon says.
    const { level: coachLevel, setLevel: setCoachLevel } = useCoachIntensity(userId);
    const { on: solonSwearing, saving: solonSwearingSaving, setOn: setSolonSwearing } = useSolonSwearing(userId);
    // Only while Solon is really swearing does a user fighting him get the
    // middle finger. The server's word on each reply wins (it knows the test
    // allowlist); this is the app's own reading for before it has said. A
    // ref, because the turn loop reads it mid-call.
    const swearingLiveRef = useRef(false);
    swearingLiveRef.current = solonSwearingActive({ confirmed: solonSwearing, style: coachLevel, nativeVersion: NATIVE_APP_VERSION });
    // One gate per call (lib/solonCallFinger.ts): the server's swearing state,
    // and the roast ending for the rest of the call once the user asks Solon
    // to stop, talks about a struggle, or Solon answers gently.
    const fingerGateRef = useRef(createCallFingerGate());
    // A style or switch change mid-call makes the server's last word stale
    // until the next reply; skip the first run (the values loading).
    const fingerSettingsSeenRef = useRef(false);
    useEffect(() => {
        if (fingerSettingsSeenRef.current) fingerGateRef.current.settingsChanged();
        fingerSettingsSeenRef.current = true;
    }, [coachLevel, solonSwearing]);
    const [characterPickerVisible, setCharacterPickerVisible] = useState(false);

    const activeRef = useRef(true);                       // false once the user ends the call
    const allowExitRef = useRef(false);                   // true once teardown + paywall handled
    const endingRef = useRef(false);                       // prevents double end-call from swipe + button
    const audioHoldRef = useRef<(() => void) | null>(null); // dictation-guard hold for this screen's lifetime
    const mutedRef = useRef(false);                       // mirror of `muted` for callbacks
    const speakerRef = useRef(true);                      // mirror of `speakerOn` for callbacks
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
    // When the snapshot was built, and for whom: a long call refreshes it between turns.
    const ctxBuiltAtRef = useRef<number | null>(null);
    const ctxUserIdRef = useRef<string | null>(null);
    const ctxRefreshInFlightRef = useRef(false);
    // When the last background rebuild started: a rebuild that keeps failing is
    // retried once per interval (shouldRefreshCallContext), not on every turn.
    const ctxRefreshAttemptAtRef = useRef<number | null>(null);
    // The spoken chunks of the reply now playing, so a tap-to-interrupt can record what was heard.
    // What has been heard of the reply in flight (finished sentences vs the one playing).
    const [heardTracker] = useState(createHeardReplyTracker);
    const replyHeardRef = useRef(heardTracker);
    // The in-flight finance-context build, kicked off at mount. Listening starts
    // IMMEDIATELY (no "connecting" wait); the first turn's brain phase awaits
    // this same promise, so it always gets the user's REAL context — never the
    // anonymous fallback — while the build cost hides under the user's first
    // utterance instead of being paid as dead air up front.
    const ctxPromiseRef = useRef<Promise<void> | null>(null);
    // Cached transcript of the in-flight turn so a transient BRAIN failure can
    // retry without re-recording / re-transcribing (no double STT commit).
    const pendingTranscriptRef = useRef<string | null>(null);
    const pendingUserEntryIdRef = useRef<string | null>(null);
    // Pending retry timer so mute / end / unmount can cancel it deterministically
    // instead of relying on activeRef/listenGuardRef to absorb a stray re-listen.
    const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Previous call state, for genuine-transition haptics (mapStateToHaptic).
    const prevStateRef = useRef<CallState | null>(null);
    // Orb speaking-envelope phase + decaying per-chunk pulse.
    const speakingPhaseRef = useRef(0);
    const chunkPulseRef = useRef(0);
    const languageRef = useRef<LanguageCode>(DEFAULT_LANGUAGE);
    // Mirrors `character` so the TTS callbacks (defined once, called across many
    // turns) always read the latest pick instead of a stale closure — same
    // idiom as languageRef above.
    // Seeded from the shared store so the very first turn already speaks in
    // character when the chat screen loaded it before the call opened.
    const characterRef = useRef<SolonCharacter>(currentSolonCharacter());
    const fillerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const financePropTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const fillerSpokenThisTurnRef = useRef(false);
    const fillerPromiseRef = useRef<Promise<void> | null>(null);
    // Set the moment the real reply (or an error) is ready: a filler that has not
    // started speaking yet must not start at all (see cutThinkingFiller).
    const fillerCancelledRef = useRef(false);
    // The in-flight completion check (clip transcribing while the mic is reopened).
    const earlyTurnRef = useRef<EarlyTurn | null>(null);
    const lastA11yAnnouncementRef = useRef<string | null>(null);
    const a11yPrevStateRef = useRef<CallState | null>(null);
    // Once a fatal Pro/budget recovery has offered its upgrade path, this call
    // must never chain into the separate post-call value-moment paywall.
    const recoveryUpgradeOfferedRef = useRef(false);

    // Single-recorder discipline: only ONE listen may be active at a time.
    // `listenGuardRef` prevents double-entry from racing callbacks.
    const listenGuardRef = useRef(false);
    // Unsubscriber for the one-shot playback-end listener armed per spoken turn.
    const playbackEndUnsubRef = useRef<(() => void) | null>(null);
    // Monotonic id source for transcript rows (stable keys across re-renders).
    const entrySeqRef = useRef(0);
    const currentCaptionEntryIdRef = useRef<string | null>(null);
    const captionChunksRef = useRef(new Map<number, { text: string; progress: number }>());
    const transcriptTurnIndexByEntryRef = useRef(new Map<string, number>());
    // The transcript ScrollView, kept pinned to the newest turn.
    const transcriptScrollRef = useRef<ScrollView | null>(null);
    const transcriptAutoFollowRef = useRef(true);
    // Where to go once the call has torn down: back to wherever we came from
    // (End call / swipe-down) or straight into the text chat (overflow menu).
    const exitTargetRef = useRef<'back' | 'chat'>('back');

    // ── Forward declaration plumbing ─────────────────────────────────────────
    // beginListening, processTurn and speakTurn are mutually recursive (a turn
    // leads to speaking, speaking's end leads back to listening, a barge-in
    // leads back to a turn). Hold them in refs so each callback can reference
    // the others without a declaration-order problem.
    const beginListeningRef = useRef<() => void>(() => {});
    const processTurnRef = useRef<
        (uri: string, durationMs: number, transcribed?: WhisperTranscription) => Promise<void>
    >(async () => {});
    const handleEarlyClipRef = useRef<(uri: string, durationMs: number, utteranceLenMs: number) => void>(() => {});
    const speakTextRef = useRef<(text: string, opts?: SpeakTextOpts) => Promise<void>>(async () => {});
    const handleEndCallRef = useRef<() => Promise<void>>(async () => {});
    const maybeShowSolonValuePaywallRef = useRef<() => Promise<boolean>>(async () => false);

    type SpeakTextOpts = {
        replyLanguage?: string;
        isGreeting?: boolean;
        /** Filler / still-there prompts — no turn tally or caption card. */
        isPrompt?: boolean;
        checkingFinances?: boolean;
        resumeListeningOnEnd?: boolean;
        /** Filler only: true once the reply is ready, so a late filler never starts. */
        skipIf?: () => boolean;
        /** How the character feels saying it. Default: happy for the greeting, neutral otherwise. */
        mood?: AvatarMood;
        /** A brain reply: record each chunk as it starts, so an interruption knows what was heard. */
        trackHeard?: boolean;
    };

    // Tear down whatever playback-end subscription is currently armed.
    const clearPlaybackEndSub = useCallback(() => {
        if (playbackEndUnsubRef.current) {
            playbackEndUnsubRef.current();
            playbackEndUnsubRef.current = null;
        }
    }, []);

    // Drop an in-flight completion check (mute / background / hang-up): its clip
    // must not reach the brain after the user has moved on.
    const abandonEarlyTurn = useCallback(() => {
        earlyTurnRef.current?.abandon();
        earlyTurnRef.current = null;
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

    const publishCaption = useCallback(() => {
        const spoken = [...captionChunksRef.current.entries()]
            .sort(([a], [b]) => a - b)
            .map(([, chunk]) => revealSpokenText(chunk.text, chunk.progress))
            .filter(Boolean)
            .join(' ');
        const entryId = currentCaptionEntryIdRef.current;
        if (entryId) {
            setEntries((prev) => prev.map((entry) => (
                entry.id === entryId ? { ...entry, spokenSolon: spoken } : entry
            )));
            const transcriptIndex = transcriptTurnIndexByEntryRef.current.get(entryId);
            if (transcriptIndex != null && transcriptTurnsRef.current[transcriptIndex]?.role === 'solon') {
                transcriptTurnsRef.current[transcriptIndex] = {
                    ...transcriptTurnsRef.current[transcriptIndex]!,
                    text: spoken,
                };
            }
        }
    }, []);

    // A new TTS chunk started: register it for playback-clock captions + kick the orb.
    const onSolonChunkStart = useCallback((index: number, sentence: string) => {
        const previous = captionChunksRef.current.get(index);
        captionChunksRef.current.set(index, { text: sentence, progress: previous?.progress ?? 0 });
        publishCaption();
        chunkPulseRef.current = 1; // decays in the speaking-envelope interval
        Haptics.selectionAsync().catch(() => {});
    }, [publishCaption]);

    const onSolonChunkProgress = useCallback((index: number, sentence: string, progress: number) => {
        const previous = captionChunksRef.current.get(index);
        captionChunksRef.current.set(index, {
            text: sentence,
            progress: Math.max(previous?.progress ?? 0, progress),
        });
        publishCaption();
    }, [publishCaption]);

    const onSolonChunkEnd = useCallback((index: number) => {
        const chunk = captionChunksRef.current.get(index);
        if (!chunk) return;
        captionChunksRef.current.set(index, { ...chunk, progress: 1 });
        publishCaption();
    }, [publishCaption]);

    // Whisper only returns a whole-turn transcript after recording ends. Show
    // that real recognized text immediately while the model is still thinking.
    const appendUserEntry = useCallback((you: string): string => {
        entrySeqRef.current += 1;
        const id = `turn-${entrySeqRef.current}`;
        setEntries((prev) => [...prev, { id, you, solon: '', spokenSolon: '' }]);
        const at = Date.now();
        transcriptTurnsRef.current.push({ role: 'user', text: you, at });
        return id;
    }, []);

    // Greeting has no user side. Like replies, its stored transcript advances
    // only with audible playback so a cut-in cannot reveal unheard words.
    const appendSolonEntry = useCallback((solon: string): string => {
        entrySeqRef.current += 1;
        const id = `turn-${entrySeqRef.current}`;
        currentCaptionEntryIdRef.current = id;
        setEntries((prev) => [...prev, { id, you: null, solon, spokenSolon: '' }]);
        const at = Date.now();
        transcriptTurnsRef.current.push({ role: 'solon', text: '', at });
        transcriptTurnIndexByEntryRef.current.set(id, transcriptTurnsRef.current.length - 1);
        return id;
    }, []);

    const attachSolonReply = useCallback((entryId: string, solon: string) => {
        currentCaptionEntryIdRef.current = entryId;
        setEntries((prev) => prev.map((entry) => (
            entry.id === entryId ? { ...entry, solon, spokenSolon: '' } : entry
        )));
        transcriptTurnsRef.current.push({ role: 'solon', text: '', at: Date.now() });
        transcriptTurnIndexByEntryRef.current.set(entryId, transcriptTurnsRef.current.length - 1);
    }, []);

    // ── Persisted call transcript ─────────────────────────────────────────────
    // Saved once per call (idempotent via transcriptSavedRef) from any exit
    // path with at least one REAL user turn — the greeting alone is not a
    // conversation worth keeping. Returns whether a transcript was saved so
    // handleEndCall can decide to land on the history screen.
    const transcriptTurnsRef = useRef<SolonTranscriptTurn[]>([]);
    const transcriptSavedRef = useRef(false);
    // Async so handleEndCall can AWAIT the write before navigating to the
    // history screen — a fire-and-forget save raced the screen's read and
    // showed "No saved calls yet" for the call just hung up. The []-cleanup
    // backstop still calls it fire-and-forget (nothing to sequence there).
    const persistTranscript = useCallback(async (): Promise<boolean> => {
        const turns = transcriptTurnsRef.current.filter((turn) => turn.text.trim().length > 0);
        const hasUserTurn = turns.some((t) => t.role === 'user');
        if (transcriptSavedRef.current) return hasUserTurn;
        transcriptSavedRef.current = true;
        if (!hasUserTurn) return false;
        await saveCallTranscript({
            id: `call-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            startedAt: callStartRef.current || Date.now(),
            endedAt: Date.now(),
            turns,
        });
        return true;
    }, []);
    // True only for a tap on the explicit End-call button. A swipe-down
    // dismissal must stay a plain "go back" — hijacking the gesture into the
    // history screen makes back not mean back.
    const hangUpButtonRef = useRef(false);

    // Single exit point for the screen. Routing through here means the overflow
    // menu's "Open text chat" still lands in the chat when the exit is deferred
    // behind the post-call value paywall.
    const navigateOut = useCallback(() => {
        allowExitRef.current = true;
        if (exitTargetRef.current === 'chat') router.replace('/assistant/solon' as never);
        else router.back();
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
        navigateOut();
    }, [isFreeCall, navigateOut]);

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
        audioHoldRef.current?.();
    }, [clearPlaybackEndSub, clearRetryTimer, isFreeCall]);

    const handleRecoveryClose = useCallback(() => {
        void exitCallAfterRecovery();
    }, [exitCallAfterRecovery]);

    const handleRecoveryUpgrade = useCallback(() => {
        recoveryUpgradeOfferedRef.current = true;
        setGatePaywallVisible(true);
    }, []);

    // classifyVoiceError, plus one check before an AUTH error may hang up: the
    // error can come from a network blip (the brain's token helper throws
    // AUTH_ERROR when its session read times out, a stale token gets a 401).
    // probeVoiceSession forces a refresh — a revoked session is proven signed
    // out and still hangs up; anything else retries within the error budget.
    const classifyTurnError = useCallback(async (err: unknown) => {
        const classified = classifyVoiceError(err);
        if (classified.kind !== 'auth') return classified;
        return reconcileAuthClassification(classified, await probeVoiceSession());
    }, []);

    // Map a thrown error to fatal-hangup vs transient-retry. Shared by the
    // recorder, STT and brain phases so all three honour the consecutive-error
    // budget + backoff. (Declared before beginListening, which routes its
    // recorder failures here.)
    const handleTurnError = useCallback(async (err: unknown, onRetry: () => void) => {
        if (!activeRef.current) return;
        const e = await classifyTurnError(err);
        if (!activeRef.current) return;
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
    }, [classifyTurnError, hangUpFatal, clearRetryTimer]);

    const playStillTherePrompt = useCallback(async () => {
        if (!activeRef.current || mutedRef.current) return;
        const msg = translateUiString('Still there?');
        setCallPrompt(msg);
        setState('speaking');
        await setSpeakingAudioSession(speakerRef.current).catch(() => {});
        if (!activeRef.current) return;
        try {
            await playVoiceTtsChunked(
                makeSpeakable(msg, {
                    language: languageRef.current,
                    currencyCode: ctxRef.current?.currency_code,
                }),
                {
                    keepRecordingMode: true,
                    persona: 'solon',
                    character: characterRef.current,
                    language: languageRef.current,
                },
            );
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

        setHeardSpeech(false);
        setLevel(-160);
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
            onSpeechStart: () => {
                if (!bgPausedRef.current) setHeardSpeech(true);
            },
            onSilence: (uri, durationMs) => {
                listenGuardRef.current = false;
                if (!activeRef.current) return;
                noSpeechCountRef.current = 0;
                void processTurnRef.current(uri, durationMs);
            },
            earlyCheck: EARLY_ENDPOINT_ENABLED
                ? { onEarly: (uri, durationMs, utteranceLenMs) => handleEarlyClipRef.current(uri, durationMs, utteranceLenMs) }
                : undefined,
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
        if (financePropTimerRef.current) {
            clearTimeout(financePropTimerRef.current);
            financePropTimerRef.current = null;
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

    // The reply (or an error) is ready: never make it wait behind the fixed
    // "give me a second" filler. A filler still setting up never starts
    // (fillerCancelledRef is read by its skipIf, and stopVoicePlayback cancels
    // one that already claimed the player — the flag is set first, so every
    // interleaving is covered); one already speaking is cut. Its speakText is
    // awaited so it has fully unwound — it must never touch the playback-end
    // subscription after the reply has armed its own.
    const cutThinkingFiller = useCallback(async (): Promise<void> => {
        fillerCancelledRef.current = true;
        setCheckingFinances(false);
        const filler = fillerPromiseRef.current;
        if (filler) {
            await stopVoicePlayback().catch(() => {});
            await filler;
        }
        // Normally a no-op; kept so nothing else can still be audible (no AEC).
        await waitForPlaybackEnd();
    }, [waitForPlaybackEnd]);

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
            captionChunksRef.current.clear();
            // A new reply supersedes any "reply was cut short" notice.
            setCallPrompt(null);
        }
        // The greeting has no user side; real user text was already appended as
        // soon as Whisper returned. Fillers/prompts never appear.
        if (isGreeting) appendSolonEntry(rawText);
        // A filler whose reply already arrived must not touch the call state:
        // the reply is about to take over.
        if (opts.skipIf?.()) return;
        chunkPulseRef.current = 0;
        setAvatarMood(opts.mood ?? (isGreeting ? 'happy' : 'neutral'));
        setState('speaking');

        await setSpeakingAudioSession(speakerRef.current).catch(() => {});
        if (!activeRef.current) return;
        // Re-check after the await, BEFORE touching the playback-end
        // subscription: a late filler must never replace the reply's listener.
        if (opts.skipIf?.()) return;

        clearPlaybackEndSub();
        let ended = false;
        const onEnd = () => {
            if (ended) return;
            ended = true;
            // The reply finished, or a cut-in already recorded what was heard.
            if (opts.trackHeard) replyHeardRef.current.end();
            if (!opts.checkingFinances) setCheckingFinances(false);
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

        // Non-default characters are a deliberate choice worth tracking; the
        // default voice is just Solon and isn't interesting to count here.
        // Fired from the FIRST audible chunk, so failed synthesis never counts.
        const characterForTurn = characterRef.current;
        const onChunkStartTracked = (index: number, sentence: string) => {
            if (!activeRef.current || opts.skipIf?.()) return;
            // The visual starts on audible speech, never during TTS network setup.
            // The explicit filler flag also works for every localized filler line.
            setCheckingFinances(opts.checkingFinances === true || isFinanceLookupLine(sentence));
            if (index === 0 && characterForTurn !== 'solon') {
                try { Analytics.characterVoicePlayed({ character: characterForTurn, surface: 'call' }); } catch { /* best-effort */ }
            }
            if (opts.trackHeard) replyHeardRef.current.onChunkStart(index, sentence);
            onChunkStart?.(index, sentence);
        };
        // A sentence counts as heard only once it has played to its end.
        const onChunkEndTracked = (index: number) => {
            if (opts.trackHeard) replyHeardRef.current.onChunkEnd(index);
            if (!isPrompt) onSolonChunkEnd(index);
        };

        try {
            await playVoiceTtsChunked(
                makeSpeakable(rawText, {
                    language: opts.replyLanguage ?? languageRef.current,
                    currencyCode: ctxRef.current?.currency_code,
                }),
                {
                    keepRecordingMode: true,
                    persona: 'solon',
                    character: characterRef.current,
                    language: opts.replyLanguage ?? languageRef.current,
                    cacheGreeting: isGreeting,
                    skipIf: opts.skipIf,
                    onChunkStart: onChunkStartTracked,
                    onChunkProgress: isPrompt ? undefined : onSolonChunkProgress,
                    onChunkEnd: onChunkEndTracked,
                    // A later chunk failed to synthesize, so Solon stopped
                    // mid-sentence. This used to resolve as a clean success and
                    // the call simply went quiet — the user reads that as "it
                    // broke". Say what happened and invite a retry; the normal
                    // playback-end → re-listen still runs, so the mic reopens.
                    onTruncated: () => {
                        // They heard the finished sentences only.
                        if (opts.trackHeard) historyRef.current = replyHeardRef.current.cutShort(historyRef.current, 'audio_failed');
                        if (!activeRef.current) return;
                        setCallPrompt(getVoiceString('truncatedReply', languageRef.current));
                    },
                },
            );
        } catch (err) {
            // The first sentence never played: none of this reply was heard.
            if (opts.trackHeard) historyRef.current = replyHeardRef.current.cutShort(historyRef.current, 'audio_failed');
            setCheckingFinances(false);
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
            const e = await classifyTurnError(err);
            if (!activeRef.current) return;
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
    }, [appendSolonEntry, classifyTurnError, clearPlaybackEndSub, hangUpFatal, onSolonChunkEnd, onSolonChunkProgress, onSolonChunkStart, scheduleReListen]);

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
    const speakTurn = useCallback(async (turn: VoiceTurnResult, opts?: { isGreeting?: boolean }) => {
        if (!activeRef.current) return;

        const isGreeting = opts?.isGreeting === true;
        historyRef.current = turn.history;
        if (!isGreeting) {
            setLastTurn(turn);
            const entryId = pendingUserEntryIdRef.current ?? appendUserEntry(turn.transcript_in);
            pendingUserEntryIdRef.current = null;
            attachSolonReply(entryId, turn.transcript_out);
            turnCountRef.current += 1;
            setTurnCount((n) => n + 1);
        }
        // The verdict (or the words) decide how the character delivers it.
        const feeling = isGreeting ? null : moodForReply({ text: turn.transcript_out, verdict: turn.verdict });
        if (!isGreeting) fingerGateRef.current.reply({ serverSwearing: turn.swearing, mood: feeling?.mood });
        if (feeling?.cue) cueAvatar(feeling.cue);
        if (isGreeting) replyHeardRef.current.end();
        else replyHeardRef.current.begin();
        try {
            // Resolves when the FIRST chunk starts, not at the end: the record is
            // ended by speakText's playback-end handler (natural end or cut-in).
            await speakText(turn.transcript_out, { replyLanguage: turn.reply_language, isGreeting, resumeListeningOnEnd: true, mood: feeling?.mood, trackHeard: !isGreeting });
        } catch (error) {
            // Nothing played: no reply is being heard.
            replyHeardRef.current.end();
            throw error;
        }
    }, [appendUserEntry, attachSolonReply, cueAvatar, speakText]);

    // Run one turn: STT (once) → context-aware Solon → reply, then speak it. A
    // transient BRAIN failure retries the brain with the SAME transcript (no
    // re-record, no second STT commit); an STT failure re-listens.
    // Rebuild the call's financial snapshot for the same account and language. A
    // failed or superseded rebuild keeps the current snapshot; the next turn retries.
    const refreshCallContext = useCallback(() => {
        const id = ctxUserIdRef.current;
        if (!id || ctxRefreshInFlightRef.current) return;
        ctxRefreshInFlightRef.current = true;
        ctxRefreshAttemptAtRef.current = Date.now();
        void withLanguageRequest(async request => {
            assertLanguageRequestCurrent(request);
            if (request.accountId !== id) {
                const error = new Error('Call account changed');
                error.name = 'AbortError';
                throw error;
            }
            return buildAtlasContext(id);
        }).then(context => {
            if (!activeRef.current || ctxUserIdRef.current !== id) return;
            const next = pickCallContext(ctxRef.current, context);
            ctxRef.current = next;
            // Only a snapshot actually installed resets the clock; a kept one is retried next turn.
            if (next === context) ctxBuiltAtRef.current = Date.now();
        }).catch(() => {
            // Keep the snapshot already in use.
        }).finally(() => {
            ctxRefreshInFlightRef.current = false;
        });
    }, []);

    const processTurn = useCallback(async (uri: string, durationMs: number, transcribed?: WhisperTranscription) => {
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
        // A long call refreshes its numbers in the background: this turn answers from
        // the current snapshot, the next from the rebuilt one (no added wait).
        // No real snapshot yet (the first build failed or never landed) or one missing a core
        // reading is retried every 30 s; a healthy one every 3 minutes.
        if (shouldRefreshCallContext({
            builtAtMs: ctxBuiltAtRef.current,
            nowMs: Date.now(),
            inFlight: ctxRefreshInFlightRef.current,
            lastAttemptMs: ctxRefreshAttemptAtRef.current,
            degraded: isDegradedCallContext(ctxRef.current),
        })) {
            refreshCallContext();
        }

        // ── STT phase ───────────────────────────────────────────────────────
        // The user's own merchants are the proper nouns Whisper mangles most
        // ("Pret" → "pray", "Ocado" → "a cardo"), and they are already in the
        // finance context we just built — no extra query. Where they actually
        // shop (merchant_averages, most visits first) leads, because students on
        // an allowance rarely have subscriptions in the app; subscriptions fill
        // the rest. Only merchant names are ever sent; nothing else.
        // (The completion check hands over a clip it has already transcribed.)
        let stt: WhisperTranscription;
        if (transcribed) {
            stt = transcribed;
        } else {
            try {
                stt = await transcribeTurnDetailed(uri, durationMs, {
                    language: languageRef.current,
                    vocabularyHints: buildMerchantVocabulary(ctxRef.current, languageRef.current),
                });
            } catch (err) {
                // STT failed → there is nothing to retry with; re-listen.
                await handleTurnError(err, () => beginListeningRef.current());
                return;
            }
        }
        if (!activeRef.current) return;

        const transcript = stt.text;
        // Blank OR hallucinated-from-silence: re-listen either way. Whisper
        // invents stock sentences ("Thank you for watching.") from near-silence,
        // and answering one makes Solon reply to something never said.
        if (isBlankTranscript(transcript) || looksLikeSilenceHallucination(transcript, stt)) {
            beginListeningRef.current();
            return;
        }
        noSpeechCountRef.current = 0;
        pendingTranscriptRef.current = transcript;
        pendingUserEntryIdRef.current = appendUserEntry(transcript);
        noSpeechCountRef.current = 0;
        // "I spent £300 on…" earns a double-take while Solon thinks; with
        // swearing on, "f*** off, Solon" earns the middle finger.
        const userCue = fingerGateRef.current.userTurn(transcript, { swearing: swearingLiveRef.current, nativeVersion: NATIVE_APP_VERSION });
        if (userCue) cueAvatar(userCue);

        // ── Brain phase (retryable with the cached transcript) ──────────────
        const runBrain = async () => {
            const cached = pendingTranscriptRef.current;
            if (!activeRef.current || !ctxRef.current || cached == null) return;
            setState('processing');
            fillerSpokenThisTurnRef.current = false;
            fillerCancelledRef.current = false;
            fillerPromiseRef.current = null;
            clearFillerTimer();
            // The lookup IS this wait, so the prop comes out as soon as it has
            // lasted long enough to matter, not only once the spoken filler is
            // audible 2.5 s+ later. cutThinkingFiller lowers it when the reply lands.
            financePropTimerRef.current = setTimeout(() => {
                financePropTimerRef.current = null;
                if (!activeRef.current || stateRef.current !== 'processing' || pendingTranscriptRef.current == null) return;
                setCheckingFinances(true);
            }, FINANCE_PROP_DELAY_MS);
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
                    { isPrompt: true, checkingFinances: true, resumeListeningOnEnd: false, skipIf: () => fillerCancelledRef.current },
                ).catch(() => {}).finally(() => { fillerPromiseRef.current = null; });
            }, THINKING_FILLER_DELAY_MS);
            try {
                const turn = await brainTurn(cached, historyRef.current, ctxRef.current);
                clearFillerTimer();
                if (!activeRef.current) return;
                pendingTranscriptRef.current = null;
                // The answer is ready: cut or skip the filler instead of letting
                // the reply wait out "Give me a second — I'm looking at your
                // numbers." (it used to add 2-4 s whenever it fired).
                await cutThinkingFiller();
                if (!activeRef.current) return;
                await speakTurn(turn);
            } catch (err) {
                clearFillerTimer();
                // Silence the filler before the error path can re-open the mic
                // (no AEC — Solon would hear himself).
                await cutThinkingFiller();
                await handleTurnError(err, () => { void runBrain(); });
            }
        };
        await runBrain();
    }, [appendUserEntry, clearFillerTimer, clearPlaybackEndSub, clearRetryTimer, cueAvatar, cutThinkingFiller, speakTurn, handleTurnError, refreshCallContext]);

    // Completion check: clip A ended after ENDPOINT_EARLY_CHECK_MS of silence.
    // Transcribe it while the mic reopens for the rest of the original hold
    // (lib/voice/earlyTurn.ts decides). The screen stays in 'listening' — to the
    // user nothing changed, except that a finished question is answered sooner.
    const handleEarlyClip = useCallback((uri: string, durationMs: number, utteranceLenMs: number) => {
        listenGuardRef.current = false;
        if (!activeRef.current) return;
        noSpeechCountRef.current = 0;
        abandonEarlyTurn();
        const turn = startEarlyTurn({
            uri,
            durationMs,
            windowMs: earlyContinuationWindowMs(utteranceLenMs),
            deps: {
                transcribe: async (clipUri, clipMs) => {
                    // Same wait as processTurn: the vocabulary hints come from
                    // the finance context, which may still be building on turn 1.
                    if (!ctxRef.current && ctxPromiseRef.current) await ctxPromiseRef.current;
                    return transcribeTurnDetailed(clipUri, clipMs, {
                        language: languageRef.current,
                        vocabularyHints: buildMerchantVocabulary(ctxRef.current, languageRef.current),
                    });
                },
                startContinuation: (cb, windowMs) => {
                    listenGuardRef.current = true;
                    void startListening({
                        noSpeechTimeoutMs: windowMs,
                        onLevel: (db) => {
                            if (!bgPausedRef.current) setLevel(db);
                        },
                        onSpeechStart: () => {
                            if (!bgPausedRef.current) setHeardSpeech(true);
                            cb.onSpeechStart();
                        },
                        onSilence: (clipUri, clipMs) => {
                            listenGuardRef.current = false;
                            cb.onClip(clipUri, clipMs);
                        },
                        onNoSpeech: () => {
                            listenGuardRef.current = false;
                            cb.onNoSpeech();
                        },
                        onError: (err) => {
                            listenGuardRef.current = false;
                            cb.onError(err);
                        },
                    }).catch((err) => {
                        listenGuardRef.current = false;
                        cb.onError(err);
                    });
                },
                cancelContinuation: async () => {
                    await cancelListening();
                    listenGuardRef.current = false;
                },
            },
        });
        earlyTurnRef.current = turn;
        void turn.result.then(async (outcome) => {
            if (earlyTurnRef.current !== turn) return; // abandoned or superseded
            earlyTurnRef.current = null;
            if (!activeRef.current || outcome.kind === 'abandoned') return;
            if (outcome.kind === 'transcript') {
                await processTurnRef.current(uri, durationMs, outcome.transcript);
            } else if (outcome.kind === 'error') {
                await cancelListening().catch(() => {});
                listenGuardRef.current = false;
                await handleTurnError(outcome.error, () => beginListeningRef.current());
            } else {
                await cancelListening().catch(() => {});
                listenGuardRef.current = false;
                beginListeningRef.current();
            }
        });
    }, [abandonEarlyTurn, handleTurnError]);

    // Keep the refs pointed at the latest callbacks.
    useEffect(() => { beginListeningRef.current = beginListening; }, [beginListening]);
    useEffect(() => { processTurnRef.current = processTurn; }, [processTurn]);
    useEffect(() => { handleEarlyClipRef.current = handleEarlyClip; }, [handleEarlyClip]);
    useEffect(() => { stateRef.current = state; }, [state]);
    useEffect(() => { if (userId) characterRef.current = currentSolonCharacter(userId); }, [character, userId]);

    const pauseForBackground = useCallback(async () => {
        bgPausedRef.current = true;
        bgResumeListeningRef.current = stateRef.current === 'listening' && !mutedRef.current;
        if (stateRef.current === 'listening') {
            listenGuardRef.current = false;
            clearRetryTimer();
            pendingTranscriptRef.current = null;
            abandonEarlyTurn();
            await cancelListening().catch(() => {});
        }
    }, [abandonEarlyTurn, clearRetryTimer]);

    // ── Mount: start listening NOW, build the finance context in parallel ────
    useEffect(() => {
        activeRef.current = true;
        audioHoldRef.current = beginSolonCallAudioActivity();
        const unmarkMounted = markSolonCallMounted();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

        // Solon was completely dark in analytics. Mark the call attempt and treat
        // reaching the voice agent as an activation moment (it's the headline
        // differentiator); no-ops if the user already activated elsewhere.
        callStartRef.current = Date.now();
        Analytics.solonCallStarted({ is_free_call: isFreeCall });
        void markActivatedOnce('solon_call');
        // Activation just fired — redeem any pending referral so the reward is
        // credited on activation, not install (growth plan #6).
        void claimReferrerRewardOnce();

        // Kick off the context build in the background. processTurn awaits this
        // promise before the brain phase, so the first turn still sees the real
        // finances — the build just overlaps the user's first utterance instead
        // of holding the call in "connecting" first.
        // Never rejects. getUser() was a network round-trip whose fetch blip read
        // as "signed out" and hung the call up on arrival; the local session is
        // enough here. getSession() can still refresh a near-expiry token, so the
        // GREETING waits on identity only behind a deadline (below) — the right
        // voice when it can be, on time regardless. The first turn's context
        // awaits the real answer.
        const identityPromise = resolveCallIdentity({
            getSessionUserId: async () => (await supabase.auth.getSession()).data.session?.user?.id ?? null,
            loadCharacter: loadSolonCharacter,
            characterDeadlineMs: CALL_CHARACTER_DEADLINE_MS,
            onUserId: (id) => { if (activeRef.current) setUserId(id); },
        }).then((identity) => {
            if (activeRef.current && identity.userId) {
                characterRef.current = currentSolonCharacter(identity.userId);
            }
            return identity;
        });
        ctxPromiseRef.current = withLanguageRequest(async request => {
            const { userId: id } = await identityPromise;
            assertLanguageRequestCurrent(request);
            if ((id ?? null) !== request.accountId) {
                const error = new Error('Call account changed');
                error.name = 'AbortError';
                throw error;
            }
            // Never install finances built for a previous language/auth session.
            ctxUserIdRef.current = id ?? null;
            return buildAtlasContext(id ?? '');
        }).then(context => {
            if (activeRef.current) {
                ctxRef.current = context;
                ctxBuiltAtRef.current = Date.now();
            }
        }).catch(() => {
            // A superseded or failed context needs a fresh call. No stale or
            // anonymous context is sent under the new account's credentials.
            if (!activeRef.current) return;
            activeRef.current = false;
            ctxRef.current = null;
            navigateOut();
        });

        // Solon speaks first so the call doesn't open on dead air, then listens.
        // Language + context build run concurrently — neither blocks the other.
        void (async () => {
            try {
                const lang = await resolveLanguage();
                languageRef.current = lang.code;
            } catch {
                languageRef.current = DEFAULT_LANGUAGE;
            }
            await awaitWithDeadline(identityPromise, CALL_GREETING_IDENTITY_DEADLINE_MS, null);
            if (!activeRef.current) return;
            await speakTextRef.current(
                // characterRef, not the hook value: this runs inside a mount
                // effect whose closure would otherwise hold the default.
                getCallGreeting(languageRef.current, characterRef.current),
                { isGreeting: true, resumeListeningOnEnd: true },
            );
        })();

        return () => {
            activeRef.current = false;
            listenGuardRef.current = false;
            earlyTurnRef.current?.abandon();
            earlyTurnRef.current = null;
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
            audioHoldRef.current?.();
            unmarkMounted();
            // Every exit (hang-up button, fatal error, back-gesture) unmounts the
            // screen, so this []-cleanup is the one place that always runs once.
            // persistTranscript is idempotent — a user hang-up already saved in
            // handleEndCall; this catches back-gesture and fatal exits.
            void persistTranscript();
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
    }, [isFreeCall, persistTranscript, navigateOut]);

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

            if (bgMs > BACKGROUND_END_MS) {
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
            speakingPhaseRef.current += 0.33;
            setSpeakingEnergy(speakingEnvelope(speakingPhaseRef.current, chunkPulseRef.current));
            chunkPulseRef.current *= 0.85; // decay the per-chunk kick
        }, 66);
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
            // Local session, not a getUser() network call (a blip would just
            // skip the pitch, but there is no reason to pay the round trip).
            const sessionUserId = (await supabase.auth.getSession()).data.session?.user?.id;
            if (!sessionUserId) return false;
            if (await hasSeenNudge(sessionUserId, NUDGE_KEYS.valueMomentPaywall)) return false;
            await markNudgeSeen(sessionUserId, NUDGE_KEYS.valueMomentPaywall, 'acted');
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
        abandonEarlyTurn();
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        await endCallTeardown();
        audioHoldRef.current?.();
        // Save the transcript now, AWAITED so the history screen never reads
        // storage before the write lands ([]-cleanup is the backstop for
        // non-hang-up exits).
        const hasTranscript = await persistTranscript();
        const fromHangUpButton = hangUpButtonRef.current;
        hangUpButtonRef.current = false;
        // If the warm value-moment paywall is shown, defer navigation until it's
        // dismissed (its onClose / onSubscribe exit via navigateOut).
        if (await maybeShowSolonValuePaywall()) return;
        // The explicit End-call tap after a real conversation lands on the saved
        // transcript — that's where the call's figures live now. Swipe-down and
        // "Open text chat" exits keep their own meaning. Dismiss the modal FIRST,
        // then push (leaveModalTo pattern — pushing from inside a dismissing
        // modal mounts the target behind it).
        if (hasTranscript && fromHangUpButton && exitTargetRef.current !== 'chat') {
            allowExitRef.current = true;
            router.back();
            router.push('/solon-transcripts' as never);
            return;
        }
        navigateOut();
    }, [abandonEarlyTurn, clearPlaybackEndSub, clearRetryTimer, maybeShowSolonValuePaywall, navigateOut, persistTranscript]);

    useEffect(() => { handleEndCallRef.current = handleEndCall; }, [handleEndCall]);
    useEffect(() => onLanguageChange(resolved => {
        if (userId && getLanguageAccount() !== userId) {
            activeRef.current = false;
            ctxRef.current = null;
            navigateOut(); // unmount teardown stops microphone, playback, and old context
            return;
        }
        if (languageRef.current === resolved.code) return;
        languageRef.current = resolved.code;
        clearRetryTimer();
        abandonEarlyTurn();
        void stopVoicePlayback().catch(() => {});
    }), [userId, navigateOut, clearRetryTimer, abandonEarlyTurn]);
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
            abandonEarlyTurn();
            await cancelListening();
        }
    }, [state, abandonEarlyTurn, clearRetryTimer]);

    // Speakerphone toggle. The session must stay constant for a whole clip —
    // flipping it mid-playback interrupts the clip and it never re-listens — so
    // while Solon is SPEAKING this still only flips the flag and the route
    // lands on his next reply.
    //
    // Any other time (idle, listening, thinking) there is no clip to interrupt,
    // so the route is applied immediately. Without this the button did nothing
    // audible until the next reply, which read as broken rather than deferred.
    const handleToggleSpeaker = useCallback(async () => {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        const next = !speakerRef.current;
        speakerRef.current = next;
        setSpeakerOn(next);
        if (stateRef.current !== 'speaking') {
            await setSpeakingAudioSession(next).catch(() => {});
        }
    }, []);

    // Overflow menu — "Open text chat" ends the call exactly like the End call
    // button (teardown, analytics, free-call paywall) but exits into the text
    // Solon chat instead of returning to wherever the call was started from.
    const handleOpenTextChat = useCallback(() => {
        exitTargetRef.current = 'chat';
        void handleEndCallRef.current();
    }, []);

    // Clears the screen AND the persisted-transcript mirror — what the user
    // explicitly erased must not resurface on the history screen after hang-up.
    // Solon's rolling memory (historyRef) is deliberately untouched so clearing
    // doesn't silently amnesia him mid-call.
    const handleClearTranscript = useCallback(() => {
        setEntries([]);
        setLastTurn(null);
        captionChunksRef.current.clear();
        currentCaptionEntryIdRef.current = null;
        pendingUserEntryIdRef.current = null;
        transcriptTurnIndexByEntryRef.current.clear();
        transcriptTurnsRef.current = [];
    }, []);

    const openHeaderMenu = useCallback(() => {
        Alert.alert(
            translateUiString('Call options'),
            translateUiString('Clearing only hides the transcript — Solon still remembers the conversation.'),
            [
                // Exactly three: Android's Alert keeps only the first three
                // buttons, so a fourth would silently delete Cancel and leave
                // "Clear transcript" as the exposed tap. Changing character
                // lives on the header title instead.
                { text: translateUiString('Open text chat'), onPress: handleOpenTextChat },
                { text: translateUiString('Clear transcript'), onPress: handleClearTranscript },
                { text: translateUiString('Cancel'), style: 'cancel' },
            ],
        );
    }, [handleClearTranscript, handleOpenTextChat]);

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
        // Cut off mid-sentence: the character freezes, then looks offended.
        setCheckingFinances(false);
        cueAvatar('interrupted');
        // Before playback stops: the history keeps what they heard, not the whole generated reply.
        historyRef.current = replyHeardRef.current.cutShort(historyRef.current, 'tap');
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        await cancelListening().catch(() => {});
        await stopVoicePlayback().catch(() => {});
    }, [state, cueAvatar]);

    // Poking or tickling the character buzzes harder as it loses patience.
    const handleAvatarPoked = useCallback((strength: 'light' | 'medium' | 'heavy') => {
        const style = strength === 'heavy'
            ? Haptics.ImpactFeedbackStyle.Heavy
            : strength === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
        void Haptics.impactAsync(style).catch(() => {});
    }, []);

    // ── Visual mapping ───────────────────────────────────────────────────────
    // `speaking` takes precedence over `muted`: mute is mic-only, so while Solon
    // is talking we keep showing him speak (orb alive) and just flag the mic.
    const stateInfo = (() => {
        if (state === 'speaking') {
            return {
                label: translateUiString('Speaking…'),
                subtitle: callPrompt
                    ?? (muted
                        ? translateUiString('Mic muted — tap the mic to reply')
                        : translateUiString('Tap to cut in')),
            };
        }
        if (muted) {
            return {
                label: translateUiString('Muted'),
                subtitle: translateUiString('Tap the mic to talk'),
            };
        }
        switch (state) {
            case 'listening':
                return {
                    label: translateUiString(heardSpeech ? 'Hearing you…' : 'Listening…'),
                    subtitle: callPrompt ?? translateUiString(
                        heardSpeech ? 'Keep talking — tap Send when done' : 'Speak — tap Send when done',
                    ),
                };
            case 'processing':
                return {
                    label: translateUiString('Thinking…'),
                    subtitle: translateUiString('Checking your finances'),
                };
            case 'error':
                return {
                    label: translateUiString('Connection issue'),
                    subtitle: translateUiString(
                        normalizeVoiceErrorSubtitle(errorMessage),
                    ),
                };
            case 'connecting':
                return {
                    label: translateUiString('Connecting…'),
                    subtitle: translateUiString('Getting your finances ready…'),
                };
            default:
                return {
                    label: translateUiString('Connecting…'),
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
    // The orb scales with the phone: a little larger on Plus/Max, smaller on
    // SE-class widths, so it never crowds the controls or floats undersized.
    const { width: windowWidth } = useWindowDimensions();
    const orbSize = Math.round(Math.min(280, Math.max(200, windowWidth * 0.64)));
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

    // ── Call timer. The header shows how long you've been on, the way any
    //    other call does — it stops the call feeling open-ended.
    const [elapsedSec, setElapsedSec] = useState(0);
    const callStartedAtRef = useRef<number | null>(null);
    const timerRunning = state !== 'connecting';
    useEffect(() => {
        if (!timerRunning) return;
        // Derive from a wall-clock baseline: JS timers are suspended while the
        // app is backgrounded, so counting ticks loses whatever time the user
        // spent in another app, and setInterval drifts over a long call.
        if (callStartedAtRef.current === null) callStartedAtRef.current = Date.now();
        const tick = () => {
            const startedAt = callStartedAtRef.current;
            if (startedAt !== null) setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
        };
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
    }, [timerRunning]);
    const elapsedLabel = useMemo(() => {
        const mins = Math.floor(elapsedSec / 60);
        const secs = elapsedSec % 60;
        // Digits only — nothing here needs translating.
        return mins + ':' + (secs < 10 ? '0' : '') + secs;
    }, [elapsedSec]);

    const connecting = state === 'connecting';
    // A mid-turn swap would leave a chunk synthesized in the old voice, so the
    // chip is inert while Solon is speaking or a turn is being processed.
    const characterChipDisabled = state === 'speaking' || state === 'processing';

    return (
        <View style={[styles.container, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 }]}>
            <View style={styles.headerRow}>
                <View style={styles.headerSideLeft}>
                    {/* The visible twin of swipe-down-to-dismiss: both go through
                        beforeRemove, which runs the same end-of-call teardown. */}
                    <Pressable
                        onPress={() => router.back()}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('End call and go back')}
                    >
                        <ChevronDown size={24} color={textTok.primary} />
                    </Pressable>
                </View>
                {/* The title doubles as the character picker. A mid-turn swap
                    would leave half a reply in the old voice, so it dims and
                    reports itself disabled while he speaks or thinks. */}
                <Pressable
                    onPress={() => setCharacterPickerVisible(true)}
                    disabled={characterChipDisabled}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString(SOLON_CHARACTER_CHIP_A11Y)}
                    accessibilityState={{ disabled: characterChipDisabled }}
                    style={[styles.header, characterChipDisabled && styles.headerDisabled]}
                >
                    <Text style={styles.headerTitle}>Solon</Text>
                    <Text style={styles.headerTimer}>{elapsedLabel}</Text>
                </Pressable>
                <View style={styles.headerSideRight}>
                    <Pressable
                        onPress={openHeaderMenu}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Call options')}
                    >
                        <MoreVertical size={22} color={textTok.primary} />
                    </Pressable>
                </View>
            </View>

            <View style={[styles.orbWrapper, { width: orbSize, height: orbSize }]}>
                {/* Tap-to-interrupt: while Solon speaks, the orb is a guaranteed
                    cut-in even if VAD barge-in is flaky. Disabled otherwise so it
                    never intercepts touches in other states. */}
                <Pressable
                    onPress={handleTapInterrupt}
                    disabled={state !== 'speaking' || muted}
                    style={[styles.orbPressable, { width: orbSize, height: orbSize }]}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: state !== 'speaking' || muted }}
                    accessibilityLabel={translateUiString('Interrupt Solon')}
                    accessibilityHint={translateUiString('Stops Solon talking so you can speak')}
                >
                    <SolonCallVisual
                        character={character}
                        state={state}
                        muted={muted}
                        energy={orbEnergy}
                        size={orbSize}
                        reduceMotion={reduceMotion}
                        mood={avatarMood}
                        checkingFinances={checkingFinances}
                        cue={avatarCue}
                        onPoked={handleAvatarPoked}
                    />
                </Pressable>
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
                    {/* One hue: the ORB carries the state now, so a coloured
                        label would say the same thing twice. An error still
                        goes red — that one is worth shouting. */}
                    <Text style={[styles.stateLabel, state === 'error' ? { color: danger.base } : null]}>
                        {stateInfo.label}
                    </Text>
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

            {/* The whole conversation, scrollable, newest at the bottom. Nothing
                is truncated any more — the list scrolls instead. A plain
                ScrollView is fine inside the modal: it only claims the vertical
                gesture once its own content overflows, so swipe-down-to-dismiss
                (and the beforeRemove end-call hook) still work from the rest of
                the screen. Doubles as the flex spacer above the controls. */}
            <ScrollView
                ref={transcriptScrollRef}
                style={styles.transcriptScroll}
                contentContainerStyle={styles.transcriptScrollContent}
                showsVerticalScrollIndicator={false}
                onContentSizeChange={() => {
                    if (transcriptAutoFollowRef.current) {
                        transcriptScrollRef.current?.scrollToEnd({ animated: !reduceMotion });
                    }
                }}
                onScroll={(event) => {
                    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
                    const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
                    transcriptAutoFollowRef.current = distanceFromBottom <= 48;
                }}
                scrollEventThrottle={100}
            >
                {!connecting && !recoveryVisible && entries.map((entry) => {
                    return (
                        <Animated.View
                            key={entry.id}
                            style={styles.transcriptCard}
                            entering={reduceMotion ? undefined : FadeInDown.duration(320)}
                            layout={reduceMotion ? undefined : LinearTransition.duration(180)}
                        >
                            {!!entry.you && (
                                <>
                                    <Text style={styles.transcriptCaption}>YOU SAID</Text>
                                    <Text style={styles.transcriptIn}>{entry.you}</Text>
                                </>
                            )}
                            {/* Spacing comes from transcriptCard's `gap`; an
                                extra margin here stacked on top of it. */}
                            {entry.solon ? (
                                <>
                                    <Text style={styles.transcriptCaption}>SOLON</Text>
                                    {/* Caption text is driven by the audio clock. If the
                                        user cuts in, it stays at the last heard word. */}
                                    <Text style={styles.transcriptOut}>
                                        {entry.spokenSolon || '…'}
                                    </Text>
                                </>
                            ) : null}
                        </Animated.View>
                    );
                })}
                {!connecting && !recoveryVisible && !!lastTurn && entries.length > 0 && (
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
            </ScrollView>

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
                            ? <MicOff size={22} color={danger.base} />
                            : <Mic size={22} color={textTok.primary} />}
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
                        <Volume2 size={22} color={speakerOn ? accent.light : textTok.primary} />
                    </Pressable>
                    <Text style={styles.controlLabel}>Speaker</Text>
                </View>

                <View style={styles.controlSlot}>
                    <Pressable
                        onPress={() => {
                            hangUpButtonRef.current = true;
                            void handleEndCall();
                        }}
                        style={styles.endCallButton}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('End call')}
                    >
                        <PhoneOff size={26} color={danger.on} />
                    </Pressable>
                    <Text style={styles.controlLabel}>End call</Text>
                </View>

                <View style={styles.controlSlot}>
                    <Pressable
                        onPress={handleSendNow}
                        disabled={state !== 'listening' || muted}
                        style={[
                            styles.smallButton,
                            (state !== 'listening' || muted) && styles.smallButtonDisabled,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Send now')}
                    >
                        <Send size={20} color={state !== 'listening' || muted ? textTok.secondary : accent.light} />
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
                onClose={() => { setValuePaywallVisible(false); navigateOut(); }}
            />

            <SolonCharacterPickerSheet
                visible={characterPickerVisible}
                value={character}
                source="call"
                onSelect={(next) => { void setCharacter(next, 'call'); }}
                style={coachLevel}
                onStyleChange={(level) => { void setCoachLevel(level, 'call'); }}
                swearing={solonSwearing}
                swearingSaving={solonSwearingSaving}
                onSwearingChange={(on) => { void setSolonSwearing(on); }}
                onDismiss={() => setCharacterPickerVisible(false)}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: surface.screen, alignItems: 'center', paddingHorizontal: 24 },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        marginBottom: 32,
    },
    // 44pt sides so the two header taps clear the minimum touch target.
    headerSideLeft: { width: 44, alignItems: 'flex-start' },
    headerSideRight: { width: 44, alignItems: 'flex-end' },
    header: { alignItems: 'center', flex: 1, gap: 1 },
    headerDisabled: { opacity: 0.45 },
    headerTitle: {
        color: textTok.primary,
        fontSize: 17,
        lineHeight: 22,
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.2,
    },
    headerTimer: {
        color: textTok.secondary,
        fontSize: 12,
        lineHeight: 16,
        // Monospace so the digits don't shuffle the title as seconds tick over.
        fontFamily: 'JetBrainsMono_500Medium',
    },
    orbWrapper: { alignItems: 'center', justifyContent: 'center', height: 240, width: 240 },
    orbPressable: { alignItems: 'center', justifyContent: 'center', height: 240, width: 240 },
    stateBlock: { alignItems: 'center', marginTop: 28 },
    stateLabel: {
        color: textTok.primary,
        fontSize: 22,
        lineHeight: 28,
        fontFamily: 'Inter_700Bold',
    },
    stateSubtitle: {
        color: textTok.secondary,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
        textAlign: 'center',
    },
    transcriptScroll: { flex: 1, width: '100%', marginTop: 8 },
    // Deliberately NO flexGrow/justifyContent here — the same pitfall the chat
    // list documents: growing + bottom-aligning the content container makes the
    // top of the transcript unreachable once it overflows. Top-anchored content
    // plus scrollToEnd on growth gives the same "newest at the bottom" feel.
    transcriptScrollContent: { paddingBottom: 8 },
    transcriptCard: {
        marginTop: 12,
        backgroundColor: surface.card,
        borderRadius: radius.control,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: border.hairline,
        width: '100%',
        gap: 6,
    },
    transcriptCaption: {
        color: textTok.weekday,
        fontSize: 11,
        lineHeight: 16,
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 0.4,
        textTransform: 'uppercase',
    },
    transcriptIn: {
        color: textTok.secondary,
        fontSize: 15,
        lineHeight: 22,
        // Deliberately NO fontFamily: Inter is registered one face per family,
        // so naming it here makes `fontStyle` a no-op and the quote renders
        // upright. The system face is the only one with a real italic.
        fontStyle: 'italic',
    },
    transcriptOut: {
        color: textTok.primary,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    transcriptMeta: {
        color: textTok.weekday,
        fontSize: 11,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
        marginTop: 10,
        textAlign: 'right',
    },
    endCallButton: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: danger.base,
        alignItems: 'center',
        justifyContent: 'center',
        // No glow: an RN shadow on this button read as a smear on Fabric, and
        // the design gets its emphasis from size and colour instead.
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
        backgroundColor: surface.card,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: border.hairline,
    },
    // Mic off is the one "something is not working the way you expect" state on
    // this screen, so it is the one that goes red.
    smallButtonActive: { backgroundColor: danger.wash, borderColor: danger.border },
    smallButtonSpeakerOn: { backgroundColor: accent.washStrong, borderColor: border.accentStrong },
    smallButtonDisabled: { opacity: 0.35 },
    controlLabel: {
        color: textTok.secondary,
        fontSize: 11,
        lineHeight: 16,
        fontFamily: 'Inter_600SemiBold',
        marginTop: 8,
    },
});
