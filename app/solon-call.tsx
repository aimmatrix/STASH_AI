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
//   Speaking (streaming TTS, barge-in armed) → Listening → … → idle
//
// On mount we build the SAME AtlasFinancialContext the text chat uses so Solon
// can actually see the user's pots, cards, obligations, net worth, etc., then
// carry a rolling history across turns. Barge-in lets the user cut in while
// Solon is talking. Pro-gating + daily STT/TTS budgets are inherited from the
// reused whisper-stt / tts-stream pipeline; classifyVoiceError decides whether
// an error is fatal (hang up) or transient (retry with backoff).

import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Mic, MicOff, PhoneOff, Send } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ParticleOrb } from '../components/ParticleOrb';
import { buildAtlasContext } from '../lib/atlasContext';
import type { AtlasFinancialContext } from '../lib/gemini_v2';
import { supabase } from '../lib/supabase';
import {
    type CallState,
    type ChatTurn,
    type VoiceTurnResult,
    cancelListening,
    classifyVoiceError,
    endCallTeardown,
    forceSendListening,
    reassertRecordSession,
    runVoiceTurn,
    startBargeInListen,
    startListening,
    stopBargeInListen,
} from '../lib/solonCall';
import {
    playVoiceTts,
    stopVoicePlayback,
    subscribeVoicePlaybackEnd,
} from '../lib/voice/tts';

const MAX_CONSECUTIVE_ERRORS = 3;
const RETRY_BACKOFF_MS = 800;

