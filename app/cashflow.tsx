// app/cashflow.tsx — Pay-cycle cashflow hub (cashflow-summary edge function)

import { Stack, useRouter } from 'expo-router';
import { ArrowLeft, ArrowRight } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dimensions, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { PieChart } from 'react-native-chart-kit';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProPaywallModal } from '../components/ProPaywallModal';
import CashflowSkeleton from '../components/skeletons/CashflowSkeleton';
import { CATEGORY_COLORS, CATEGORY_EMOJIS } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useEdgeFunctionError } from '../hooks/useEdgeFunctionError';
import { formatBalance } from '../lib/banking/trueLayer';
import { invokeEdgeFunction } from '../lib/edgeFunctions';
import { ensureStashProSync, getSubscriptionStatus } from '../lib/subscription';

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

/** Response shape from the `cashflow-summary` edge function. */
interface CashflowSummary {
    cycle: 'current' | 'previous';
    currency?: string;
    cycleStart: string;
    cycleEnd: string;
    daysElapsed: number;
    daysRemaining: number;
    income: {
        expectedMinor: number;
        actualMinor: number;
        deltaMinor: number;
    };
    expenses: {
        totalMinor: number;
        byCategory: { category: string; spendMinor: number; pct: number }[];
        dailyAvgMinor: number;
        largestMerchants: { name: string; spendMinor: number; count: number }[];
    };
    subscriptions: {
        monthlyEstMinor: number;
        dueThisCycle: {
            id: string;
            name: string;
            amountMinor: number;
            nextBillingDate: string;
            billingDay: number | null;
        }[];
    };
    comparison: {
        previousIncomeMinor: number;
        previousExpensesMinor: number;
        expensesDeltaPct: number | null;
        topGrowingCategory: { category: string; deltaPct: number } | null;
    } | null;
    safeToSpendPerDayMinor: number | null;
}

type CashflowCycle = 'current' | 'previous';

const CASHFLOW_PRO_CTA =
    'Cashflow Prediction is a Pro feature — see exactly how your pay cycle will land before it happens. Upgrade to Pro.';

function formatBannerDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
}

function formatBillingDate(iso: string): string {
    return formatBannerDate(iso);
}

function categoryPieColor(category: string): string {
    if (category === 'Other') return '#6B7280';
    return CATEGORY_COLORS[category] ?? '#6B7280';
}

async function resolveProStatus(): Promise<boolean> {
    const first = await getSubscriptionStatus().catch(() => ({ isPro: false }));
    if (first.isPro) return true;

    await ensureStashProSync().catch(() => null);

    const second = await getSubscriptionStatus({ forceSync: true }).catch(() => ({ isPro: false }));
    return second.isPro;
}

function isProRequiredError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const maybeErr = err as { code?: unknown; status?: unknown };
    return maybeErr.code === 'pro_required' || maybeErr.status === 402;
}

