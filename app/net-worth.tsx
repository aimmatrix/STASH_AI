// app/net-worth.tsx — Net worth hub (`net-worth` edge function)

import { Stack, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Dimensions, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { LineChart } from 'react-native-chart-kit';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { ProGate } from '../components/ProGate';
import { formatBalance } from '../lib/banking/trueLayer';
import { translateUiString } from '../lib/i18n/translationStore';
import { supabase } from '../lib/supabase';
import { isProRequiredError } from '../lib/functionsErrorInfo';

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

interface NetWorthChange {
    fromMinor: number;
    toMinor: number;
    deltaMinor: number;
    deltaPct: number | null;
}

interface NetWorthBreakdownLiquid {
    institutionName: string;
    accountName: string;
    balanceMinor: number;
    currency: string;
}

interface NetWorthBreakdownDebt extends NetWorthBreakdownLiquid {
    limitMinor: number | null;
    utilization: number | null;
}

interface NetWorthResponse {
    window: '30d' | '90d' | '365d';
    asOfDate: string;
    netWorthMinor: number;
    liquidMinor: number;
    debtMinor: number;
    currency: string;
    history: { date: string; netWorthMinor: number; liquidMinor: number; debtMinor: number }[];
    change: {
        change7d: NetWorthChange | null;
        change30d: NetWorthChange | null;
        change90d: NetWorthChange | null;
    };
    breakdown: { liquid: NetWorthBreakdownLiquid[]; debt: NetWorthBreakdownDebt[] };
    historyAvailable: boolean;
    /** See hooks/useNetWorth.ts — false means the totals are an unconverted
     *  cross-currency sum. Undefined on the pre-FX deployment. */
    fx_converted?: boolean;
}

type NetWorthWindow = '30d' | '90d' | '365d';

function formatChartAxisDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
}

function buildEvenlySpacedLabels(dates: readonly string[]): string[] {
    const n = dates.length;
    if (n === 0) return [];
    const labels = Array.from({ length: n }, () => '');
    const indices = new Set<number>([0, n - 1]);
    if (n >= 3) {
        indices.add(Math.floor((n - 1) / 3));
        indices.add(Math.floor((2 * (n - 1)) / 3));
    }
    [...indices].sort((a, b) => a - b).forEach(i => {
        labels[i] = formatChartAxisDate(dates[i] ?? '');
    });
    return labels;
}

function utilizationBarColor(util: number | null): string {
    if (util == null || Number.isNaN(util)) return COLORS.textMuted;
    const p = util * 100;
    if (p < 30) return COLORS.emerald;
    if (p < 70) return COLORS.amber;
    if (p < 90) return '#F97316';
    return COLORS.rose;
}

/** Approximate Y position (px from top) for net-worth = 0 inside chart-kit LineChart (~180px). */
function zeroBaselineOverlayTop(values: readonly number[], outerHeight: number): number | null {
    if (!values.some(v => v < 0)) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const padTop = 22;
    const padBot = 38;
    const inner = Math.max(1, outerHeight - padTop - padBot);
    const span = max - min || 1;
    if (max > 0 && min < 0) {
        return padTop + ((max - 0) / span) * inner;
    }
    if (max <= 0) {
        return padTop + 6;
    }
    return null;
}

function ChangeChip(props: {
    label: string;
    entry: NetWorthChange | null;
    currency: string;
}) {
    const { label, entry, currency } = props;
    if (!entry) {
        return (
            <View style={[styles.changeChip, styles.changeChipMuted]}>
                <Text style={styles.changeChipLabel}>{label}</Text>
                <Text style={styles.changeChipDash}>—</Text>
            </View>
        );
    }
    const pos = entry.deltaMinor >= 0;
    const tint = pos ? `${COLORS.emerald}22` : `${COLORS.rose}22`;
    const border = pos ? `${COLORS.emerald}44` : `${COLORS.rose}44`;
    const amtColor = pos ? COLORS.emerald : COLORS.rose;
    const sign = entry.deltaMinor >= 0 ? '+' : '';
    const pct =
        entry.deltaPct != null ? ` (${entry.deltaPct >= 0 ? '+' : ''}${entry.deltaPct.toFixed(1)}%)` : '';

    return (
        <View style={[styles.changeChip, { backgroundColor: tint, borderColor: border }]}>
            <Text style={styles.changeChipLabel}>{label}</Text>
            <Text style={[styles.changeChipDelta, { color: amtColor }]} numberOfLines={2}>
                {sign}
                {formatBalance(Math.abs(entry.deltaMinor), currency)}
                <Text style={styles.changeChipPct}>{pct}</Text>
            </Text>
        </View>
    );
}