export default function SolonCall() {
    const insets = useSafeAreaInsets();
    const [state, setState] = useState<CallState>('connecting');
    const [lastTurn, setLastTurn] = useState<VoiceTurnResult | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [level, setLevel] = useState(-160);
    const [muted, setMuted] = useState(false);
    const [turnCount, setTurnCount] = useState(0);

    const activeRef = useRef(true);                       // false once the user ends the call
    const mutedRef = useRef(false);                       // mirror of `muted` for callbacks
    const consecutiveErrorsRef = useRef(0);
    const historyRef = useRef<ChatTurn[]>([]);            // rolling conversation memory
    const ctxRef = useRef<AtlasFinancialContext | null>(null);

    // Single-recorder discipline: only ONE listen (foreground or barge-in) may
    // be active at a time. `listenGuardRef` prevents the playback-end listener
    // and a barge-in interrupt from both kicking off beginListening at once.
    const listenGuardRef = useRef(false);
    // Unsubscriber for the one-shot playback-end listener armed per spoken turn.
    const playbackEndUnsubRef = useRef<(() => void) | null>(null);
    // True while barge-in is armed (Solon is speaking, mic listening for a cut-in).
    const bargeInArmedRef = useRef(false);

    // ── Forward declaration plumbing ─────────────────────────────────────────
    // beginListening, processTurn and speakTurn are mutually recursive (a turn
    // leads to speaking, speaking's end leads back to listening, a barge-in
    // leads back to a turn). Hold them in refs so each callback can reference
    // the others without a declaration-order problem.
    const beginListeningRef = useRef<() => void>(() => {});
    const processTurnRef = useRef<(uri: string, durationMs: number) => Promise<void>>(async () => {});

    // Tear down whatever playback-end subscription is currently armed.
    const clearPlaybackEndSub = useCallback(() => {
        if (playbackEndUnsubRef.current) {
            playbackEndUnsubRef.current();
            playbackEndUnsubRef.current = null;
        }
    }, []);

    // Stop any in-flight barge-in listen + drop its armed flag.
    const disarmBargeIn = useCallback(async () => {
        if (bargeInArmedRef.current) {
            bargeInArmedRef.current = false;
            await stopBargeInListen().catch(() => {});
        }
    }, []);

    // Fatal error → tell the user, tear down, pop the screen.
    const hangUpFatal = useCallback(async (message: string) => {
        activeRef.current = false;
        setState('error');
        setErrorMessage(message);
        clearPlaybackEndSub();
        await endCallTeardown().catch(() => {});
        Alert.alert('Call ended', message);
        router.back();
    }, [clearPlaybackEndSub]);

    // ── The auto-loop ────────────────────────────────────────────────────────
    const beginListening = useCallback(() => {
        if (!activeRef.current || mutedRef.current) return;
        // Guard against double-entry (barge-in interrupt racing the
        // playback-end listener). Only one recorder may be live.
        if (listenGuardRef.current) return;
        listenGuardRef.current = true;

        setState('listening');
        setErrorMessage(null);

        void startListening({
            onLevel: (db) => setLevel(db),
            onSilence: (uri, durationMs) => {
                listenGuardRef.current = false;
                if (!activeRef.current) return;
                void processTurnRef.current(uri, durationMs);
            },
            onNoSpeech: () => {
                // Silence with no speech detected — just loop back into listening.
                listenGuardRef.current = false;
                if (activeRef.current && !mutedRef.current) beginListeningRef.current();
            },
            onError: (err) => {
                listenGuardRef.current = false;
                setErrorMessage(err.message);
                setState('error');
            },
        }).catch((err) => {
            listenGuardRef.current = false;
            setErrorMessage(err instanceof Error ? err.message : String(err));
            setState('error');
        });
    }, []);

    // Speak Solon's reply, then ALWAYS return to listening when it ends.
    //
    // The audio session is set to PlayAndRecord ONCE here, BEFORE playback, and
    // kept constant for the whole turn (playVoiceTts gets keepRecordingMode so it
    // never flips it). That single change fixes BOTH reported bugs: (a) the clip
    // actually finishes → didJustFinish → playback-end → re-listen fires; and
    // (b) the barge-in mic detector can run during playback. The previous code
    // flipped the session mid-playback, which interrupted the clip (no
    // didJustFinish → never re-listened) and thrashed the mic (no interrupt).
    const speakTurn = useCallback(async (turn: VoiceTurnResult) => {
        if (!activeRef.current) return;

        historyRef.current = turn.history;
        setLastTurn(turn);
        setTurnCount((n) => n + 1);
        consecutiveErrorsRef.current = 0;
        setState('speaking');

        // Record-capable session BEFORE playback, kept constant all turn.
        await reassertRecordSession().catch(() => {});
        if (!activeRef.current || mutedRef.current) return;

        // GUARANTEED return-to-listening: fires exactly once when the clip ends —
        // whether it finishes on its own, is cut off by speak-barge-in, or by a
        // tap. Stops the detector, then starts a FRESH foreground listen. There is
        // deliberately NO bargeInArmedRef guard here: re-listen must ALWAYS happen
        // when Solon stops (that guard was why it never returned to listening).
        clearPlaybackEndSub();
        bargeInArmedRef.current = true;   // detector owns the recorder until re-listen
        let reListened = false;
        const reListen = () => {
            if (reListened) return;
            reListened = true;
            clearPlaybackEndSub();
            bargeInArmedRef.current = false;
            void stopBargeInListen()
                .catch(() => {})
                .finally(() => {
                    if (activeRef.current && !mutedRef.current) beginListeningRef.current();
                });
        };
        playbackEndUnsubRef.current = subscribeVoicePlaybackEnd(reListen);

        try {
            // keepRecordingMode → playVoiceTts does NOT flip the session to
            // playback-only (which previously killed the detector + interrupted
            // playback). Resolves once playback STARTS streaming.
            await playVoiceTts(turn.transcript_out, { keepRecordingMode: true });
        } catch (err) {
            // TTS failure (budget/auth/etc.) shouldn't strand the call mid-turn.
            clearPlaybackEndSub();
            bargeInArmedRef.current = false;
            await stopBargeInListen().catch(() => {});
            const e = classifyVoiceError(err);
            if (e.fatal) {
                await hangUpFatal(e.message);
                return;
            }
            consecutiveErrorsRef.current += 1;
            setErrorMessage(e.message);
            if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
                await hangUpFatal('Too many consecutive errors. Hanging up.');
                return;
            }
            setTimeout(() => {
                if (activeRef.current && !mutedRef.current) beginListeningRef.current();
            }, RETRY_BACKOFF_MS);
            return;
        }

        // Playback is streaming. If it already ended during setup (very short clip
        // → reListen ran and cleared the sub), or the call ended / muted, don't
        // arm the detector — it would fight the fresh foreground listen.
        if (!activeRef.current || mutedRef.current || playbackEndUnsubRef.current == null) return;

        // Best-effort SPEAK-to-interrupt: a metering-only detector. On sustained
        // speech ONSET it stops Solon → playback-end fires → reListen starts a
        // CLEAN foreground listen (Solon silent → no echo) that captures the
        // reply. If the device can't record during playback, onset simply never
        // fires and we fall back to the natural playback-end re-listen. Tapping
        // the orb (handleTapInterrupt) is the guaranteed interrupt regardless.
        void startBargeInListen({
            onSpeechStart: () => {
                if (!bargeInArmedRef.current || !activeRef.current || mutedRef.current) return;
                void stopVoicePlayback().catch(() => {});   // → playback-end → reListen
            },
            onLevel: (db) => setLevel(db),
        }).catch(() => { /* best-effort */ });
    }, [clearPlaybackEndSub, hangUpFatal]);

    // Run one turn: STT → context-aware Solon → reply, then speak it.
    const processTurn = useCallback(async (uri: string, durationMs: number) => {
        if (!activeRef.current) return;
        // A turn may be kicked off by a barge-in interrupt; make sure no stray
        // barge-in recorder is still live before we transcribe.
        await disarmBargeIn();
        clearPlaybackEndSub();
        setState('processing');

        try {
            // ctxRef is populated on mount before the first listen and
            // buildAtlasContext is contractually non-throwing (always returns a
            // structurally-complete context, minimal on failure). Guard defends
            // a theoretical null by rebuilding a real minimal context rather than
            // casting `{}` — an empty object would make getAtlasResponse read
            // .currency_symbol / .wallet_balance.toFixed on undefined.
            if (!ctxRef.current) {
                ctxRef.current = await buildAtlasContext('');
                if (!activeRef.current) return;
            }
            const turn = await runVoiceTurn(
                uri,
                durationMs,
                historyRef.current,
                ctxRef.current,
            );
            if (!activeRef.current) return;

            if (turn.empty) {
                // Blank / punctuation-only transcript — NOT an error. Re-listen
                // without bumping the error counter.
                beginListeningRef.current();
                return;
            }

            await speakTurn(turn);
        } catch (err) {
            if (!activeRef.current) return;
            const e = classifyVoiceError(err);
            if (e.fatal) {
                await hangUpFatal(e.message);
                return;
            }
            consecutiveErrorsRef.current += 1;
            setErrorMessage(e.message);
            setState('error');
            if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
                await hangUpFatal('Too many consecutive errors. Hanging up.');
                return;
            }
            setTimeout(() => {
                if (activeRef.current && !mutedRef.current) beginListeningRef.current();
            }, RETRY_BACKOFF_MS);
        }
    }, [clearPlaybackEndSub, disarmBargeIn, speakTurn, hangUpFatal]);

    // Keep the refs pointed at the latest callbacks.
    useEffect(() => { beginListeningRef.current = beginListening; }, [beginListening]);
    useEffect(() => { processTurnRef.current = processTurn; }, [processTurn]);

    // ── Mount: build finance context, then start the call ────────────────────
    useEffect(() => {
        activeRef.current = true;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

        (async () => {
            setState('connecting');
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
            if (!activeRef.current) return;
            beginListeningRef.current();
        })();

        return () => {
            activeRef.current = false;
            listenGuardRef.current = false;
            bargeInArmedRef.current = false;
            if (playbackEndUnsubRef.current) {
                playbackEndUnsubRef.current();
                playbackEndUnsubRef.current = null;
            }
            endCallTeardown().catch(() => {});
        };
    }, []);

    const handleEndCall = useCallback(async () => {
        activeRef.current = false;
        clearPlaybackEndSub();
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        await endCallTeardown();
        router.back();
    }, [clearPlaybackEndSub]);

    const handleToggleMute = useCallback(async () => {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        if (mutedRef.current) {
            // Unmute → resume the listening loop.
            mutedRef.current = false;
            setMuted(false);
            if (state !== 'speaking' && state !== 'processing') beginListeningRef.current();
        } else {
            // Mute → cancel any in-flight recording, stop playback + barge-in,
            // then freeze in the muted state.
            mutedRef.current = true;
            setMuted(true);
            listenGuardRef.current = false;
            clearPlaybackEndSub();
            await disarmBargeIn();
            await stopVoicePlayback().catch(() => {});
            await cancelListening();
        }
    }, [state, clearPlaybackEndSub, disarmBargeIn]);

    const handleSendNow = useCallback(async () => {
        if (state !== 'listening') return;
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        forceSendListening();
    }, [state]);

    // RELIABLE tap-to-interrupt: tapping the orb while Solon is speaking always
    // cuts him off, even if VAD barge-in is flaky (echo, quiet mic, Simulator).
    // We disarm the barge-in recorder FIRST (so it can't also fire onSpeech and
    // race a second turn — and so its bargeInArmedRef flag is cleared), then stop
    // playback. stopVoicePlayback fires playback-end, and because barge-in is now
    // disarmed that listener re-listens with a FRESH full recorder — giving the
    // user a clean turn to speak.
    const handleTapInterrupt = useCallback(async () => {
        if (state !== 'speaking' || mutedRef.current || !activeRef.current) return;
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        await disarmBargeIn();
        await stopVoicePlayback().catch(() => {});
    }, [state, disarmBargeIn]);

    // ── Visual mapping ───────────────────────────────────────────────────────
    const stateInfo = (() => {
        if (muted) return { label: 'Muted', color: '#6B7280', subtitle: 'Tap the mic to resume' };
        switch (state) {
            case 'listening':  return { label: 'Listening…', color: '#10B981', subtitle: 'Speak — tap Send when done' };
            case 'processing': return { label: 'Thinking…', color: '#F59E0B', subtitle: 'Checking your finances' };
            case 'speaking':   return { label: 'Speaking…', color: '#3B82F6', subtitle: 'Speak or tap the orb to cut in' };
            case 'error':      return { label: 'Connection issue', color: '#EF4444', subtitle: errorMessage ?? 'Retrying…' };
            case 'connecting': return { label: 'Connecting…', color: '#6B7280', subtitle: 'Getting your finances ready…' };
            default:           return { label: 'Connecting…', color: '#6B7280', subtitle: 'Getting your finances ready…' };
        }
    })();

    // Map call state → particle-sphere energy (0..1).
    //   listening: tracks live dB level (loud speech → high energy)
    //   speaking:  steady mid-energy hum (Solon talking)
    //   processing/connecting: high energy while it works
    //   muted/idle/error: dormant
    const orbEnergy = useMemo(() => {
        if (muted) return 0;
        if (state === 'speaking') return 0.55;
        if (state === 'processing' || state === 'connecting') return 0.75;
        if (state === 'listening') {
            // dB level is roughly -160 (silent) to -10 (loud). Map [-60, -10] → [0, 1].
            const normalized = Math.max(0, Math.min(1, (level + 60) / 50));
            return 0.15 + normalized * 0.7;
        }
        return 0.05;
    }, [state, level, muted]);

    const connecting = state === 'connecting';

    return (
        <View style={[styles.container, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 }]}>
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
                    accessibilityLabel="Interrupt Solon"
                    accessibilityHint="Stops Solon talking so you can speak"
                >
                    <ParticleOrb
                        color={stateInfo.color}
                        energy={orbEnergy}
                        spinDuration={state === 'processing' || state === 'connecting' ? 4000 : state === 'speaking' ? 8000 : 14000}
                    />
                </Pressable>
                {(state === 'processing' || state === 'connecting') && (
                    <View style={styles.processingOverlay} pointerEvents="none">
                        <ActivityIndicator color={stateInfo.color} size="large" />
                    </View>
                )}
            </View>

            <View style={styles.stateBlock}>
                <Text style={[styles.stateLabel, { color: stateInfo.color }]}>{stateInfo.label}</Text>
                <Text style={styles.stateSubtitle}>{stateInfo.subtitle}</Text>
            </View>

            {lastTurn && !connecting && (
                <View style={styles.transcriptCard}>
                    <Text style={styles.transcriptCaption}>YOU SAID</Text>
                    <Text style={styles.transcriptIn} numberOfLines={2}>
                        {lastTurn.transcript_in || '…'}
                    </Text>
                    <Text style={[styles.transcriptCaption, { marginTop: 10 }]}>SOLON SAID</Text>
                    <Text style={styles.transcriptOut} numberOfLines={4}>
                        {lastTurn.transcript_out || '…'}
                    </Text>
                    <Text style={styles.transcriptMeta}>
                        {turnCount === 1 ? '1 turn' : `${turnCount} turns`}
                    </Text>
                </View>
            )}

            <View style={{ flex: 1 }} />

            {/* Listening level + dB readout — helps spot a dead mic */}
            {state === 'listening' && !muted && (
                <Text style={styles.levelText}>
                    {level <= -150 ? 'no audio' : `${level.toFixed(0)} dB`}
                </Text>
            )}

            <View style={styles.controlsRow}>
                <View style={styles.controlSlot}>
                    <Pressable
                        onPress={handleToggleMute}
                        disabled={connecting}
                        style={[styles.smallButton, muted && styles.smallButtonActive, connecting && styles.smallButtonDisabled]}
                        accessibilityRole="button"
                        accessibilityLabel={muted ? 'Unmute mic' : 'Mute mic'}
                    >
                        {muted
                            ? <MicOff size={22} color="#fff" />
                            : <Mic size={22} color="#fff" />}
                    </Pressable>
                    <Text style={styles.controlLabel}>{muted ? 'Unmute' : 'Mute'}</Text>
                </View>

                <View style={styles.controlSlot}>
                    <Pressable
                        onPress={handleEndCall}
                        style={styles.endCallButton}
                        accessibilityRole="button"
                        accessibilityLabel="End call"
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
                        accessibilityLabel="Send now"
                    >
                        <Send size={20} color="#fff" />
                    </Pressable>
                    <Text style={styles.controlLabel}>Send</Text>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#070A12', alignItems: 'center', paddingHorizontal: 24 },
    header: { alignItems: 'center', marginBottom: 32 },
    headerEyebrow: { color: '#6B7280', fontSize: 11, letterSpacing: 2, fontWeight: '700' },
    headerTitle: { color: '#F9FAFB', fontSize: 32, fontWeight: '800', marginTop: 4 },
    orbWrapper: { alignItems: 'center', justifyContent: 'center', height: 240, width: 240 },
    orbPressable: { alignItems: 'center', justifyContent: 'center', height: 240, width: 240 },
    processingOverlay: {
        position: 'absolute',
        alignItems: 'center',
        justifyContent: 'center',
    },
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
    transcriptIn: { color: '#D1D5DB', fontSize: 14, marginTop: 4, fontStyle: 'italic' },
    transcriptOut: { color: '#F9FAFB', fontSize: 14, marginTop: 4 },
    transcriptMeta: { color: '#6B7280', fontSize: 11, marginTop: 10, textAlign: 'right' },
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
        paddingHorizontal: 16,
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
    smallButtonSend: { backgroundColor: '#065F46', borderColor: '#10B981' },
    smallButtonDisabled: { opacity: 0.35 },
    controlLabel: { color: '#9CA3AF', fontSize: 11, marginTop: 8, fontWeight: '600' },
    levelText: { color: '#6B7280', fontSize: 11, marginBottom: 10, fontFamily: 'Inter_600SemiBold' },
});
