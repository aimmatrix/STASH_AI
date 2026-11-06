// app/runway.tsx — the deep view behind the "Making it last" dashboard widget.
//
// One number (what is left to spend today), one sentence that says whether the
// money lasts, the day-of-total bar, the last 14 days of spending, then rows
// that open the detail: how Money left adds up, Money in, the end date and Past
// runways. "Log a spend" is the one filled button, pinned at the bottom; "Stop
// tracking" is a quiet link under it. Design: the "Runway screen" canvas
// (2026-11-02), held to docs/design/PRINCIPLES.md.
//
// Past runways stay a Pro gate: CREATING runways is free forever — that's the
// acquisition hook — but the history and leak analysis are the Pro upsell.

import DateTimePicker from '@react-native-community/datetimepicker';
import { isWhiteTheme } from '../lib/theme/applyTheme';
import { WHITE_INK, WHITE_ON_FILL } from '../lib/theme/themeColors';
import { Stack, useRouter, useLocalSearchParams, useFocusEffect, type Href } from 'expo-router';
import { ArrowLeft, ChevronRight, Lock, Timer } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, InteractionManager, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import RunwayDetailSheet, { type RunwayDetailMode } from '../components/RunwayDetailSheet';
import RunwayFinaleModal from '../components/RunwayFinaleModal';
import RunwaySetupSheet, { type RunwaySetupResult } from '../components/RunwaySetupSheet';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useTranslation } from '../context/LanguageContext';
import { useProStatus } from '../context/ProStatusContext';
import { useIncomeMode } from '../hooks/useIncomeMode';
import { useRunway } from '../hooks/useRunway';
import { Analytics } from '../lib/analytics';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import {
    addDays,
    dailySpendStrip,
    fillTemplate,
    normalizeTopups,
    parseRunwayDate,
    recentSpendBars,
    runwayTone,
    startOfLocalDay,
    totalRunwayDays,
    type RunwayDayBar,
    type RunwayRecord,
} from '../lib/runway';
// Generic sources already translated app-wide ('{amount} a day', the funding
// gap link) go through translateUiString: one translation per English source.
import { translateUiString } from '../lib/i18n/translationStore';
import { requestQuickExpenseOpen } from '../lib/quickExpenseEvents';
import { fetchRunwayHistory } from '../lib/runwayStore';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    line: '#374151',
    text: '#F9FAFB',
    textSoft: '#D1D5DB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    emeraldText: '#34D399',
    onEmerald: '#052E21',
    amber: '#F59E0B',
    amberText: '#FBBF24',
    danger: '#F87171',
};

const CHART_DAYS = 14;
const CHART_HEIGHT = 104;