export default function CashflowScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const currency = currencyCode ?? 'GBP';
    const handleEdgeError = useEdgeFunctionError();

    const [cycle, setCycle] = useState<CashflowCycle>('current');
    const [summary, setSummary] = useState<CashflowSummary | null>(null);
    const [hasProAccess, setHasProAccess] = useState<boolean | null>(null);
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const chartWidth = Dimensions.get('window').width - 64;

    const fetchSummary = useCallback(
        async (isPull: boolean) => {
            if (!user?.id) {
                setSummary(null);
                setHasProAccess(null);
                setLoading(false);
                setRefreshing(false);
                setError(null);
                return;
            }
            if (isPull) setRefreshing(true);
            else setLoading(true);
            setError(null);
            try {
                const isPro = await resolveProStatus();
                setHasProAccess(isPro);
                if (!isPro) {
                    setSummary(null);
                    return;
                }

                const fnData = await invokeEdgeFunction<CashflowSummary>(
                    'cashflow-summary',
                    { cycle },
                );
                setSummary(fnData);
            } catch (e) {
                if (isProRequiredError(e)) {
                    setHasProAccess(false);
                    setSummary(null);
                    setError(null);
                    return;
                }
                setError(e instanceof Error ? e.message : 'Failed to load cashflow summary');
                if (!isPull) setSummary(null);
                handleEdgeError(e, { title: 'Cashflow unavailable' });
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [cycle, user?.id, handleEdgeError],
    );

    const handleSubscribed = useCallback(async () => {
        await ensureStashProSync().catch(() => null);
        setHasProAccess(null);
        await fetchSummary(false);
    }, [fetchSummary]);

    useEffect(() => {
        void fetchSummary(false);
    }, [fetchSummary]);

    const pieSlices = useMemo(() => {
        if (!summary) return [];
        return summary.expenses.byCategory.map(c => ({
            name: c.category,
            value: Math.max(0, c.spendMinor),
            color: categoryPieColor(c.category),
            legendFontColor: COLORS.textMuted,
            legendFontSize: 11,
        }));
    }, [summary]);

    const pieChartConfig = useMemo(
        () => ({
            backgroundGradientFrom: COLORS.surface,
            backgroundGradientTo: COLORS.surface,
            color: (_opacity = 1) => COLORS.emerald,
            labelColor: (_opacity = 1) => COLORS.textMuted,
        }),
        [],
    );

    const incomeDeltaColor = summary ? (summary.income.deltaMinor >= 0 ? COLORS.emerald : COLORS.rose) : COLORS.textMuted;

    const totalCycleDays = summary ? summary.daysElapsed + summary.daysRemaining : 0;
    const summaryCurrency = summary?.currency ?? currency;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />

            <View style={styles.header}>
                <Pressable
                    onPress={() => router.back()}
                    hitSlop={12}
                    accessibilityRole="button"
                    style={styles.headerSide}
                >
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitleCenter}>Cashflow</Text>
                <View style={styles.headerRight}>
                    <Pressable
                        onPress={() => setCycle('current')}
                        style={[styles.cyclePill, cycle === 'current' ? styles.cyclePillActive : styles.cyclePillIdle]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: cycle === 'current' }}
                    >
                        <Text style={[styles.cyclePillText, cycle === 'current' ? styles.cyclePillTextActive : styles.cyclePillTextIdle]}>
                            Current
                        </Text>
                    </Pressable>
                    <Pressable
                        onPress={() => setCycle('previous')}
                        style={[styles.cyclePill, cycle === 'previous' ? styles.cyclePillActive : styles.cyclePillIdle]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: cycle === 'previous' }}
                    >
                        <Text style={[styles.cyclePillText, cycle === 'previous' ? styles.cyclePillTextActive : styles.cyclePillTextIdle]}>
                            Previous
                        </Text>
                    </Pressable>
                </View>
            </View>

            {loading && !summary ? (
                <CashflowSkeleton />
            ) : hasProAccess === false ? (
                <View style={styles.proGate}>
                    <Text style={styles.proGateTitle}>Cashflow Prediction</Text>
                    <Pressable
                        style={styles.proGateCta}
                        onPress={() => setPaywallVisible(true)}
                        accessibilityRole="button"
                    >
                        <Text style={styles.proGateCtaText}>{CASHFLOW_PRO_CTA}</Text>
                    </Pressable>
                </View>
            ) : error && !summary ? (
                <View style={styles.fullBleedCenter}>
                    <Text style={styles.errorText}>{error}</Text>
                    <Pressable style={styles.retryBtn} onPress={() => void fetchSummary(false)}>
                        <Text style={styles.retryBtnText}>Retry</Text>
                    </Pressable>
                </View>
            ) : summary ? (
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => void fetchSummary(true)}
                            tintColor={COLORS.emerald}
                        />
                    }
                >
                    {error ? (
                        <View style={styles.inlineErrorBanner}>
                            <Text style={styles.inlineErrorText}>{error}</Text>
                            <Pressable onPress={() => void fetchSummary(false)} hitSlop={8}>
                                <Text style={styles.inlineRetry}>Retry</Text>
                            </Pressable>
                        </View>
                    ) : null}

                    <View style={styles.cycleBanner}>
                        <Text style={styles.cycleBannerText}>
                            {summary.daysElapsed} of {totalCycleDays} days · {formatBannerDate(summary.cycleStart)} →{' '}
                            {formatBannerDate(summary.cycleEnd)}
                        </Text>
                    </View>

                    {/* Income hero */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.cardEyebrow}>Income</Text>
                        <Text style={styles.incomeHeroAmount}>{formatBalance(summary.income.actualMinor, summaryCurrency)}</Text>
                        <Text style={styles.heroSubtitle}>
                            <Text style={styles.heroSubtitleMuted}>
                                Expected {formatBalance(summary.income.expectedMinor, summaryCurrency)} · Delta{' '}
                            </Text>
                            <Text style={[styles.heroSubtitleDelta, { color: incomeDeltaColor }]}>
                                {summary.income.deltaMinor >= 0 ? '+' : ''}
                                {formatBalance(Math.abs(summary.income.deltaMinor), summaryCurrency)}
                            </Text>
                        </Text>
                    </View>

                    {/* Expenses */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.cardTitle}>Spent this cycle</Text>
                        <Text style={styles.expenseTotal}>{formatBalance(summary.expenses.totalMinor, summaryCurrency)}</Text>

                        {summary.expenses.byCategory.length === 0 ? (
                            <Text style={styles.mutedCaption}>No categorized spending this cycle.</Text>
                        ) : (
                            <>
                                <View style={styles.chartWrap}>
                                    <PieChart
                                        data={pieSlices}
                                        width={chartWidth}
                                        height={200}
                                        chartConfig={pieChartConfig}
                                        accessor="value"
                                        backgroundColor="transparent"
                                        paddingLeft="15"
                                        absolute
                                        hasLegend={false}
                                    />
                                </View>
                                <View style={styles.legend}>
                                    {summary.expenses.byCategory.map((c, idx) => {
                                        const emoji = CATEGORY_EMOJIS[c.category] ?? '📦';
                                        return (
                                            <View key={`${c.category}-${idx}`} style={styles.legendRow}>
                                                <Text style={styles.legendEmoji}>{emoji}</Text>
                                                <Text style={styles.legendName} numberOfLines={1}>
                                                    {c.category}
                                                </Text>
                                                <Text style={styles.legendAmount}>
                                                    {formatBalance(c.spendMinor, summaryCurrency)}{' '}
                                                    <Text style={styles.legendPct}>({c.pct.toFixed(1)}%)</Text>
                                                </Text>
                                            </View>
                                        );
                                    })}
                                </View>
                            </>
                        )}

                        <View style={styles.dailyAvgRow}>
                            <Text style={styles.dailyAvgLabel}>Daily average</Text>
                            <Text style={styles.dailyAvgValue}>
                                {formatBalance(summary.expenses.dailyAvgMinor, summaryCurrency)} / day
                            </Text>
                        </View>
                    </View>

                    {/* Top merchants */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.cardTitle}>Top merchants</Text>
                        {summary.expenses.largestMerchants.slice(0, 3).map((m, idx) => (
                            <View key={`${m.name}-${idx}`} style={styles.merchantRow}>
                                <View style={styles.merchantLeft}>
                                    <Text style={styles.merchantName} numberOfLines={1}>
                                        {m.name.trim() ? m.name : '(Uncategorised)'}
                                    </Text>
                                    <Text style={styles.merchantSub}>
                                        {m.count} tx{m.count === 1 ? '' : 's'}
                                    </Text>
                                </View>
                                <Text style={styles.merchantAmount}>{formatBalance(m.spendMinor, summaryCurrency)}</Text>
                            </View>
                        ))}
                    </View>

                    {/* Subscriptions */}
                    <View style={styles.sectionCard}>
                        <Text style={styles.cardTitle}>Subscriptions</Text>
                        <Text style={styles.subMonthlyEst}>
                            Monthly est. {formatBalance(summary.subscriptions.monthlyEstMinor, summaryCurrency)}
                        </Text>
                        {summary.subscriptions.dueThisCycle.length === 0 ? (
                            <Text style={styles.mutedCaption}>No subs due this cycle</Text>
                        ) : (
                            <View style={styles.subList}>
                                {summary.subscriptions.dueThisCycle.map(sub => (
                                    <View key={sub.id} style={styles.subRow}>
                                        <Text style={styles.subEmoji}>📅</Text>
                                        <View style={styles.subMid}>
                                            <Text style={styles.subName} numberOfLines={1}>
                                                {sub.name}
                                            </Text>
                                            <Text style={styles.subDate}>{formatBillingDate(sub.nextBillingDate)}</Text>
                                        </View>
                                        <Text style={styles.subAmount}>{formatBalance(sub.amountMinor, summaryCurrency)}</Text>
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>

                    {/* Comparison */}
                    {summary.comparison != null ? (
                        <View style={styles.sectionCard}>
                            <Text style={styles.cardTitle}>vs last cycle</Text>

                            <ComparisonSpendRow
                                label="Spending"
                                currentMinor={summary.expenses.totalMinor}
                                previousMinor={summary.comparison.previousExpensesMinor}
                                currency={summaryCurrency}
                                invertTone
                            />
                            <ComparisonSpendRow
                                label="Money in"
                                currentMinor={summary.income.actualMinor}
                                previousMinor={summary.comparison.previousIncomeMinor}
                                currency={summaryCurrency}
                                invertTone={false}
                            />

                            {summary.comparison.topGrowingCategory != null ? (
                                <Text style={styles.growthNote}>
                                    {CATEGORY_EMOJIS[summary.comparison.topGrowingCategory.category] ?? '📦'}{' '}
                                    {summary.comparison.topGrowingCategory.category} grew{' '}
                                    {summary.comparison.topGrowingCategory.deltaPct.toFixed(1)}%
                                </Text>
                            ) : null}
                        </View>
                    ) : null}

                    {/* Remaining expected income per day. Deliberately NOT
                        called "safe to spend": that name belongs to the
                        budget/cash-capped headline (lib/safeToSpend.ts) — this
                        tile is (expected income − cycle expenses) ÷ days left,
                        a different metric (audit F6). */}
                    {summary.safeToSpendPerDayMinor != null ? (
                        <View style={styles.safeTile}>
                            <Text style={styles.safeLabel}>Left of expected income</Text>
                            <Text style={styles.safeValue}>
                                {formatBalance(summary.safeToSpendPerDayMinor, summaryCurrency)} / day · for {summary.daysRemaining}{' '}
                                days
                            </Text>
                        </View>
                    ) : null}

                    <View style={{ height: 32 }} />
                </ScrollView>
            ) : (
                <View style={styles.fullBleedCenter}>
                    <Text style={styles.mutedCaption}>Sign in to view cashflow.</Text>
                </View>
            )}
            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
                onSubscribe={handleSubscribed}
                trigger="cashflow"
            />
        </SafeAreaView>
    );
}

function ComparisonSpendRow(props: {
    label: string;
    currentMinor: number;
    previousMinor: number;
    currency: string;
    /** When true, higher current vs previous is bad (rose). When false, higher is good (emerald). */
    invertTone: boolean;
}) {
    const { label, currentMinor, previousMinor, currency, invertTone } = props;
    const up = currentMinor > previousMinor;
    const down = currentMinor < previousMinor;
    let arrowColor = COLORS.textMuted;
    if (up) arrowColor = invertTone ? COLORS.rose : COLORS.emerald;
    else if (down) arrowColor = invertTone ? COLORS.emerald : COLORS.rose;

    return (
        <View style={styles.compareRow}>
            <Text style={styles.compareLabel}>{label}</Text>
            <View style={styles.compareValues}>
                <Text style={styles.compareAmt}>{formatBalance(currentMinor, currency)}</Text>
                <ArrowRight size={18} color={arrowColor} />
                <Text style={styles.compareAmt}>{formatBalance(previousMinor, currency)}</Text>
            </View>
        </View>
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
    headerRight: {
        minWidth: 130,
        flexDirection: 'row',
        gap: 6,
        alignItems: 'center',
        justifyContent: 'flex-end',
    },
    headerTitleCenter: {
        flex: 1,
        color: COLORS.text,
        fontSize: 17,
        fontWeight: '600',
        textAlign: 'center',
    },
    cyclePill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
    cyclePillActive: { backgroundColor: COLORS.emerald },
    cyclePillIdle: { backgroundColor: COLORS.surfaceAlt },
    cyclePillText: { fontSize: 12, fontWeight: '600' },
    cyclePillTextActive: { color: COLORS.bg },
    cyclePillTextIdle: { color: COLORS.textMuted },
    fullBleedCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    proGate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    proGateTitle: { color: COLORS.text, fontSize: 22, fontWeight: '700', marginBottom: 14, textAlign: 'center' },
    proGateCta: {
        backgroundColor: COLORS.emerald,
        borderRadius: 12,
        paddingHorizontal: 18,
        paddingVertical: 14,
        maxWidth: 360,
    },
    proGateCtaText: { color: COLORS.bg, fontSize: 15, fontWeight: '700', lineHeight: 21, textAlign: 'center' },
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: 16, paddingBottom: 24 },
    errorText: { color: COLORS.rose, fontSize: 15, textAlign: 'center', marginBottom: 16 },
    retryBtn: {
        backgroundColor: COLORS.emerald,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 10,
    },
    retryBtnText: { color: COLORS.bg, fontWeight: '600', fontSize: 15 },
    inlineErrorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: `${COLORS.rose}18`,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: `${COLORS.rose}44`,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 12,
        marginTop: 8,
    },
    inlineErrorText: { color: COLORS.rose, fontSize: 13, flex: 1 },
    inlineRetry: { color: COLORS.emerald, fontWeight: '600', fontSize: 13 },
    cycleBanner: {
        backgroundColor: COLORS.surfaceAlt,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginTop: 8,
        marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    cycleBannerText: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center' },
    sectionCard: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    cardEyebrow: { color: COLORS.textMuted, fontSize: 13, fontWeight: '600', marginBottom: 8 },
    cardTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700', marginBottom: 8 },
    incomeHeroAmount: {
        color: COLORS.text,
        fontSize: 32,
        fontWeight: '700',
        marginBottom: 8,
    },
    heroSubtitle: { fontSize: 14, flexWrap: 'wrap' },
    heroSubtitleMuted: { color: COLORS.textMuted },
    heroSubtitleDelta: { fontWeight: '600' },
    expenseTotal: {
        color: COLORS.text,
        fontSize: 26,
        fontWeight: '700',
        marginBottom: 12,
    },
    mutedCaption: { color: COLORS.textMuted, fontSize: 14, marginBottom: 8 },
    chartWrap: { alignItems: 'center', marginBottom: 8 },
    legend: { marginTop: 4 },
    legendRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 6,
        gap: 8,
    },
    legendEmoji: { fontSize: 16, width: 28 },
    legendName: { flex: 1, color: COLORS.text, fontSize: 14 },
    legendAmount: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    legendPct: { color: COLORS.textMuted, fontWeight: '500', fontSize: 13 },
    dailyAvgRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
    },
    dailyAvgLabel: { color: COLORS.textMuted, fontSize: 14 },
    dailyAvgValue: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    merchantRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    merchantLeft: { flex: 1, marginRight: 12 },
    merchantName: { color: COLORS.text, fontSize: 15, fontWeight: '500' },
    merchantSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
    merchantAmount: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
    subMonthlyEst: { color: COLORS.textMuted, fontSize: 14, marginBottom: 12 },
    subList: { gap: 0 },
    subRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
        gap: 10,
    },
    subEmoji: { fontSize: 18 },
    subMid: { flex: 1 },
    subName: { color: COLORS.text, fontSize: 15, fontWeight: '500' },
    subDate: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
    subAmount: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
    compareRow: {
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    compareLabel: { color: COLORS.textMuted, fontSize: 13, marginBottom: 8 },
    compareValues: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 10 },
    compareAmt: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
    growthNote: {
        color: COLORS.textMuted,
        fontSize: 13,
        marginTop: 12,
        lineHeight: 18,
    },
    safeTile: {
        backgroundColor: COLORS.surfaceAlt,
        borderRadius: 16,
        padding: 16,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    safeLabel: { color: COLORS.emerald, fontSize: 13, fontWeight: '700', marginBottom: 6 },
    safeValue: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
});
