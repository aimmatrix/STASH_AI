// app/money-personality.tsx — full "Money Personality" profile (Phase 1)
//
// The deep view behind the dashboard card. Shows the learned archetype, a warm
// summary, savings posture + income stability, the situations that trip up the
// budget, and the per-category spending baselines with their trend. Pro-gated.

import { Stack, useRouter } from 'expo-router';
import { ArrowLeft, Minus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { ProGate } from '../components/ProGate';
import { useProStatus } from '../context/ProStatusContext';
import {
    archetypeMeta,
    fetchFinancialPersonality,
    fetchPersonalityDrift,
    getPersonalitySummaryAI,
    refreshFinancialPersonality,
    type DriftEvent,
    type FinancialPersonality,
    type SpendingBaseline,
} from '../lib/financialPersonality';
import { useAuth } from '../context/AuthContext';
import { getLoggingStreak } from '../lib/loggingStreak';
import { fetchReviewQueueTransactions } from '../lib/reviewQueue';
import { deriveReinforcements, REINFORCEMENT_EXPLAINERS } from '../lib/operantConditioning';
import { Analytics } from '../lib/analytics';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#111111',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
    amber: '#F59E0B',
};

const DISCIPLINE_LABEL: Record<string, string> = {
    strong: 'Strong',
    building: 'Building',
    at_risk: 'At risk',
    unknown: 'Unknown',
};
const VOLATILITY_LABEL: Record<string, string> = {
    steady: 'Steady',
    variable: 'Variable',
    irregular: 'Irregular',
    unknown: 'Unknown',
};

function money(cs: string, n: number): string {
    return `${cs}${Math.round(n).toLocaleString('en-US')}`;
}

function TrendIcon({ trend }: { trend: SpendingBaseline['trend'] }) {
    if (trend === 'up') return <TrendingUp size={15} color={COLORS.rose} />;
    if (trend === 'down') return <TrendingDown size={15} color={COLORS.emerald} />;
    return <Minus size={15} color={COLORS.textMuted} />;
}