export default function RunwayScreen() {
    const { t, language } = useTranslation();
    const formatDay = useCallback((value: string) => formatRunwayDay(value, language), [language]);
    const router = useRouter();
    const params = useLocalSearchParams<{ amount?: string; setup?: string }>();
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    const { incomeMode } = useIncomeMode();
    const runway = useRunway(user?.id ?? null, currencyCode);
    const { state, loading, finale } = runway;

    const [showPicker, setShowPicker] = useState(false);
    const [sheet, setSheet] = useState<RunwayDetailMode | null>(null);
    const wantsSetupOnOpen = params.setup === '1' || !!params.amount;
    const [setupOpen, setSetupOpen] = useState(false);
    // A deep-linked setup opens AFTER the push transition settles. A transparent
    // <Modal> mounted mid-transition is the zombie-window freeze class (see
    // components/ScreenOverlay.tsx); the user-tap path below is unaffected.
    useEffect(() => {
        if (!wantsSetupOnOpen) return;
        const task = InteractionManager.runAfterInteractions(() => setSetupOpen(true));
        return () => task.cancel();
    }, [wantsSetupOnOpen]);
    const refreshRunway = runway.refresh;
    useFocusEffect(useCallback(() => { void refreshRunway(); }, [refreshRunway]));
    const [history, setHistory] = useState<RunwayRecord[]>([]);

    useEffect(() => {
        if (!user?.id) return;
        let cancelled = false;
        fetchRunwayHistory(user.id)
            .then(rows => { if (!cancelled) setHistory(rows); })
            .catch(() => { /* history is a nice-to-have; never block the screen */ });
        return () => { cancelled = true; };
    }, [user?.id]);

    const money = useCallback(
        (n: number) => formatMoneyAnyCurrency(n, state?.currency ?? currencyCode),
        [state, currencyCode],
    );

    // Derived from the SAME rows the headline used (useRunway.transactions), so
    // the chart and the big number can never tell different stories.
    const strip: RunwayDayBar[] = useMemo(
        () => (state ? dailySpendStrip(state.runway, runway.transactions) : []),
        [state, runway.transactions],
    );
    const recent = useMemo(() => recentSpendBars(strip, CHART_DAYS), [strip]);

    const tone = state ? runwayTone(state) : 'good';
    const toneColor = tone === 'danger' ? COLORS.danger : tone === 'warn' ? COLORS.amber : COLORS.emerald;
    const toneText = tone === 'danger' ? COLORS.danger : tone === 'warn' ? COLORS.amberText : COLORS.emeraldText;

    const headline = useMemo(() => {
        if (!state) return null;
        const date = formatDay(state.runway.end_date);
        const gap = money(Math.abs(state.paceDelta));
        let sentence: string;
        let status: string | null;
        if (tone === 'danger') {
            sentence = t('runway_coach_bust_body');
            status = t('runway_bust_title');
        } else if (tone === 'unlogged') {
            sentence = t('runway_pace_unlogged');
            status = null;
        } else if (tone === 'warn') {
            sentence = state.dailyAllowance > 0
                ? fillTemplate(t('runway_hero_behind'), { amount: gap, daily: money(state.dailyAllowance), date })
                : fillTemplate(t('runway_hero_none_left'), { date });
            status = fillTemplate(t('runway_status_behind'), { amount: gap });
        } else {
            sentence = fillTemplate(t('runway_hero_lasts'), { date });
            status = state.pace === 'ahead'
                ? fillTemplate(t('runway_status_ahead'), { amount: gap })
                : t('runway_pace_on_track');
        }
        return { sentence, status };
    }, [state, tone, money, formatDay, t]);

    const chart = useMemo(() => {
        if (recent.length < 2) return null;
        const reference = Math.max(recent[recent.length - 1].linearDaily, 0.01);
        const half = CHART_HEIGHT / 2;
        const bars = recent.map(bar => ({
            bar,
            height: bar.spent <= 0 ? 4 : Math.max(6, Math.round(Math.min(2, bar.spent / reference) * half)),
            label: formatWeekday(bar.date, language),
        }));
        // Leading empty slots keep the bars a steady width in the first two weeks.
        const blanks = Math.max(0, CHART_DAYS - bars.length);
        const overCount = recent.filter(bar => bar.over).length;
        return { reference, bars, blanks, overCount };
    }, [recent, language]);

    const handleAbandon = useCallback(() => {
        Alert.alert(
            t('runway_detail_abandon_confirm_title'),
            t('runway_detail_abandon_confirm_body'),
            [
                { text: t('cancel'), style: 'cancel' },
                {
                    text: t('runway_detail_abandon_confirm_cta'),
                    style: 'destructive',
                    onPress: () => {
                        void runway.abandon().then(ok => { if (ok) router.back(); });
                    },
                },
            ],
        );
    }, [runway, router, t]);

    const handleCreate = useCallback(async (result: RunwaySetupResult) => {
        const created = await runway.start({
            amount: result.amount,
            currency: currencyCode,
            endDate: result.endDate,
            reason: result.reason,
        });
        if (!created) return false;
        Analytics.runwayCreated({
            amount: result.amount,
            days: totalRunwayDays(created),
            has_reason: Boolean(result.reason),
            income_mode: incomeMode,
        });
        return true;
    }, [runway, currencyCode, incomeMode]);

    // The expense form is root-mounted on Home: go back to the tabs (never a
    // second copy of them), then ask it to open — same hand-off as app/stash.tsx.
    const handleLogSpend = useCallback(() => {
        router.navigate('/(tabs)' as Href);
        setTimeout(() => requestQuickExpenseOpen({ entry: 'home', entryPoint: 'runway' }), 350);
    }, [router]);

    const handlePastRunways = useCallback(() => {
        if (viewerIsPro) setSheet('history');
        else if (!proStatusLoading) openPaywall('runwayHistory');
    }, [viewerIsPro, proStatusLoading, openPaywall]);

    const handleEditBills = useCallback(() => {
        setSheet(null);
        router.push('/money-plan' as Href);
    }, [router]);

    const header = (
        // Every pushed screen renders its OWN back button.
        <View style={styles.header}>
            <Pressable
                onPress={() => router.back()}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('cancel')}
                style={styles.backBtn}
            >
                <ArrowLeft size={20} color={COLORS.text} />
            </Pressable>
            <Text style={styles.headerTitle}>{t('runway_setup_title')}</Text>
            <View style={styles.headerSpacer} />
        </View>
    );

    const moneyIn = state ? Math.max(0, state.available - (Number(state.runway.starting_amount) || 0)) : 0;
    const hasTopups = state ? normalizeTopups(state.runway.topups).length > 0 : false;
    const dayProgress = state && state.totalDays > 0 ? Math.min(1, state.dayIndex / state.totalDays) : 0;

    let body: React.ReactNode;
    if (runway.error) {
        body = (
            <View style={styles.messageBlock}>
                <Text style={styles.messageText}>{runway.error}</Text>
                <Pressable style={styles.retryBtn} accessibilityRole="button" onPress={() => void runway.refresh()}>
                    <Text style={styles.retryText}>{t('runway_error_retry')}</Text>
                </Pressable>
            </View>
        );
    } else if (loading && !state) {
        body = <ActivityIndicator style={styles.loader} color={COLORS.emerald} />;
    } else if (!state) {
        body = (
            <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                    <Timer size={32} color={COLORS.emerald} />
                </View>
                <Text style={styles.emptyTitle}>{t('runway_empty_title')}</Text>
                <Text style={styles.emptyBody}>{t('runway_empty_body')}</Text>
            </View>
        );
    } else {
        body = (
            <>
                {/* ── The number ─────────────────────────────────────────── */}
                <View style={styles.hero}>
                    <Text style={styles.heroLabel}>{t('runway_hero_label')}</Text>
                    <Text
                        style={[styles.heroNumber, { color: tone === 'warn' ? COLORS.amberText : tone === 'danger' ? COLORS.danger : isWhiteTheme() ? WHITE_INK : COLORS.emerald }]}
                        translate={false}
                        adjustsFontSizeToFit
                        numberOfLines={1}
                    >
                        {money(state.todaySafeToSpend)}
                    </Text>
                    {headline ? <Text style={styles.heroSentence}>{headline.sentence}</Text> : null}
                    {state.runway.reason ? (
                        <Text style={styles.heroReason} translate={false}>{state.runway.reason}</Text>
                    ) : null}
                    {headline?.status ? (
                        <View style={styles.status}>
                            <View style={[styles.statusDot, { backgroundColor: toneColor }]} />
                            <Text style={[styles.statusText, { color: toneText }]}>{headline.status}</Text>
                        </View>
                    ) : null}
                </View>

                {/* ── Day of total ───────────────────────────────────────── */}
                <View style={styles.track}>
                    <View style={styles.trackBar}>
                        <View style={[styles.trackFill, { width: `${dayProgress * 100}%`, backgroundColor: toneColor }]} />
                        <View style={[styles.trackKnob, isWhiteTheme() && { backgroundColor: WHITE_ON_FILL }, { left: `${dayProgress * 100}%`, borderColor: toneColor }]} />
                    </View>
                    <View style={styles.trackLabels}>
                        <Text style={styles.trackEnd} translate={false}>{formatDay(state.runway.start_date)}</Text>
                        <Text style={styles.trackNow}>
                            {fillTemplate(t('runway_day_of'), { day: state.dayIndex, total: state.totalDays })}
                        </Text>
                        <Text style={styles.trackEnd} translate={false}>{formatDay(state.runway.end_date)}</Text>
                    </View>
                </View>

                {/* ── Last 14 days ───────────────────────────────────────── */}
                {chart ? (
                    <View style={styles.card}>
                        <View style={styles.chartHead}>
                            <Text style={styles.cardTitle}>
                                {fillTemplate(t('runway_chart_title'), { days: recent.length })}
                            </Text>
                            <View style={styles.legend}>
                                <DashedLine width={16} color={COLORS.textMuted} />
                                <Text style={styles.legendText} translate={false}>
                                    {fillTemplate(translateUiString('{amount} a day'), { amount: money(chart.reference) })}
                                </Text>
                            </View>
                        </View>
                        <View
                            style={styles.chart}
                            accessible
                            accessibilityRole="image"
                            accessibilityLabel={fillTemplate(t('runway_chart_a11y'), {
                                days: recent.length,
                                over: chart.overCount,
                                amount: money(chart.reference),
                            })}
                        >
                            <View style={styles.paceLine}>
                                <DashedLine color="rgba(156,163,175,0.55)" />
                            </View>
                            <View style={styles.bars}>
                                {Array.from({ length: chart.blanks }, (_, i) => <View key={`blank-${i}`} style={styles.barSlot} />)}
                                {chart.bars.map(({ bar, height }) => (
                                    <View key={bar.date} style={styles.barSlot}>
                                        <View
                                            style={[
                                                styles.bar,
                                                { height },
                                                bar.spent <= 0 ? styles.barEmpty : bar.over ? styles.barOver : null,
                                                bar.isToday && styles.barToday,
                                            ]}
                                        />
                                    </View>
                                ))}
                            </View>
                        </View>
                        <View style={styles.barLabels} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                            {Array.from({ length: chart.blanks }, (_, i) => <View key={`blank-${i}`} style={styles.barSlot} />)}
                            {chart.bars.map(({ bar, label }) => (
                                <Text key={bar.date} style={[styles.barLabel, bar.isToday && styles.barLabelToday]} translate={false}>
                                    {label}
                                </Text>
                            ))}
                        </View>
                    </View>
                ) : null}

                {/* ── Rows ───────────────────────────────────────────────── */}
                <View style={styles.rows}>
                    <Row
                        label={t('runway_row_money_left')}
                        value={money(state.spendableRemaining)}
                        valueStyle={state.spendableRemaining < 0 ? styles.valueBad : undefined}
                        onPress={() => setSheet('breakdown')}
                    />
                    {state.spendableRemaining < 0 ? (
                        <Row
                            divider
                            label={translateUiString('Get help with the funding gap')}
                            labelStyle={styles.valueWarn}
                            onPress={() => router.push('/student-support' as Href)}
                        />
                    ) : null}
                    {hasTopups ? (
                        <Row
                            divider
                            label={t('runway_row_money_in')}
                            value={`+${money(moneyIn)}`}
                            valueStyle={styles.valueGood}
                            onPress={() => setSheet('topups')}
                        />
                    ) : null}
                    <Row
                        divider
                        label={t('runway_row_ends')}
                        value={formatDay(state.runway.end_date)}
                        onPress={() => setShowPicker(true)}
                    />
                    <Row
                        divider
                        label={t('runway_history_title')}
                        badge={!viewerIsPro && !proStatusLoading}
                        onPress={handlePastRunways}
                    />
                </View>

                {showPicker && (
                    <View style={styles.pickerWrap}>
                        <DateTimePicker
                            value={parseRunwayDate(state.runway.end_date) ?? new Date()}
                            mode="date"
                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            minimumDate={addDays(
                                parseRunwayDate(state.runway.start_date) ?? startOfLocalDay(new Date()),
                                1,
                            )}
                            themeVariant="dark"
                            onChange={(_e: unknown, date?: Date) => {
                                if (Platform.OS === 'android') setShowPicker(false);
                                if (date) void runway.setEndDate(startOfLocalDay(date));
                            }}
                        />
                        {Platform.OS === 'ios' && (
                            <Pressable style={styles.pickerDone} onPress={() => setShowPicker(false)} accessibilityRole="button">
                                <Text style={styles.pickerDoneText}>{t('done')}</Text>
                            </Pressable>
                        )}
                    </View>
                )}
            </>
        );
    }

    // One filled button per state: log once a runway runs, set one up when none does.
    const footer = runway.error || (loading && !state) ? null : state ? (
        <View style={styles.footer}>
            <Pressable style={styles.primary} onPress={handleLogSpend} accessibilityRole="button">
                <Text style={styles.primaryText}>{t('runway_log_spend')}</Text>
            </Pressable>
            <Pressable style={styles.quietBtn} onPress={handleAbandon} accessibilityRole="button">
                <Text style={styles.quietText}>{t('runway_detail_abandon_confirm_cta')}</Text>
            </Pressable>
        </View>
    ) : (
        <View style={styles.footer}>
            <Pressable style={styles.primary} onPress={() => setSetupOpen(true)} accessibilityRole="button">
                <Text style={styles.primaryText}>{t('runway_empty_start')}</Text>
            </Pressable>
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            {header}

            <ScrollView
                contentContainerStyle={[styles.content, !state && !runway.error && styles.contentCentered]}
                showsVerticalScrollIndicator={false}
            >
                {body}
            </ScrollView>

            {footer}

            <RunwayDetailSheet
                mode={sheet}
                state={state}
                history={history}
                money={money}
                formatDay={formatDay}
                onClose={() => setSheet(null)}
                onEditBills={handleEditBills}
            />
            <RunwaySetupSheet
                visible={setupOpen}
                onClose={() => setSetupOpen(false)}
                onSubmit={handleCreate}
            />
            <RunwayFinaleModal
                finale={finale}
                onDismiss={runway.dismissFinale}
                onCheckBalance={runway.deferFinale}
                onStartAnother={() => setSetupOpen(true)}
            />
        </SafeAreaView>
    );
}

