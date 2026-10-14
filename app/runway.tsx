// app/runway.tsx — the deep view behind the "Making it last" dashboard widget.
//
// Day-by-day strip, the running numbers, top-ups, and the two destructive-ish
// controls (move the end date, stop tracking). Past runways sit at the bottom
// behind a Pro gate: CREATING runways is free forever — that's the acquisition
// hook — but the history and leak analysis are the Pro upsell.

import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack, useRouter, useLocalSearchParams, useFocusEffect, type Href } from 'expo-router';
import { ArrowLeft, Timer } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, InteractionManager, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { ProGate } from '../components/ProGate';
import RunwayFinaleModal from '../components/RunwayFinaleModal';
import RunwaySetupSheet, { type RunwaySetupResult } from '../components/RunwaySetupSheet';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useTranslation } from '../context/LanguageContext';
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
    startOfLocalDay,
    totalRunwayDays,
    type RunwayDayBar,
    type RunwayRecord,
} from '../lib/runway';
import { fetchRunwayHistory } from '../lib/runwayStore';

const COLORS = {
    bg: '#0B1120',
    surface: '#111827',
    surfaceAlt: '#1F2937',
    border: 'rgba(16,185,129,0.22)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    amber: '#F59E0B',
    danger: '#EF4444',
};

const BAR_MAX_HEIGHT = 64;

