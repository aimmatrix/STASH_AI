// app/solon-bench.tsx
// DEV-ONLY: Solon voice-AI bench. Records a single audio clip and fires it at
// four provider pipelines (OpenAI, Gemini, Groq, ElevenLabs) so we can compare
// latency, cost, and subjective voice quality on real hardware.
//
// Entry route: stashai://solon-bench  (no link anywhere — type it in dev).
// Required server secrets (Supabase Edge Functions settings):
//   - OPENAI_API_KEY
//   - GEMINI_API_KEY        (already set for gemini-proxy)
//   - GROQ_API_KEY
//   - ELEVENLABS_API_KEY
// Optional:
//   - ELEVENLABS_VOICE_ID   (defaults to "Brian" — nPczCjzI2devNBz1zQrb)
//
// Deploy:
//   supabase functions deploy solon-bench-openai solon-bench-gemini \
//     solon-bench-groq solon-bench-elevenlabs

import { Audio } from 'expo-av';
import { Redirect, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, Mic, Play, Square, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
    BENCH_PROVIDERS,
    type BenchProvider,
    type BenchResult,
    cancelBenchRecording,
    readClipAsBase64,
    runBench,
    startBenchRecording,
    stopBenchRecording,
    writeResponseAudio,
} from '../lib/solonBench';

interface ProviderState {
    status: 'idle' | 'running' | 'done' | 'error';
    result: BenchResult | null;
    error: string | null;
    audioPath: string | null;
}

const INITIAL: Record<BenchProvider, ProviderState> = {
    openai:     { status: 'idle', result: null, error: null, audioPath: null },
    gemini:     { status: 'idle', result: null, error: null, audioPath: null },
    groq:       { status: 'idle', result: null, error: null, audioPath: null },
    elevenlabs: { status: 'idle', result: null, error: null, audioPath: null },
};

// DEV-ONLY bench. Every file under app/ is bundled into the store build and this
// route is reachable via the stashai://solon-bench deep link, where each run fires
// four paid provider pipelines. Hard-gate it out of release builds. The gate is a
// wrapper (not an early return inside SolonBenchImpl) so the impl's hooks stay
// unconditional — __DEV__ is a build-time constant, so the impl is either always
// mounted or never mounted for a given build.
export default function SolonBench() {
    if (!__DEV__) {
        return <Redirect href="/" />;
    }
    return <SolonBenchImpl />;
}