/** A list row: label, optional value, a chevron — the whole row is the button. */
function Row({
    label,
    value,
    valueStyle,
    labelStyle,
    badge,
    divider,
    onPress,
}: {
    label: string;
    value?: string;
    valueStyle?: object;
    labelStyle?: object;
    /** Shows the Pro lock: tapping opens the paywall. */
    badge?: boolean;
    divider?: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable style={[styles.row, divider && styles.rowDivider]} onPress={onPress} accessibilityRole="button">
            <Text style={[styles.rowLabel, labelStyle]}>{label}</Text>
            {value ? <Text style={[styles.rowValue, valueStyle]} translate={false}>{value}</Text> : null}
            {badge ? (
                <View style={styles.proBadge}>
                    <Lock size={14} color={COLORS.amberText} />
                    <Text style={styles.proBadgeText} translate={false}>Pro</Text>
                </View>
            ) : null}
            <ChevronRight size={16} color={COLORS.textMuted} />
        </Pressable>
    );
}

/**
 * A dashed rule drawn from short bars: iOS draws a one-sided `borderStyle:
 * 'dashed'` solid or not at all. Without `width` it fills its parent.
 */
function DashedLine({ width, color }: { width?: number; color: string }) {
    const count = Math.ceil((width ?? 400) / 7);
    return (
        <View style={[styles.dashes, width !== undefined && { width }]}>
            {Array.from({ length: count }, (_, i) => <View key={i} style={[styles.dash, { backgroundColor: color }]} />)}
        </View>
    );
}