export default function MoneyPersonalityScreen() {
    const router = useRouter();
    const { viewerIsPro } = useProStatus();
    const { user } = useAuth();

    const [personality, setPersonality] = useState<FinancialPersonality | null>(null);
    const [baselines, setBaselines] = useState<SpendingBaseline[]>([]);
    const [aiSummary, setAiSummary] = useState<string | null>(null);
    const [drift, setDrift] = useState<DriftEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    // Live behavioural signals for the "How Stash keeps you on track" section.
    const [streakDays, setStreakDays] = useState(0);
    const [reviewCount, setReviewCount] = useState(0);
    const mounted = useRef(true);
    const viewedTracked = useRef(false);

    const load = useCallback(async (recompute: boolean) => {
        if (recompute) setRefreshing(true);
        else setLoading(true);
        try {
            const bundle = recompute ? await refreshFinancialPersonality() : await fetchFinancialPersonality();
            let p = bundle?.personality ?? null;
            let bl = bundle?.baselines ?? [];
            // First-ever open: entitled but nothing computed yet → compute now.
            if (!recompute && bundle != null && p == null) {
                const fresh = await refreshFinancialPersonality();
                p = fresh?.personality ?? null;
                bl = fresh?.baselines ?? [];
            }
            if (!mounted.current) return;
            setPersonality(p);
            setBaselines(bl);
            fetchPersonalityDrift().then((d) => {
                if (mounted.current && d) setDrift(d);
            });
            if (p && p.archetype !== 'getting_started') {
                getPersonalitySummaryAI(p).then((s) => {
                    if (mounted.current && s) setAiSummary(s);
                });
            }
        } finally {
            if (mounted.current) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, []);

    useEffect(() => {
        mounted.current = true;
        if (viewerIsPro) void load(false);
        else setLoading(false);
        return () => {
            mounted.current = false;
        };
    }, [viewerIsPro, load]);

    useEffect(() => {
        if (!viewerIsPro || viewedTracked.current) return;
        viewedTracked.current = true;
        Analytics.moneyPersonalityViewed();
    }, [viewerIsPro]);

    // Pull the two cheap live signals that personalise the reinforcement section:
    // the current logging streak (positive) and the review-queue size (negative).
    useEffect(() => {
        if (!viewerIsPro || !user) return;
        let alive = true;
        void getLoggingStreak(user.id).then((n) => { if (alive) setStreakDays(n); }).catch(() => {});
        void fetchReviewQueueTransactions(user.id)
            .then(({ data }) => { if (alive) setReviewCount(data?.length ?? 0); })
            .catch(() => {});
        return () => { alive = false; };
    }, [viewerIsPro, user]);

    const Header = (
        <View style={styles.header}>
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" style={styles.headerSide}>
                <ArrowLeft size={24} color={COLORS.text} />
            </Pressable>
            <Text style={styles.headerTitle}>Money Profile</Text>
            {viewerIsPro ? (
                <Pressable
                    onPress={() => void load(true)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Recompute my money personality"
                    style={styles.headerSide}
                >
                    <RefreshCw size={18} color={COLORS.textMuted} />
                </Pressable>
            ) : (
                <View style={styles.headerSide} />
            )}
        </View>
    );

    if (!viewerIsPro) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                {Header}
                <ProGate featureKey="moneyPersonality" />
            </SafeAreaView>
        );
    }

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                {Header}
                <View style={styles.fullBleed}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                    <Text style={styles.loadingText}>Reading how you spend…</Text>
                </View>
            </SafeAreaView>
        );
    }

    const meta = archetypeMeta(personality?.archetype);
    const isLearning = !personality || personality.archetype === 'getting_started';
    const cs = personality?.currency_symbol ?? '$';
    const summary = aiSummary ?? personality?.summary ?? meta.tagline;
    const triggers = personality?.overspend_triggers ?? [];

    // Operant-conditioning levers, personalised with the user's real signals:
    // streak (positive), review queue (negative), #1 budget-tripper (punishment).
    const reinforcements = deriveReinforcements({
        loggingStreakDays: streakDays,
        reviewQueueCount: reviewCount,
        topOverspendTrigger: triggers[0]?.label ?? null,
        formatMoney: (n: number) => money(cs, n),
    });

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            {Header}
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollInner}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={COLORS.emerald} />
                }
            >
                {/* Hero */}
                <View style={styles.heroCard}>
                    <View style={[styles.heroEmoji, { backgroundColor: `${meta.color}26` }]}>
                        <Text style={styles.heroEmojiText}>{meta.emoji}</Text>
                    </View>
                    <Text style={styles.heroEyebrow}>Your money profile</Text>
                    <Text style={[styles.heroTitle, { color: meta.color }]}>{meta.label}</Text>
                    <Text style={styles.heroSummary}>{summary}</Text>
                </View>

                {drift.length > 0 && (
                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>What&apos;s changed this month</Text>
                        {drift.map((d) => (
                            <View key={d.id} style={styles.driftRow}>
                                {d.direction === 'up' ? (
                                    <TrendingUp size={16} color={d.severity === 'high' ? COLORS.rose : COLORS.amber} />
                                ) : (
                                    <TrendingDown size={16} color={COLORS.emerald} />
                                )}
                                <Text style={styles.driftMsg}>
                                    {d.message ?? `Your ${d.category} is ${d.direction === 'up' ? 'above' : 'below'} your usual this month.`}
                                </Text>
                            </View>
                        ))}
                    </View>
                )}

                {isLearning ? (
                    <View style={styles.card}>
                        <Text style={styles.learnTitle}>Still getting to know you</Text>
                        <Text style={styles.learnBody}>
                            Keep logging your spending and I&apos;ll sharpen this — your archetype, what trips up your
                            budget, and where you can win. Come back in a week or two.
                        </Text>
                    </View>
                ) : (
                    <>
                        {/* Posture stats */}
                        <View style={styles.statGrid}>
                            <View style={styles.statCell}>
                                <Text style={styles.statCellLabel}>Savings discipline</Text>
                                <Text style={styles.statCellValue}>
                                    {DISCIPLINE_LABEL[personality!.savings_discipline] ?? 'Unknown'}
                                </Text>
                                <Text style={styles.statCellSub}>
                                    {personality!.savings_discipline === 'unknown'
                                        ? 'Add your income to unlock'
                                        : `${Math.round(Math.max(-1, Math.min(1, personality!.savings_rate)) * 100)}% of income kept`}
                                </Text>
                            </View>
                            <View style={styles.statCell}>
                                <Text style={styles.statCellLabel}>Income</Text>
                                <Text style={styles.statCellValue}>
                                    {VOLATILITY_LABEL[personality!.income_volatility] ?? 'Unknown'}
                                </Text>
                                <Text style={styles.statCellSub}>
                                    {personality!.top_category
                                        ? `Top: ${personality!.top_category}`
                                        : 'Month to month'}
                                </Text>
                            </View>
                        </View>

                        {/* Overspend triggers */}
                        {triggers.length > 0 && (
                            <View style={styles.card}>
                                <Text style={styles.sectionTitle}>What trips up your budget</Text>
                                {triggers.map((t, i) => (
                                    <View key={`${t.type}-${i}`} style={styles.triggerRow}>
                                        <View style={styles.triggerDot} />
                                        <View style={styles.flex1}>
                                            <Text style={styles.triggerLabel}>{t.label}</Text>
                                            <Text style={styles.triggerDetail}>{t.detail}</Text>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}

                        {/* Baselines */}
                        {baselines.length > 0 && (
                            <View style={styles.card}>
                                <Text style={styles.sectionTitle}>Your usual monthly spend</Text>
                                {baselines.map((b) => (
                                    <View key={b.category} style={styles.baselineRow}>
                                        <Text style={styles.baselineCat} numberOfLines={1}>
                                            {b.category}
                                        </Text>
                                        <View style={styles.baselineRight}>
                                            <Text style={styles.baselineAmt}>{money(cs, b.mean_monthly)}/mo</Text>
                                            <View style={styles.trendWrap}>
                                                <TrendIcon trend={b.trend} />
                                                {b.trend !== 'flat' && (
                                                    <Text
                                                        style={[
                                                            styles.trendPct,
                                                            { color: b.trend === 'up' ? COLORS.rose : COLORS.emerald },
                                                        ]}
                                                    >
                                                        {Math.abs(Math.round(b.trend_pct))}%
                                                    </Text>
                                                )}
                                            </View>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}

                        {/* Transparency */}
                        <Text style={styles.footnote}>
                            Based on {personality!.data_points} transactions
                            {personality!.months_observed > 0
                                ? ` over ${personality!.months_observed} month${personality!.months_observed === 1 ? '' : 's'}`
                                : ''}
                            . Updates automatically as you spend.
                        </Text>
                    </>
                )}

                {/* How Stash keeps you on track — the three behavioural-science levers,
                    each paired with how it's playing out for THIS user right now. */}
                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>How Stash keeps you on track</Text>
                    <Text style={styles.reinforceIntro}>
                        Good money habits cost effort, so your brain resists them. Stash leans on three
                        nudges from behavioural science — here&apos;s each one, and where it&apos;s showing up for you.
                    </Text>
                    {reinforcements.map((r) => {
                        const e = REINFORCEMENT_EXPLAINERS[r.type];
                        return (
                            <View key={r.type} style={styles.reinforceRow}>
                                <View style={[styles.reinforceDot, { backgroundColor: r.accent }]} />
                                <View style={styles.flex1}>
                                    <Text style={[styles.reinforceLabel, { color: r.accent }]}>{r.label}</Text>
                                    <Text style={styles.reinforcePrinciple}>{e.principle}</Text>
                                    <View style={[styles.reinforceExample, { borderLeftColor: r.accent }]}>
                                        <Text
                                            style={[
                                                styles.reinforceTag,
                                                r.active ? styles.reinforceTagLive : styles.reinforceTagExample,
                                            ]}
                                        >
                                            {r.active ? 'YOU, NOW' : 'EXAMPLE'}
                                        </Text>
                                        <Text style={styles.reinforceExampleText}>{r.headline}</Text>
                                    </View>
                                </View>
                            </View>
                        );
                    })}
                </View>

                <View style={{ height: 28 }} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    headerSide: { width: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { flex: 1, color: COLORS.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
    fullBleed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
    loadingText: { color: COLORS.textMuted, fontSize: 14 },
    scroll: { flex: 1 },
    scrollInner: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
    flex1: { flex: 1 },
    heroCard: {
        backgroundColor: COLORS.surface,
        borderRadius: 20,
        padding: 22,
        marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
        alignItems: 'center',
    },
    heroEmoji: {
        width: 64,
        height: 64,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    heroEmojiText: { fontSize: 32 },
    heroEyebrow: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    heroTitle: { fontSize: 26, fontWeight: '800', marginTop: 4, marginBottom: 12, textAlign: 'center' },
    heroSummary: { color: COLORS.text, fontSize: 15, lineHeight: 22, textAlign: 'center' },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    learnTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginBottom: 8 },
    learnBody: { color: COLORS.textMuted, fontSize: 14, lineHeight: 21 },
    statGrid: { flexDirection: 'row', gap: 12, marginBottom: 12 },
    statCell: {
        flex: 1,
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    statCellLabel: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    statCellValue: { color: COLORS.text, fontSize: 20, fontWeight: '800', marginTop: 6 },
    statCellSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 4 },
    sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginBottom: 12 },
    reinforceIntro: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19, marginBottom: 12, marginTop: -4 },
    reinforceRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, alignItems: 'flex-start' },
    reinforceDot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
    reinforceLabel: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
    reinforcePrinciple: { color: COLORS.text, fontSize: 14, lineHeight: 20, marginTop: 3 },
    reinforceExample: {
        marginTop: 8,
        paddingLeft: 10,
        borderLeftWidth: 2,
        gap: 3,
    },
    reinforceTag: {
        alignSelf: 'flex-start',
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 5,
        overflow: 'hidden',
    },
    reinforceTagLive: { color: COLORS.emerald, backgroundColor: 'rgba(16,185,129,0.15)' },
    reinforceTagExample: { color: COLORS.textMuted, backgroundColor: 'rgba(156,163,175,0.12)' },
    reinforceExampleText: { color: COLORS.text, fontSize: 13, lineHeight: 19, fontWeight: '600' },
    triggerRow: { flexDirection: 'row', gap: 12, paddingVertical: 8, alignItems: 'flex-start' },
    triggerDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.amber,
        marginTop: 5,
    },
    triggerLabel: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
    triggerDetail: { color: COLORS.textMuted, fontSize: 13, lineHeight: 19, marginTop: 2 },
    driftRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 },
    driftMsg: { flex: 1, color: COLORS.text, fontSize: 14, lineHeight: 20 },
    baselineRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
        gap: 12,
    },
    baselineCat: { color: COLORS.text, fontSize: 14, flex: 1 },
    baselineRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    baselineAmt: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    trendWrap: { flexDirection: 'row', alignItems: 'center', gap: 3, minWidth: 48, justifyContent: 'flex-end' },
    trendPct: { fontSize: 12, fontWeight: '700' },
    footnote: { color: COLORS.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 4 },
});