export default function NetWorthScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { viewerIsPro, proStatusLoading } = useProStatus();

    const [windowSel, setWindowSel] = useState<NetWorthWindow>('30d');
    const [data, setData] = useState<NetWorthResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [proRequired, setProRequired] = useState(false);

    const chartWidth = Dimensions.get('window').width - 32;
    const CHART_H = 180;

    const fetchNetWorth = useCallback(
        async (isPull: boolean) => {
            if (!user?.id) {
                setData(null);
                setLoading(false);
                setRefreshing(false);
                setError(null);
                setProRequired(false);
                return;
            }
            if (isPull) setRefreshing(true);
            else setLoading(true);
            setError(null);
            setProRequired(false);
            try {
                const { data: fnData, error: fnError } = await supabase.functions.invoke<NetWorthResponse>(
                    'net-worth',
                    { body: { window: windowSel } },
                );
                if (fnError) {
                    if (await isProRequiredError(fnError)) {
                        setProRequired(true);
                        if (!isPull) setData(null);
                        return;
                    }
                    throw new Error(fnError.message || 'Failed to load net worth');
                }
                if (!fnData) throw new Error('Failed to load net worth');
                setData(fnData);
                setProRequired(false);
            } catch (e) {
                if (await isProRequiredError(e)) {
                    setProRequired(true);
                    if (!isPull) setData(null);
                    return;
                }
                setError(e instanceof Error ? e.message : 'Failed to load net worth');
                if (!isPull) setData(null);
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        },
        [windowSel, user?.id],
    );

    useEffect(() => {
        if (!viewerIsPro) return;
        void fetchNetWorth(false);
    }, [fetchNetWorth, viewerIsPro]);

    const currency = data?.currency ?? 'GBP';
    // Explicit `false` only: `undefined` means the deployed function predates
    // the FX build and carries no such claim, so we must not cry wolf.
    const fxUnconverted = data?.fx_converted === false;

    const historyPoints = useMemo(() => data?.history ?? [], [data?.history]);
    const netSeries = useMemo(() => historyPoints.map(h => h.netWorthMinor), [historyPoints]);
    const chartLabels = useMemo(() => buildEvenlySpacedLabels(historyPoints.map(h => h.date)), [historyPoints]);

    const baselineTop = useMemo(() => {
        if (!data?.historyAvailable || netSeries.length === 0) return null;
        return zeroBaselineOverlayTop(netSeries, CHART_H);
    }, [data?.historyAvailable, netSeries]);

    const lineChartConfig = useMemo(
        () => ({
            backgroundGradientFrom: COLORS.surface,
            backgroundGradientTo: COLORS.surface,
            decimalPlaces: 0,
            color: (_opacity = 1) => COLORS.emerald,
            labelColor: (_opacity = 1) => COLORS.textMuted,
            fillShadowGradientFrom: COLORS.emerald,
            fillShadowGradientFromOpacity: 0.35,
            fillShadowGradientTo: COLORS.emerald,
            fillShadowGradientToOpacity: 0.06,
        }),
        [],
    );

    const heroTone = COLORS.text;

    // Entitlement not read yet (and no server verdict either): viewerIsPro is
    // `false` here as an initial value, not a verdict — hold a neutral spinner
    // instead of flashing the lock card at a real Pro member.
    if (proStatusLoading && !viewerIsPro && !proRequired) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />

                <View style={styles.header}>
                    <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" style={styles.headerSide}>
                        <ArrowLeft size={24} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitleCenter}>{translateUiString('What you have')}</Text>
                    <View style={styles.headerSide} />
                </View>

                <View style={styles.fullBleed}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            </SafeAreaView>
        );
    }

    if (!viewerIsPro || proRequired) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />

                <View style={styles.header}>
                    <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" style={styles.headerSide}>
                        <ArrowLeft size={24} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitleCenter}>{translateUiString('What you have')}</Text>
                    <View style={styles.headerSide} />
                </View>

                <ProGate featureKey="netWorth" isPro={false} />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />

            <View style={styles.header}>
                <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" style={styles.headerSide}>
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitleCenter}>{translateUiString('What you have')}</Text>
                <View style={styles.headerRight}>
                    <Pressable
                        onPress={() => setWindowSel('30d')}
                        style={[styles.winPill, windowSel === '30d' ? styles.winPillOn : styles.winPillOff]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: windowSel === '30d' }}
                    >
                        <Text style={[styles.winPillTxt, windowSel === '30d' ? styles.winPillTxtOn : styles.winPillTxtOff]}>
                            30d
                        </Text>
                    </Pressable>
                    <Pressable
                        onPress={() => setWindowSel('90d')}
                        style={[styles.winPill, windowSel === '90d' ? styles.winPillOn : styles.winPillOff]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: windowSel === '90d' }}
                    >
                        <Text style={[styles.winPillTxt, windowSel === '90d' ? styles.winPillTxtOn : styles.winPillTxtOff]}>
                            90d
                        </Text>
                    </Pressable>
                    <Pressable
                        onPress={() => setWindowSel('365d')}
                        style={[styles.winPill, windowSel === '365d' ? styles.winPillOn : styles.winPillOff]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: windowSel === '365d' }}
                    >
                        <Text style={[styles.winPillTxt, windowSel === '365d' ? styles.winPillTxtOn : styles.winPillTxtOff]}>
                            1y
                        </Text>
                    </Pressable>
                </View>
            </View>

            {loading && !data ? (
                <View style={styles.fullBleed}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            ) : error && !data ? (
                <View style={styles.fullBleed}>
                    <Text style={styles.errFull}>{error}</Text>
                    <Pressable style={styles.retryBtn} onPress={() => void fetchNetWorth(false)}>
                        <Text style={styles.retryTxt}>Retry</Text>
                    </Pressable>
                </View>
            ) : data ? (
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollInner}
                    keyboardShouldPersistTaps="handled"
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => void fetchNetWorth(true)}
                            tintColor={COLORS.emerald}
                        />
                    }
                >
                    {error ? (
                        <View style={styles.inlineErr}>
                            <Text style={styles.inlineErrTxt}>{error}</Text>
                            <Pressable onPress={() => void fetchNetWorth(false)} hitSlop={8}>
                                <Text style={styles.inlineRetry}>Retry</Text>
                            </Pressable>
                        </View>
                    ) : null}

                    {/* Hero */}
                    <View style={styles.card}>
                        <Text style={[styles.heroBig, { color: heroTone }]}>
                            {fxUnconverted ? '≈ ' : ''}
                            {formatBalance(data.netWorthMinor, currency)}
                        </Text>
                        <Text style={styles.heroSub}>
                            {formatBalance(data.liquidMinor, currency)}
                            <Text style={styles.heroSubMuted}> {translateUiString('in accounts')}  ·  </Text>
                            <Text style={styles.heroSubDebt}>{formatBalance(data.debtMinor, currency)}</Text>
                            <Text style={styles.heroSubMuted}> {translateUiString('on cards')}</Text>
                        </Text>
                        {/* Only an explicit `false` is a warning — the pre-FX
                            deployment omits the field entirely and its totals
                            are fine for the single-currency majority. */}
                        {fxUnconverted ? (
                            <Text style={styles.fxWarn}>
                                Exchange rates are unavailable right now, so accounts held in
                                different currencies have been added together without converting.
                                Treat this total as approximate — the per-account amounts below
                                are exact.
                            </Text>
                        ) : null}
                    </View>

                    {/* Change chips */}
                    <ScrollView
                        horizontal
                        directionalLockEnabled
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.chipScroll}
                    >
                        <ChangeChip label="7d" entry={data.change.change7d} currency={currency} />
                        <ChangeChip label="30d" entry={data.change.change30d} currency={currency} />
                        <ChangeChip label="90d" entry={data.change.change90d} currency={currency} />
                    </ScrollView>

                    {/* Chart */}
                    <View style={styles.card}>
                        {!data.historyAvailable ? (
                            <Text style={styles.chartEmpty}>
                                {translateUiString('History starts today. Check back tomorrow to see the line move.')}
                            </Text>
                        ) : historyPoints.length === 0 ? (
                            <Text style={styles.chartEmpty}>No history points in this window yet.</Text>
                        ) : (
                            <View style={styles.chartWrap}>
                                <LineChart
                                    data={{
                                        labels: chartLabels,
                                        datasets: [
                                            {
                                                data: netSeries,
                                                color: (opacity = 1) => `rgba(16, 185, 129, ${opacity})`,
                                                strokeWidth: 2,
                                            },
                                        ],
                                    }}
                                    width={chartWidth}
                                    height={CHART_H}
                                    chartConfig={lineChartConfig}
                                    bezier
                                    style={styles.lineChart}
                                    withDots={false}
                                    withInnerLines={false}
                                    withOuterLines={false}
                                    withVerticalLines={false}
                                    withHorizontalLines={false}
                                    withVerticalLabels={false}
                                    fromZero={false}
                                />
                                {baselineTop != null ? (
                                    <Text
                                        pointerEvents="none"
                                        style={[styles.zeroGuideText, { top: baselineTop }]}
                                        numberOfLines={1}
                                    >
                                        ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─
                                    </Text>
                                ) : null}
                            </View>
                        )}
                    </View>

                    {/* Liquid */}
                    <View style={styles.card}>
                        <View style={styles.sectionHead}>
                            <Text style={styles.sectionTitle}>{translateUiString('Accounts')}</Text>
                            <Text style={styles.sectionSum}>{formatBalance(data.liquidMinor, currency)}</Text>
                        </View>
                        {data.breakdown.liquid.length === 0 ? (
                            <Text style={styles.emptyRow}>{translateUiString('No accounts linked yet')}</Text>
                        ) : (
                            data.breakdown.liquid.map((row, idx) => (
                                <View
                                    key={`${row.institutionName}-${row.accountName}-${idx}`}
                                    style={styles.breakRow}
                                >
                                    <Text style={styles.breakLeft} numberOfLines={2}>
                                        {row.institutionName} · {row.accountName}
                                    </Text>
                                    <Text style={styles.breakAmt}>{formatBalance(row.balanceMinor, row.currency)}</Text>
                                </View>
                            ))
                        )}
                    </View>

                    {/* Debt */}
                    <View style={styles.card}>
                        <View style={styles.sectionHead}>
                            <Text style={styles.sectionTitle}>{translateUiString('On cards')}</Text>
                            <Text style={[styles.sectionSum, styles.debtSum]}>{formatBalance(data.debtMinor, currency)}</Text>
                        </View>
                        {data.breakdown.debt.length === 0 ? (
                            <Text style={styles.emptyRow}>{translateUiString('Nothing on cards')}</Text>
                        ) : (
                            data.breakdown.debt.map((row, idx) => {
                                const fill = utilizationBarColor(row.utilization);
                                const u = row.utilization != null ? Math.min(1, Math.max(0, row.utilization)) : 0;
                                return (
                                    <View key={`${row.institutionName}-${row.accountName}-${idx}`} style={styles.debtRow}>
                                        <View style={styles.debtLeft}>
                                            <Text style={styles.debtName} numberOfLines={2}>
                                                {row.institutionName} · {row.accountName}
                                            </Text>
                                        </View>
                                        <View style={styles.debtRight}>
                                            <Text style={[styles.breakAmt, styles.debtAmt]}>
                                                {formatBalance(row.balanceMinor, row.currency)}
                                            </Text>
                                            <View style={styles.utilTrack}>
                                                <View style={[styles.utilFill, { width: `${Math.round(u * 100)}%`, backgroundColor: fill }]} />
                                            </View>
                                        </View>
                                    </View>
                                );
                            })
                        )}
                    </View>

                    <View style={{ height: 28 }} />
                </ScrollView>
            ) : (
                <View style={styles.fullBleed}>
                    <Text style={styles.muted}>Sign in to view net worth.</Text>
                </View>
            )}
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
    headerTitleCenter: {
        flex: 1,
        color: COLORS.text,
        fontSize: 17,
        fontWeight: '600',
        textAlign: 'center',
        letterSpacing: -0.2,
    },
    headerRight: {
        flexDirection: 'row',
        gap: 4,
        alignItems: 'center',
        justifyContent: 'flex-end',
        minWidth: 130,
    },
    winPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
    winPillOn: { backgroundColor: COLORS.text },
    winPillOff: { backgroundColor: 'transparent' },
    winPillTxt: { fontSize: 12, fontWeight: '500' },
    winPillTxtOn: { color: COLORS.bg },
    winPillTxtOff: { color: COLORS.textMuted },
    fullBleed: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    errFull: { color: COLORS.rose, fontSize: 15, textAlign: 'center', marginBottom: 16 },
    retryBtn: {
        backgroundColor: COLORS.emerald,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 10,
    },
    retryTxt: { color: COLORS.bg, fontWeight: '600', fontSize: 15 },
    scroll: { flex: 1 },
    scrollInner: { paddingHorizontal: 16, paddingBottom: 24 },
    inlineErr: {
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
    inlineErrTxt: { color: COLORS.rose, fontSize: 13, flex: 1 },
    inlineRetry: { color: COLORS.emerald, fontWeight: '600', fontSize: 13 },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 14,
        padding: 18,
        marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    heroBig: { fontSize: 36, fontWeight: '600', marginBottom: 8, letterSpacing: -0.8 },
    heroSub: { fontSize: 14, fontWeight: '500', color: COLORS.text },
    heroSubMuted: { color: COLORS.textMuted, fontWeight: '400' },
    heroSubDebt: { color: COLORS.textMuted, fontWeight: '500' },
    fxWarn: {
        color: COLORS.amber,
        fontSize: 12,
        lineHeight: 17,
        marginTop: 10,
    },
    chipScroll: { flexDirection: 'row', gap: 10, paddingBottom: 12, paddingHorizontal: 2 },
    changeChip: {
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderWidth: StyleSheet.hairlineWidth,
        minWidth: 108,
        maxWidth: 140,
    },
    changeChipMuted: {
        backgroundColor: COLORS.surfaceAlt,
        borderColor: COLORS.border,
    },
    changeChipLabel: { color: COLORS.textMuted, fontSize: 11, marginBottom: 6, fontWeight: '600' },
    changeChipDash: { color: COLORS.textMuted, fontSize: 14 },
    changeChipDelta: { fontSize: 13, fontWeight: '700' },
    changeChipPct: { color: COLORS.textMuted, fontWeight: '600', fontSize: 12 },
    chartEmpty: { color: COLORS.textMuted, fontSize: 14, lineHeight: 20 },
    chartWrap: {
        height: 180,
        position: 'relative',
        marginHorizontal: -6,
    },
    zeroGuideText: {
        position: 'absolute',
        left: 10,
        right: 10,
        fontSize: 9,
        lineHeight: 10,
        color: `${COLORS.textMuted}88`,
        letterSpacing: 2,
        zIndex: 4,
    },
    lineChart: {
        marginVertical: 0,
        paddingRight: 0,
        borderRadius: 12,
    },
    sectionHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
    sectionSum: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
    debtSum: { color: COLORS.rose },
    breakRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
        gap: 12,
    },
    debtRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
        gap: 12,
    },
    debtLeft: { flex: 1, marginRight: 8 },
    debtRight: { alignItems: 'flex-end', width: 92 },
    breakLeft: { flex: 1, color: COLORS.text, fontSize: 14 },
    debtName: { color: COLORS.text, fontSize: 14 },
    breakAmt: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    debtAmt: { color: COLORS.rose, marginBottom: 6 },
    utilTrack: {
        width: 80,
        height: 6,
        borderRadius: 3,
        backgroundColor: COLORS.surfaceAlt,
        overflow: 'hidden',
    },
    utilFill: { height: '100%', borderRadius: 3 },
    emptyRow: { color: COLORS.textMuted, fontSize: 14, paddingVertical: 8 },
    muted: { color: COLORS.textMuted, fontSize: 14 },
});