export default function RunwayScreen() {
    const { t, language } = useTranslation();
    const formatDay = (value: string) => formatRunwayDay(value, language);
    const router = useRouter();
    const params = useLocalSearchParams<{ amount?: string; setup?: string }>();
    const { user } = useAuth();
    const { currencyCode } = useCurrency();
    const { incomeMode } = useIncomeMode();
    const runway = useRunway(user?.id ?? null, currencyCode);
    const { state, loading, finale } = runway;

    const [showPicker, setShowPicker] = useState(false);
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
    // the strip and the big number can never tell different stories.
    const strip: RunwayDayBar[] = useMemo(
        () => (state ? dailySpendStrip(state.runway, runway.transactions) : []),
        [state, runway.transactions],
    );

    const coachCard = useMemo(() => {
        if (!state) return null;
        if (state.isBust) {
            return {
                tone: 'danger' as const,
                title: t('runway_coach_bust_title'),
                body: t('runway_coach_bust_body'),
            };
        }
        if (!state.hasLoggedToday && state.spentToday === 0) {
            return {
                tone: 'muted' as const,
                title: t('runway_coach_unlogged_title'),
                body: t('runway_coach_unlogged_body'),
            };
        }
        if (state.pace === 'ahead') {
            return {
                tone: 'good' as const,
                title: fillTemplate(t('runway_coach_ahead_title'), { amount: money(state.paceDelta) }),
                body: fillTemplate(t('runway_coach_ahead_body'), { today: money(state.todaySafeToSpend) }),
            };
        }
        if (state.pace === 'behind') {
            return {
                tone: 'warn' as const,
                title: fillTemplate(t('runway_coach_behind_title'), { amount: money(Math.abs(state.paceDelta)) }),
                body: fillTemplate(
                    t(state.todaySafeToSpend > 0 ? 'runway_coach_behind_body_room' : 'runway_coach_behind_body_full'),
                    { today: money(state.todaySafeToSpend), tomorrow: money(state.tomorrowAllowance) },
                ),
            };
        }
        return {
            tone: 'good' as const,
            title: t('runway_coach_on_track_title'),
            body: fillTemplate(t('runway_coach_on_track_body'), { tomorrow: money(state.tomorrowAllowance) }),
        };
    }, [state, money, t]);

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

    const header = (
        // Every pushed screen renders its OWN back button.
        <View style={styles.header}>
            <Pressable
                onPress={() => router.back()}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t('cancel')}
                style={styles.backBtn}
            >
                <ArrowLeft size={22} color={COLORS.text} />
            </Pressable>
            <Text style={styles.headerTitle}>{t('runway_detail_title')}</Text>
            <View style={styles.backBtn} />
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            {header}

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <Pressable onPress={() => router.push('/money-plan' as Href)} accessibilityRole="button"><Text style={{ color: COLORS.emerald, paddingVertical: 12 }}>Edit funding dates and rent instalments</Text></Pressable>
                {state && <View style={styles.card}>
                    <Text style={styles.muted}>{money(state.reservedForBills)} reserved for bills · {money(Math.max(0, state.spendableRemaining))} for everyday spending</Text>
                    <Text style={styles.muted}>{money(state.todaySafeToSpend * Math.min(7, state.daysLeft))} at today's allowance for the next {Math.min(7, state.daysLeft)} days</Text>
                    {state.spendableRemaining < 0 && <Pressable onPress={() => router.push('/student-support' as Href)} accessibilityRole="button"><Text style={{ color: COLORS.amber }}>Get help with the funding gap</Text></Pressable>}
                </View>}
                {runway.error ? <View style={styles.card}><Text style={styles.muted}>{runway.error}</Text><Pressable accessibilityRole="button" onPress={() => void runway.refresh()}><Text style={{ color: COLORS.emerald, paddingVertical: 12 }}>Try again</Text></Pressable></View> : loading && !state ? (
                    <ActivityIndicator style={styles.loader} color={COLORS.emerald} />
                ) : !state ? (
                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <Timer size={18} color={COLORS.emerald} />
                            <Text style={styles.cardTitle}>{t('runway_empty_title')}</Text>
                        </View>
                        <Text style={styles.muted}>{t('runway_empty_body')}</Text>
                        <Pressable style={styles.primary} onPress={() => setSetupOpen(true)}>
                            <Text style={styles.primaryText}>{t('runway_empty_cta')}</Text>
                        </Pressable>
                    </View>
                ) : (
                    <>
                        {/* ── Headline ─────────────────────────────────────── */}
                        <View style={styles.card}>
                            <Text style={styles.bigNumber}>{money(state.todaySafeToSpend)}</Text>
                            <Text style={styles.muted}>{t('runway_today_label')}</Text>
                            <Text style={styles.dayOf}>
                                {fillTemplate(t('runway_day_of'), {
                                    day: state.dayIndex,
                                    total: state.totalDays,
                                })}
                            </Text>
                            {state.runway.reason ? (
                                <Text style={styles.reason} translate={false}>{state.runway.reason}</Text>
                            ) : null}

                            <View style={styles.statRow}>
                                <View style={styles.stat}>
                                    <Text style={styles.statLabel}>{t('runway_detail_available')}</Text>
                                    <Text style={styles.statValue}>{money(state.available)}</Text>
                                </View>
                                <View style={styles.stat}>
                                    <Text style={styles.statLabel}>{t('runway_detail_spent')}</Text>
                                    <Text style={styles.statValue}>{money(state.spent)}</Text>
                                </View>
                                <View style={styles.stat}>
                                    <Text style={styles.statLabel}>{t('runway_remaining_label')}</Text>
                                    <Text style={[styles.statValue, state.isBust && styles.statValueBad]}>
                                        {money(state.remaining)}
                                    </Text>
                                </View>
                            </View>

                            <Text style={styles.dates}>
                                {`${fillTemplate(t('runway_detail_started'), { date: formatDay(state.runway.start_date) })} · ${fillTemplate(t('runway_detail_ends'), { date: formatDay(state.runway.end_date) })}`}
                            </Text>
                        </View>

                        {coachCard ? (
                            <View
                                style={[
                                    styles.coachCard,
                                    coachCard.tone === 'good' && styles.coachCardGood,
                                    coachCard.tone === 'warn' && styles.coachCardWarn,
                                    coachCard.tone === 'danger' && styles.coachCardDanger,
                                ]}
                            >
                                <Text style={styles.coachTitle}>{coachCard.title}</Text>
                                <Text style={styles.coachBody}>{coachCard.body}</Text>
                            </View>
                        ) : null}

                        {/* ── Day-by-day strip ─────────────────────────────── */}
                        <View style={styles.card}>
                            <Text style={styles.cardTitle}>{t('runway_detail_days_bar')}</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} directionalLockEnabled>
                                <View style={styles.strip}>
                                    {strip.map(bar => {
                                        const reference = Math.max(bar.linearDaily, 0.01);
                                        const ratio = Math.min(2, bar.spent / reference);
                                        const height = bar.isFuture ? 4 : Math.max(4, ratio * (BAR_MAX_HEIGHT / 2));
                                        return (
                                            <View key={bar.date} style={styles.barCol}>
                                                <View style={styles.barTrack}>
                                                    <View
                                                        style={[
                                                            styles.bar,
                                                            { height },
                                                            bar.over && styles.barOver,
                                                            bar.isFuture && styles.barFuture,
                                                        ]}
                                                    />
                                                </View>
                                                <Text style={[styles.barLabel, bar.isToday && styles.barLabelToday]}>
                                                    {bar.dayIndex}
                                                </Text>
                                            </View>
                                        );
                                    })}
                                </View>
                            </ScrollView>
                        </View>

                        {/* ── Top-ups ──────────────────────────────────────── */}
                        <View style={styles.card}>
                            <Text style={styles.cardTitle}>{t('runway_detail_topups_title')}</Text>
                            {normalizeTopups(state.runway.topups).length === 0 ? (
                                <Text style={styles.muted}>{t('runway_detail_no_topups')}</Text>
                            ) : (
                                normalizeTopups(state.runway.topups).map((topup, i) => (
                                    <View key={`${topup.date}-${i}`} style={styles.topupRow}>
                                        <Text style={styles.topupDate} translate={false}>
                                            {formatDay(topup.date)}
                                        </Text>
                                        <Text style={styles.topupAmount}>{`+${money(topup.amount)}`}</Text>
                                    </View>
                                ))
                            )}
                        </View>

                        {/* ── Controls ─────────────────────────────────────── */}
                        <Pressable style={styles.rowBtn} onPress={() => setShowPicker(true)}>
                            <Text style={styles.rowBtnText}>{t('runway_detail_edit_end_date')}</Text>
                        </Pressable>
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
                                    <Pressable style={styles.pickerDone} onPress={() => setShowPicker(false)}>
                                        <Text style={styles.pickerDoneText}>{t('done')}</Text>
                                    </Pressable>
                                )}
                            </View>
                        )}

                        <Pressable style={styles.rowBtn} onPress={handleAbandon}>
                            <Text style={[styles.rowBtnText, styles.danger]}>{t('runway_detail_abandon')}</Text>
                        </Pressable>
                    </>
                )}

                {/* ── Past runways (Pro) ───────────────────────────────────── */}
                <View style={styles.card}>
                    <Text style={styles.cardTitle}>{t('runway_history_title')}</Text>
                    <ProGate featureKey="runwayHistory">
                        {history.length === 0 ? (
                            <Text style={styles.muted}>{t('runway_history_empty')}</Text>
                        ) : (
                            history.map(row => (
                                <View key={row.id} style={styles.topupRow}>
                                    <Text style={styles.topupDate} translate={false}>
                                        {`${formatDay(row.start_date)} → ${formatDay(row.end_date)}`}
                                    </Text>
                                    <Text
                                        style={[
                                            styles.topupAmount,
                                            row.outcome === 'ran_out' && styles.danger,
                                        ]}
                                    >
                                        {formatMoneyAnyCurrency(Number(row.starting_amount), row.currency)}
                                    </Text>
                                </View>
                            ))
                        )}
                    </ProGate>
                </View>
            </ScrollView>

            <RunwaySetupSheet
                visible={setupOpen}
                onClose={() => setSetupOpen(false)}
                onSubmit={handleCreate}
            />
            <RunwayFinaleModal
                finale={finale}
                onDismiss={runway.dismissFinale}
                onStartAnother={() => setSetupOpen(true)}
            />
        </SafeAreaView>
    );
}