function SolonBenchImpl() {
    const insets = useSafeAreaInsets();
    const [clipBase64, setClipBase64] = useState<string | null>(null);
    const [clipDurationMs, setClipDurationMs] = useState(0);
    const [isRecording, setIsRecording] = useState(false);
    const [recordTickMs, setRecordTickMs] = useState(0);
    const [providerState, setProviderState] = useState<Record<BenchProvider, ProviderState>>(INITIAL);
    const [runningAll, setRunningAll] = useState(false);
    const recordStartedAt = useRef<number | null>(null);
    const recordTickInterval = useRef<ReturnType<typeof setInterval> | null>(null);
    const playingSound = useRef<Audio.Sound | null>(null);

    // Cleanup any playing sound on unmount
    useEffect(() => {
        return () => {
            playingSound.current?.unloadAsync().catch(() => {});
            if (recordTickInterval.current) clearInterval(recordTickInterval.current);
            cancelBenchRecording().catch(() => {});
        };
    }, []);

    // ── Recording controls ───────────────────────────────────────────────────
    const handleStartRecording = useCallback(async () => {
        try {
            await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setProviderState(INITIAL);
            setClipBase64(null);
            setClipDurationMs(0);
            recordStartedAt.current = Date.now();
            setRecordTickMs(0);
            recordTickInterval.current = setInterval(() => {
                if (recordStartedAt.current) setRecordTickMs(Date.now() - recordStartedAt.current);
            }, 100);
            await startBenchRecording();
            setIsRecording(true);
        } catch (e: any) {
            if (recordTickInterval.current) clearInterval(recordTickInterval.current);
            setIsRecording(false);
            Alert.alert('Recording failed', String(e?.message ?? e));
        }
    }, []);

    const handleStopRecording = useCallback(async () => {
        try {
            await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            if (recordTickInterval.current) clearInterval(recordTickInterval.current);
            setIsRecording(false);
            // expo-av on iOS sometimes returns durationMillis: 0 after stopAndUnloadAsync
            // even when the file is fine. Trust the JS-tracked timer instead.
            const jsDurationMs = recordStartedAt.current
                ? Date.now() - recordStartedAt.current
                : 0;
            const { uri, durationMs } = await stopBenchRecording();
            const effectiveDurationMs = Math.max(durationMs, jsDurationMs);
            if (!uri || effectiveDurationMs < 500) {
                Alert.alert('Clip too short', 'Hold and speak for at least half a second.');
                return;
            }
            const b64 = await readClipAsBase64(uri);
            setClipBase64(b64);
            setClipDurationMs(effectiveDurationMs);
        } catch (e: any) {
            Alert.alert('Stop failed', String(e?.message ?? e));
        }
    }, []);

    // ── Run a single provider ────────────────────────────────────────────────
    const runOne = useCallback(async (provider: BenchProvider) => {
        if (!clipBase64) return;
        setProviderState(prev => ({
            ...prev,
            [provider]: { status: 'running', result: null, error: null, audioPath: null },
        }));
        try {
            const result = await runBench(provider, clipBase64);
            const audioPath = await writeResponseAudio(provider, result.audio_base64, result.audio_mime);
            setProviderState(prev => ({
                ...prev,
                [provider]: { status: 'done', result, error: null, audioPath },
            }));
        } catch (e: any) {
            setProviderState(prev => ({
                ...prev,
                [provider]: { status: 'error', result: null, error: e?.message ?? String(e), audioPath: null },
            }));
        }
    }, [clipBase64]);

    // ── Run all four sequentially (parallel would skew on cellular) ──────────
    const runAll = useCallback(async () => {
        if (!clipBase64 || runningAll) return;
        setRunningAll(true);
        for (const p of BENCH_PROVIDERS) {
            await runOne(p.id);
        }
        setRunningAll(false);
    }, [clipBase64, runningAll, runOne]);

    // ── Playback ─────────────────────────────────────────────────────────────
    const playProvider = useCallback(async (provider: BenchProvider) => {
        const state = providerState[provider];
        if (!state.audioPath) return;
        try {
            await playingSound.current?.unloadAsync().catch(() => {});
            await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
            const { sound } = await Audio.Sound.createAsync(
                { uri: state.audioPath },
                { shouldPlay: true },
            );
            playingSound.current = sound;
        } catch (e: any) {
            Alert.alert('Playback failed', String(e?.message ?? e));
        }
    }, [providerState]);

    const cheapestProvider = (() => {
        const ranked = BENCH_PROVIDERS
            .map(p => ({ p, r: providerState[p.id].result }))
            .filter(x => x.r != null)
            .sort((a, b) => (a.r!.cost_usd) - (b.r!.cost_usd));
        return ranked[0]?.p.id ?? null;
    })();

    const fastestProvider = (() => {
        const ranked = BENCH_PROVIDERS
            .map(p => ({ p, r: providerState[p.id].result }))
            .filter(x => x.r != null)
            .sort((a, b) => (a.r!.ms_total) - (b.r!.ms_total));
        return ranked[0]?.p.id ?? null;
    })();

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* ── Header ───────────────────────────────────────────────────── */}
            <View style={styles.header}>
                <Pressable onPress={() => router.back()} hitSlop={12} style={styles.headerBtn}>
                    <ChevronLeft size={22} color="#9CA3AF" />
                </Pressable>
                <View style={{ flex: 1 }}>
                    <Text style={styles.headerTitle}>Solon voice bench</Text>
                    <Text style={styles.headerSubtitle}>Push to talk · same clip · 4 providers</Text>
                </View>
            </View>

            <ScrollView
                contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
                showsVerticalScrollIndicator={false}
            >
                {/* ── Recording card ───────────────────────────────────────── */}
                <View style={styles.recordCard}>
                    <Pressable
                        onPress={isRecording ? handleStopRecording : handleStartRecording}
                        style={[
                            styles.recordButton,
                            isRecording && styles.recordButtonActive,
                        ]}
                    >
                        {isRecording ? <Square size={28} color="#fff" /> : <Mic size={28} color="#fff" />}
                    </Pressable>
                    <Text style={styles.recordLabel}>
                        {isRecording
                            ? `Recording · ${(recordTickMs / 1000).toFixed(1)}s`
                            : clipBase64
                                ? `Clip ready · ${(clipDurationMs / 1000).toFixed(1)}s`
                                : 'Tap to record'}
                    </Text>
                    <Text style={styles.recordHint}>
                        Say something Solon would weigh in on — e.g. &ldquo;Should I drop £200 on a pair of trainers tonight?&rdquo;
                    </Text>
                </View>

                {/* ── Run-all bar ──────────────────────────────────────────── */}
                {clipBase64 && (
                    <View style={styles.runAllRow}>
                        <Pressable
                            onPress={runAll}
                            disabled={runningAll}
                            style={[styles.runAllBtn, runningAll && styles.runAllBtnDisabled]}
                        >
                            {runningAll
                                ? <ActivityIndicator color="#fff" />
                                : <Text style={styles.runAllBtnText}>Run all 4 sequentially</Text>}
                        </Pressable>
                        <Pressable
                            onPress={() => {
                                setClipBase64(null);
                                setProviderState(INITIAL);
                                setClipDurationMs(0);
                            }}
                            style={styles.resetBtn}
                            hitSlop={8}
                        >
                            <X size={18} color="#9CA3AF" />
                        </Pressable>
                    </View>
                )}

                {/* ── Provider cards ───────────────────────────────────────── */}
                {BENCH_PROVIDERS.map((p) => {
                    const state = providerState[p.id];
                    const r = state.result;
                    const isCheapest = cheapestProvider === p.id;
                    const isFastest = fastestProvider === p.id;
                    return (
                        <View key={p.id} style={styles.providerCard}>
                            <View style={styles.providerHeader}>
                                <View style={{ flex: 1 }}>
                                    <View style={styles.providerTitleRow}>
                                        <Text style={styles.providerTitle}>{p.label}</Text>
                                        {isFastest && <View style={[styles.tag, styles.tagFast]}><Text style={styles.tagText}>fastest</Text></View>}
                                        {isCheapest && <View style={[styles.tag, styles.tagCheap]}><Text style={styles.tagText}>cheapest</Text></View>}
                                    </View>
                                    <Text style={styles.providerSubtitle}>{p.subtitle}</Text>
                                </View>
                                <View style={styles.providerActions}>
                                    {state.audioPath && (
                                        <Pressable onPress={() => playProvider(p.id)} style={styles.playBtn}>
                                            <Play size={16} color="#10B981" />
                                        </Pressable>
                                    )}
                                    <Pressable
                                        onPress={() => runOne(p.id)}
                                        disabled={!clipBase64 || state.status === 'running' || runningAll}
                                        style={[
                                            styles.runBtn,
                                            (!clipBase64 || state.status === 'running' || runningAll) && styles.runBtnDisabled,
                                        ]}
                                    >
                                        {state.status === 'running'
                                            ? <ActivityIndicator color="#fff" size="small" />
                                            : <Text style={styles.runBtnText}>{r ? 'Re-run' : 'Run'}</Text>}
                                    </Pressable>
                                </View>
                            </View>

                            {state.error && (
                                <View style={styles.errorBox}>
                                    <Text style={styles.errorText} numberOfLines={4}>{state.error}</Text>
                                </View>
                            )}

                            {r && (
                                <View style={styles.metricsBlock}>
                                    <LatencyBar ms_stt={r.ms_stt} ms_llm={r.ms_llm} ms_tts={r.ms_tts} />
                                    <View style={styles.metricsRow}>
                                        <Metric label="Total" value={`${r.ms_total}ms`} />
                                        <Metric label="Wall" value={`${r.ms_wall_clock ?? 0}ms`} />
                                        <Metric label="Cost" value={formatCost(r.cost_usd)} />
                                    </View>
                                    <View style={styles.metricsRow}>
                                        <MiniMetric label="STT" value={`${r.ms_stt}ms`} />
                                        <MiniMetric label="LLM" value={`${r.ms_llm}ms`} />
                                        <MiniMetric label="TTS" value={`${r.ms_tts}ms`} />
                                    </View>
                                    <View style={styles.transcripts}>
                                        <Text style={styles.transcriptLabel}>You said</Text>
                                        <Text style={styles.transcriptIn} numberOfLines={3}>
                                            {r.transcript_in || '—'}
                                        </Text>
                                        <Text style={styles.transcriptLabel}>{p.label} said</Text>
                                        <Text style={styles.transcriptOut} numberOfLines={6}>
                                            {r.transcript_out || '—'}
                                        </Text>
                                    </View>
                                </View>
                            )}
                        </View>
                    );
                })}

                {/* ── Footer / setup note ──────────────────────────────────── */}
                <View style={styles.footer}>
                    <Text style={styles.footerText}>
                        Cost figures are rough estimates from public price sheets — treat as ballpark.
                        Each &ldquo;Run&rdquo; is one user turn (STT + LLM + TTS). Realtime/streaming
                        latency is not what&rsquo;s being measured here.
                    </Text>
                </View>
            </ScrollView>
        </View>
    );
}