/** 'YYYY-MM-DD' → a short local date. Never `new Date(str)` (that reads UTC). */
function formatRunwayDay(value: string, language: string): string {
    const d = parseRunwayDate(value);
    if (!d) return value;
    return d.toLocaleDateString(language, { day: 'numeric', month: 'short' });
}

/** 'YYYY-MM-DD' → the weekday's first letter under a chart bar. */
function formatWeekday(value: string, language: string): string {
    const d = parseRunwayDate(value);
    if (!d) return '';
    try {
        return d.toLocaleDateString(language, { weekday: 'narrow' });
    } catch {
        return '';
    }
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.bg,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 4,
    },
    backBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.surface,
    },
    headerSpacer: {
        width: 44,
        height: 44,
    },
    headerTitle: {
        color: COLORS.text,
        fontSize: 17,
        fontFamily: 'Inter_600SemiBold',
    },
    content: {
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 24,
        gap: 24,
    },
    contentCentered: {
        flexGrow: 1,
        justifyContent: 'center',
    },
    loader: {
        marginTop: 40,
    },
    messageBlock: {
        padding: 16,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        gap: 4,
    },
    messageText: {
        color: COLORS.textSoft,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    retryBtn: {
        minHeight: 44,
        justifyContent: 'center',
    },
    retryText: {
        color: COLORS.emeraldText,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    empty: {
        alignItems: 'center',
        gap: 16,
        paddingHorizontal: 8,
    },
    emptyIcon: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.14)',
    },
    emptyTitle: {
        color: COLORS.text,
        fontSize: 26,
        lineHeight: 32,
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
    },
    emptyBody: {
        color: COLORS.textSoft,
        fontSize: 16,
        lineHeight: 24,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        maxWidth: 320,
    },
    hero: {
        alignItems: 'center',
        gap: 4,
    },
    heroLabel: {
        color: COLORS.textMuted,
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
    },
    heroNumber: {
        fontSize: 64,
        lineHeight: 72,
        letterSpacing: -1.5,
        fontFamily: 'Inter_700Bold',
        fontVariant: ['tabular-nums'],
    },
    heroSentence: {
        color: COLORS.textSoft,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        maxWidth: 310,
    },
    heroReason: {
        marginTop: 4,
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        maxWidth: 310,
    },
    status: {
        marginTop: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    statusText: {
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    track: {
        gap: 10,
    },
    trackBar: {
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.line,
    },
    trackFill: {
        height: 8,
        borderRadius: 4,
    },
    trackKnob: {
        position: 'absolute',
        top: -4,
        width: 16,
        height: 16,
        marginLeft: -8,
        borderRadius: 8,
        borderWidth: 3,
        backgroundColor: COLORS.text,
    },
    trackLabels: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    trackEnd: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    trackNow: {
        color: COLORS.text,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    card: {
        padding: 16,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
    },
    cardTitle: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    chartHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    legend: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexShrink: 1,
    },
    dashes: {
        flexDirection: 'row',
        gap: 3,
        overflow: 'hidden',
    },
    dash: {
        width: 4,
        height: 2,
        borderRadius: 1,
    },
    legendText: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    chart: {
        marginTop: 16,
        height: CHART_HEIGHT,
    },
    paceLine: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: CHART_HEIGHT / 2,
    },
    bars: {
        ...StyleSheet.absoluteFillObject,
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 6,
    },
    barSlot: {
        flex: 1,
        alignItems: 'stretch',
        justifyContent: 'flex-end',
    },
    bar: {
        borderTopLeftRadius: 4,
        borderTopRightRadius: 4,
        borderBottomLeftRadius: 2,
        borderBottomRightRadius: 2,
        backgroundColor: COLORS.emerald,
    },
    barOver: {
        backgroundColor: COLORS.amber,
    },
    barEmpty: {
        backgroundColor: COLORS.line,
    },
    barToday: {
        borderWidth: 1.5,
        borderColor: COLORS.text,
    },
    barLabels: {
        marginTop: 8,
        flexDirection: 'row',
        gap: 6,
    },
    barLabel: {
        flex: 1,
        textAlign: 'center',
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
    },
    barLabelToday: {
        color: COLORS.text,
        fontFamily: 'Inter_700Bold',
    },
    rows: {
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        overflow: 'hidden',
    },
    row: {
        minHeight: 56,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    rowDivider: {
        borderTopWidth: 1,
        borderTopColor: COLORS.line,
    },
    rowLabel: {
        flex: 1,
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
    },
    rowValue: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
        fontVariant: ['tabular-nums'],
    },
    valueGood: {
        color: COLORS.emeraldText,
    },
    valueBad: {
        color: COLORS.danger,
    },
    valueWarn: {
        color: COLORS.amberText,
    },
    proBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    proBadgeText: {
        color: COLORS.amberText,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    pickerWrap: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        overflow: 'hidden',
    },
    pickerDone: {
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pickerDoneText: {
        color: COLORS.emeraldText,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    footer: {
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 4,
    },
    primary: {
        height: 56,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.emerald,
    },
    primaryText: {
        color: COLORS.onEmerald,
        fontSize: 17,
        fontFamily: 'Inter_600SemiBold',
    },
    quietBtn: {
        marginTop: 4,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    quietText: {
        color: COLORS.textMuted,
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
    },
});