/** 'YYYY-MM-DD' → a short local date. Never `new Date(str)` (that reads UTC). */
function formatRunwayDay(value: string, language: string): string {
    const d = parseRunwayDate(value);
    if (!d) return value;
    return d.toLocaleDateString(language, { day: 'numeric', month: 'short' });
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
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    backBtn: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        color: COLORS.text,
        fontSize: 17,
        fontFamily: 'Inter_700Bold',
    },
    content: {
        padding: 16,
        paddingBottom: 40,
        gap: 14,
    },
    loader: {
        marginTop: 40,
    },
    card: {
        padding: 16,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        gap: 6,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    cardTitle: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    bigNumber: {
        color: COLORS.text,
        fontSize: 42,
        fontFamily: 'Inter_700Bold',
    },
    muted: {
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    dayOf: {
        color: COLORS.emerald,
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        marginTop: 6,
    },
    reason: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    statRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
        marginTop: 14,
    },
    stat: {
        flex: 1,
    },
    statLabel: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontFamily: 'Inter_600SemiBold',
        textTransform: 'uppercase',
    },
    statValue: {
        color: COLORS.text,
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
        marginTop: 2,
    },
    statValueBad: {
        color: COLORS.danger,
    },
    dates: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 12,
    },
    coachCard: {
        padding: 14,
        borderRadius: 16,
        backgroundColor: '#0F172A',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.2)',
        gap: 6,
    },
    coachCardGood: {
        borderColor: 'rgba(16,185,129,0.3)',
        backgroundColor: 'rgba(16,185,129,0.08)',
    },
    coachCardWarn: {
        borderColor: 'rgba(245,158,11,0.3)',
        backgroundColor: 'rgba(245,158,11,0.08)',
    },
    coachCardDanger: {
        borderColor: 'rgba(239,68,68,0.3)',
        backgroundColor: 'rgba(239,68,68,0.08)',
    },
    coachTitle: {
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    coachBody: {
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    strip: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 6,
        paddingTop: 8,
    },
    barCol: {
        alignItems: 'center',
        width: 20,
    },
    barTrack: {
        height: BAR_MAX_HEIGHT,
        justifyContent: 'flex-end',
    },
    bar: {
        width: 12,
        borderRadius: 6,
        backgroundColor: COLORS.emerald,
    },
    barOver: {
        backgroundColor: COLORS.amber,
    },
    barFuture: {
        backgroundColor: COLORS.surfaceAlt,
    },
    barLabel: {
        color: COLORS.textMuted,
        fontSize: 10,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
    },
    barLabelToday: {
        color: COLORS.emerald,
        fontFamily: 'Inter_700Bold',
    },
    topupRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 8,
    },
    topupDate: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    topupAmount: {
        color: COLORS.emerald,
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    rowBtn: {
        padding: 16,
        borderRadius: 14,
        backgroundColor: COLORS.surface,
    },
    rowBtnText: {
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    danger: {
        color: COLORS.danger,
    },
    pickerWrap: {
        backgroundColor: COLORS.surface,
        borderRadius: 14,
        overflow: 'hidden',
    },
    pickerDone: {
        paddingVertical: 12,
        alignItems: 'center',
    },
    pickerDoneText: {
        color: COLORS.emerald,
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    primary: {
        marginTop: 14,
        paddingVertical: 13,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: COLORS.emerald,
    },
    primaryText: {
        color: '#000000',
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
});