// ── Subcomponents ────────────────────────────────────────────────────────────

function LatencyBar({ ms_stt, ms_llm, ms_tts }: { ms_stt: number; ms_llm: number; ms_tts: number }) {
    const total = Math.max(1, ms_stt + ms_llm + ms_tts);
    return (
        <View style={styles.barRow}>
            <View style={[styles.barSegment, styles.barStt, { flex: ms_stt / total }]} />
            <View style={[styles.barSegment, styles.barLlm, { flex: ms_llm / total }]} />
            <View style={[styles.barSegment, styles.barTts, { flex: ms_tts / total }]} />
        </View>
    );
}

function Metric({ label, value }: { label: string; value: string }) {
    return (
        <View style={styles.metric}>
            <Text style={styles.metricLabel}>{label}</Text>
            <Text style={styles.metricValue}>{value}</Text>
        </View>
    );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
    return (
        <View style={styles.miniMetric}>
            <Text style={styles.miniMetricLabel}>{label}</Text>
            <Text style={styles.miniMetricValue}>{value}</Text>
        </View>
    );
}

function formatCost(usd: number): string {
    if (usd === 0) return '$0';
    if (usd < 0.0001) return '<0.01¢';
    if (usd < 1) return `${(usd * 100).toFixed(2)}¢`;
    return `$${usd.toFixed(2)}`;
}

// ── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0B0F19' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 12,
        gap: 8,
    },
    headerBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#F9FAFB', fontSize: 18, fontWeight: '700' },
    headerSubtitle: { color: '#6B7280', fontSize: 12, marginTop: 2 },
    recordCard: {
        backgroundColor: '#111827',
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        marginTop: 8,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    recordButton: {
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#10B981',
        shadowOpacity: 0.5,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 0 },
    },
    recordButtonActive: { backgroundColor: '#EF4444', shadowColor: '#EF4444' },
    recordLabel: { color: '#F9FAFB', fontSize: 15, marginTop: 14, fontWeight: '600' },
    recordHint: { color: '#6B7280', fontSize: 12, marginTop: 6, textAlign: 'center' },
    runAllRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
    runAllBtn: {
        flex: 1,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    runAllBtnDisabled: { opacity: 0.5 },
    runAllBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
    resetBtn: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
    },
    providerCard: {
        backgroundColor: '#111827',
        borderRadius: 14,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    providerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    providerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    providerTitle: { color: '#F9FAFB', fontSize: 16, fontWeight: '700' },
    providerSubtitle: { color: '#6B7280', fontSize: 11, marginTop: 2 },
    providerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    runBtn: {
        backgroundColor: '#10B981',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        minWidth: 68,
        alignItems: 'center',
    },
    runBtnDisabled: { opacity: 0.4 },
    runBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
    playBtn: {
        backgroundColor: '#064E3B',
        width: 34,
        height: 34,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
    tagFast: { backgroundColor: '#1E3A8A' },
    tagCheap: { backgroundColor: '#065F46' },
    tagText: { color: '#fff', fontSize: 10, fontWeight: '700' },
    errorBox: {
        marginTop: 10,
        backgroundColor: '#7F1D1D',
        borderRadius: 8,
        padding: 10,
    },
    errorText: { color: '#FECACA', fontSize: 12 },
    metricsBlock: { marginTop: 12 },
    barRow: {
        flexDirection: 'row',
        height: 6,
        borderRadius: 3,
        overflow: 'hidden',
        backgroundColor: '#1F2937',
    },
    // F5 — a zero-flex segment (0% share) can otherwise mis-paint / vanish
    // entirely on some renderers; a 1px floor keeps every segment visible.
    barSegment: { height: '100%', minWidth: 1 },
    barStt: { backgroundColor: '#3B82F6' },
    barLlm: { backgroundColor: '#10B981' },
    barTts: { backgroundColor: '#F59E0B' },
    metricsRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
    metric: {
        flex: 1,
        backgroundColor: '#0B0F19',
        borderRadius: 8,
        padding: 8,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    metricLabel: { color: '#6B7280', fontSize: 10, fontWeight: '600' },
    metricValue: { color: '#F9FAFB', fontSize: 15, fontWeight: '700', marginTop: 2 },
    miniMetric: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
    miniMetricLabel: { color: '#6B7280', fontSize: 11 },
    miniMetricValue: { color: '#D1D5DB', fontSize: 11, fontWeight: '600' },
    transcripts: { marginTop: 12, gap: 4 },
    transcriptLabel: { color: '#6B7280', fontSize: 10, fontWeight: '700', textTransform: 'uppercase', marginTop: 6 },
    transcriptIn: { color: '#D1D5DB', fontSize: 13, fontStyle: 'italic' },
    transcriptOut: { color: '#F9FAFB', fontSize: 13 },
    footer: { marginTop: 16, padding: 12 },
    footerText: { color: '#6B7280', fontSize: 11, lineHeight: 16, textAlign: 'center' },
});
