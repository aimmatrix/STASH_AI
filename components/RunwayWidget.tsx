// components/RunwayWidget.tsx
//
// The dashboard face of a runway. Three states in one card:
//
//   empty   → "Got a set amount to stretch?" + setup sheet (the acquisition hook)
//   active  → one thin progress bar + two ledger rows (day-of / days left,
//             left to spend); the daily number only when not `compact`, since
//             the dashboard's balance hero already shows it
//   topup   → "£40 landed" as one more ledger row with an inline Add it
//
// Tone rule (applies to every string in here): survival-mode ally. The card
// never tells the user off for spending. When they're over, it says what
// tomorrow looks like — actionable, not disappointed.
//
// Numbers come from useRunway → lib/runway.ts, so this card can never disagree
// with the detail screen or with what Solon says.

import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import RunwaySetupSheet, { type RunwaySetupResult } from './RunwaySetupSheet';
import RunwayFinaleModal from './RunwayFinaleModal';
import { useCurrency } from '../context/CurrencyContext';
import { useTranslation } from '../context/LanguageContext';
import { useIncomeMode } from '../hooks/useIncomeMode';
import { useBalanceFreshness } from '../hooks/useBalanceFreshness';
import { useRunway } from '../hooks/useRunway';
import { Analytics } from '../lib/analytics';
import { requestCatchUpOpen } from '../lib/catchUpEvents';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { fillTemplate, totalRunwayDays, type RunwayState } from '../lib/runway';
import { accent, control, radius } from '../constants/designTokens';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { formatDayMonth } from '../lib/plan/planMath';

// Same surface and row vocabulary as the dashboard wallet card
// (components/BalanceHeader.tsx): #1F2937, r16, label-left / figure-right rows.
const COLORS = {
    surface: '#1F2937',
    divider: '#374151',
    track: 'rgba(148,163,184,0.12)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    amber: '#F59E0B',
    danger: '#EF4444',
};

interface Props {
    userId: string;
    compact?: boolean;
    refreshToken?: unknown;
    refreshing?: boolean;
    /** `loading` is true until the first read settles (useRunway) — the host
     *  holds back anything stacked under this card until then. */
    onStateChange?: (value: { userId: string; state: RunwayState | null; error: string | null; loading: boolean }) => void;
    /** Home "focused" look: outlined button, 16px card, plain-language active state. */
    focused?: boolean;
    /** Empty state only: shows an X in focused mode that calls this. */
    onDismiss?: () => void;
    /** Home only (it hosts the catch-up sheet): one quiet "Balance checked {date}" line under an active card
     *  when the balance is a week old or more (flag loggingCatchUp; plan 12D). Tapping opens the catch-up. */
    freshnessLine?: boolean;
}

/** Bar colour tracks pace, not progress — green while the plan is holding. */
function barColor(state: RunwayState): string {
    if (state.isBust) return COLORS.danger;
    if (state.pace === 'behind') return COLORS.amber;
    return COLORS.emerald;
}

export default function RunwayWidget({
    userId,
    onStateChange,
    compact = false,
    refreshToken,
    refreshing = false,
    focused = false,
    onDismiss,
    freshnessLine = false,
}: Props) {
    const { t, language } = useTranslation();
    const router = useRouter();
    const { currencyCode, conversionVersion } = useCurrency();
    const { incomeMode } = useIncomeMode();
    const runway = useRunway(userId, currencyCode);
    const [setupOpen, setSetupOpen] = useState(false);

    const { state, loading, pendingTopup, finale } = runway;
    const balanceCheckedOn = useBalanceFreshness(userId, freshnessLine && !!state, refreshToken);

    useEffect(() => { onStateChange?.({ userId, state, error: runway.error, loading }); }, [onStateChange, userId, state, runway.error, loading]);

    // The dashboard stays mounted while the user starts, tops up or abandons a
    // runway on app/runway.tsx or from the spending tab, so a mount-only fetch
    // leaves this card showing the PREVIOUS runway's numbers indefinitely.
    // Re-fetch whenever the dashboard regains focus (two small queries).
    // Skips the first focus, which the hook's own mount effect already covers.
    const firstFocusRef = useRef(true);
    const refresh = runway.refresh;
    const previousRefresh = useRef({ refreshToken, refreshing });
    useEffect(() => {
        const previous = previousRefresh.current;
        previousRefresh.current = { refreshToken, refreshing };
        if (previous.refreshToken !== refreshToken || (refreshing && !previous.refreshing)) void refresh();
    }, [refreshToken, refreshing, refresh]);
    useFocusEffect(
        useCallback(() => {
            if (firstFocusRef.current) {
                firstFocusRef.current = false;
                return;
            }
            void refresh();
        }, [refresh]),
    );

    // A currency conversion rewrites the runway row (starting_amount, topups and
    // its stored `currency`) under us, so re-read once it lands rather than waiting
    // for the next focus — otherwise the card keeps formatting in the old currency.
    const convertedRef = useRef(conversionVersion);
    useEffect(() => {
        if (conversionVersion === convertedRef.current) return;
        convertedRef.current = conversionVersion;
        void refresh();
    }, [conversionVersion, refresh]);

    // One view event per mount with an active runway — not per re-render.
    const viewedRef = useRef(false);
    useEffect(() => {
        if (!state || viewedRef.current) return;
        viewedRef.current = true;
        Analytics.runwayWidgetViewed({ pace: state.pace, days_left: state.daysLeft });
    }, [state]);

    const money = useCallback(
        (amount: number) => formatMoneyAnyCurrency(amount, state?.currency ?? currencyCode),
        [state, currencyCode],
    );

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

    const openDetail = useCallback(() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        router.push('/runway');
    }, [router]);

    const openSetup = useCallback(() => {
        void Haptics.selectionAsync().catch(() => { });
        setSetupOpen(true);
    }, []);

    // A retry leaves the error card up until the new read lands, so the button
    // itself has to show the attempt is running — otherwise the tap looks dead.
    const [retrying, setRetrying] = useState(false);
    const retry = useCallback(() => {
        setRetrying(true);
        void refresh().finally(() => setRetrying(false));
    }, [refresh]);

    // Nothing at all while the FIRST load runs — an empty-state flash followed by
    // a populated card reads as a bug. Refreshes never land here: useRunway only
    // raises `loading` for a first load, so the card on screen stays put.
    if (loading && !state) return null;
    // ─── Error state ─────────────────────────────────────────────────────────
    // The load failed (bills, planned cashflows or transactions), so no number
    // here can be trusted — same card shell as the empty state, one retry.
    if (runway.error) {
        return (
            <View style={focused ? styles.focusedCard : styles.card} testID="runway-widget-error">
                <Text style={focused ? styles.focusedTitle : styles.title}>{compact ? translateUiString('Your daily allowance uses this plan') : t('runway_hero_title')}</Text>
                <Text style={styles.body}>{t('runway_error_body')}</Text>
                <Pressable
                    style={focused
                        ? [styles.focusedCta, retrying && styles.ctaBusy]
                        : [styles.cta, compact && styles.secondaryCta, retrying && styles.ctaBusy]}
                    onPress={retry}
                    disabled={retrying}
                    accessibilityRole="button"
                    accessibilityState={{ busy: retrying, disabled: retrying }}
                    testID="runway-error-retry"
                >
                    <Text style={focused ? styles.focusedCtaText : [styles.ctaText, compact && styles.secondaryCtaText]}>{t('runway_error_retry')}</Text>
                </Pressable>
            </View>
        );
    }

    // ─── Empty state ─────────────────────────────────────────────────────────
    if (!state) {
        // Focused Home: the slot card. One plain line of what it is, one body
        // line, an outlined "Start", and an X when the host can dismiss it.
        if (focused) {
            return (
                <>
                    <View style={styles.focusedCard} testID="runway-widget-empty">
                        <View style={styles.focusedHeaderRow}>
                            <Text style={[styles.focusedTitle, styles.focusedTitleGrow]}>
                                {"Loan just landed? Make it last until the next one"}
                            </Text>
                            {onDismiss ? (
                                <Pressable
                                    ph-label="home.runway-setup-dismiss"
                                    onPress={onDismiss}
                                    hitSlop={8}
                                    style={styles.dismissButton}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Dismiss')}
                                    testID="runway-empty-dismiss"
                                >
                                    <X size={18} color={COLORS.textMuted} />
                                </Pressable>
                            ) : null}
                        </View>
                        <Text style={styles.body}>
                            {"Tell us how much you have and when it needs to last. We'll give you a daily amount."}
                        </Text>
                        <Pressable
                            ph-label="home.runway-setup-start"
                            style={styles.focusedCta}
                            onPress={openSetup}
                            accessibilityRole="button"
                            testID="runway-empty-cta"
                        >
                            <Text style={styles.focusedCtaText}>{"Start"}</Text>
                        </Pressable>
                    </View>
                    <RunwaySetupSheet
                        visible={setupOpen}
                        onClose={() => setSetupOpen(false)}
                        onSubmit={handleCreate}
                    />
                    <RunwayFinaleModal finale={finale} onDismiss={runway.dismissFinale} onStartAnother={openSetup} />
                </>
            );
        }
        return (
            <>
                <View style={styles.card} testID="runway-widget-empty">
                    {/* Students live on termly instalments: the runway's end
                        date IS the next instalment, so name that instead of
                        the generic "money that has to last". */}
                    <Text style={styles.title}>
                        {incomeMode === 'student' ? t('runway_empty_title_student') : t('runway_empty_title')}
                    </Text>
                    <Text style={styles.body}>{t('runway_empty_body')}</Text>
                    <Pressable style={[styles.cta, compact && styles.secondaryCta]} onPress={openSetup} testID="runway-empty-cta">
                        <Text style={[styles.ctaText, compact && styles.secondaryCtaText]}>{t('runway_empty_cta')}</Text>
                    </Pressable>
                </View>
                <RunwaySetupSheet
                    visible={setupOpen}
                    onClose={() => setSetupOpen(false)}
                    onSubmit={handleCreate}
                />
                <RunwayFinaleModal finale={finale} onDismiss={runway.dismissFinale} onStartAnother={openSetup} />
            </>
        );
    }

    // ─── Active state ────────────────────────────────────────────────────────
    const daysLabel = state.daysLeft === 1 ? t('runway_days_left_one') : t('runway_days_left_other');
    // The bar shows how much of the stretch is BEHIND them, so it fills up as
    // they survive it rather than draining toward zero.
    const progressPct = state.totalDays > 0
        ? Math.round(((state.totalDays - state.daysLeft) / state.totalDays) * 100)
        : 0;

    // The left slot of the first row is "Day 12 of 30" unless the pace has
    // something to say. Ahead / on-track stay silent: a quiet card IS the
    // good news. An unlogged day is a nudge, not a verdict, so it stays muted.
    let statusLine: string;
    let statusTone: 'muted' | 'warn' | 'danger' = 'muted';
    if (state.isBust) {
        statusLine = t('runway_bust_body');
        statusTone = 'danger';
    } else if (state.pace === 'behind' && (state.hasLoggedToday || state.spentToday > 0)) {
        statusLine = fillTemplate(t('runway_pace_behind'), {
            amount: money(Math.abs(state.paceDelta)),
            tomorrow: money(state.tomorrowAllowance),
        });
        statusTone = 'warn';
    } else if (!state.hasLoggedToday && state.spentToday === 0 && !state.declaredNoSpendToday) {
        // A declared "Nothing today" is knowledge, not an unlogged day: it falls through to the normal day status.
        statusLine = t('runway_pace_unlogged');
    } else {
        statusLine = fillTemplate(t('runway_day_of'), { day: state.dayIndex, total: state.totalDays });
    }

    const freshnessText = freshnessLine && balanceCheckedOn
        ? fillTokens(translateUiString('Balance checked {date}'), { '{date}': formatDayMonth(toLocalDateKey(balanceCheckedOn), language) })
        : null;

    return (
        <>
            <Pressable
                ph-label="runway.open"
                style={focused ? styles.focusedCard : styles.card}
                onPress={openDetail}
                accessibilityRole="button"
                accessibilityLabel={`${t('runway_hero_title')}. ${money(state.todaySafeToSpend)} ${t('runway_today_label')}. ${state.daysLeft} ${daysLabel}.`}
                testID="runway-widget-active"
            >
                {focused ? <Text style={styles.focusedTitle}>{"Make your money last"}</Text> : null}
                {/* The dashboard's balance hero already shows today's number
                    directly above this card, so `compact` never repeats it. */}
                {!focused && !compact && (
                    <View style={styles.heroRow}>
                        <Text style={styles.bigNumber}>{money(state.todaySafeToSpend)}</Text>
                        <Text style={styles.todayLabel}>{t('runway_today_label')}</Text>
                    </View>
                )}

                <View style={[styles.track, compact && styles.trackCompact]}>
                    <View style={[styles.fill, { width: `${progressPct}%`, backgroundColor: barColor(state) }]} />
                </View>

                {focused ? (
                    <>
                        <View style={[styles.row, styles.focusedStatusRow]}>
                            {/* Day N of M stays quiet. A warning (behind pace, over
                                budget) still says what happened, so it is never hidden. */}
                            <Text
                                style={[
                                    styles.rowLabel,
                                    statusTone === 'warn' && styles.rowLabelWarn,
                                    statusTone === 'danger' && styles.rowLabelDanger,
                                ]}
                                testID="runway-status-line"
                            >
                                {statusTone === 'muted'
                                    ? fillTemplate(t('runway_day_of'), { day: state.dayIndex, total: state.totalDays })
                                    : statusLine}
                            </Text>
                            <Text style={styles.rowValue}>{state.daysLeft} {daysLabel}</Text>
                        </View>
                        <View style={[styles.row, styles.focusedSpendRow]}>
                            <Text style={styles.focusedSpendText} translate={false}>
                                {translateUiString('{amount} left to spend').replace('{amount}', money(state.spendableRemaining))}
                            </Text>
                            <ChevronRight size={18} color={COLORS.textMuted} strokeWidth={2} />
                        </View>
                    </>
                ) : (
                    <>
                        <View style={[styles.row, styles.rowStatus, styles.rowDivider]}>
                            <Text
                                style={[
                                    styles.rowLabel,
                                    statusTone === 'warn' && styles.rowLabelWarn,
                                    statusTone === 'danger' && styles.rowLabelDanger,
                                ]}
                                testID="runway-status-line"
                            >
                                {statusLine}
                            </Text>
                            <Text style={styles.rowValue}>{`${state.daysLeft} ${daysLabel}`}</Text>
                        </View>

                        <View style={[styles.row, pendingTopup ? styles.rowDivider : null]}>
                            <Text style={styles.rowLabel}>Left to spend</Text>
                            {/* The everyday money AFTER bills are set aside — the same pool
                                the headline is spread from (spendableRemaining ÷ days), so
                                the row and the hero add up. state.remaining is the gross
                                figure before the bill reserve (audit B9). */}
                            <Text style={styles.rowFigure} translate={false}>{money(state.spendableRemaining)}</Text>
                        </View>
                    </>
                )}

                {pendingTopup ? (
                    <View style={styles.row} testID="runway-topup-prompt">
                        <Text style={styles.topupTitle} numberOfLines={1}>
                            {fillTemplate(t('runway_topup_title'), {
                                amount: money(Math.abs(Number(pendingTopup.amount))),
                            })}
                        </Text>
                        <View style={styles.topupActions}>
                            <Pressable
                                ph-label="runway.topup-accept"
                                onPress={() => { void runway.acceptTopup(pendingTopup); }}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityHint={t('runway_topup_body')}
                            >
                                <Text style={styles.topupAcceptText}>{t('runway_topup_accept')}</Text>
                            </Pressable>
                            <Pressable
                                ph-label="runway.topup-decline"
                                onPress={() => { void runway.declineTopup(pendingTopup); }}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityLabel={t('runway_topup_decline')}
                            >
                                <X size={18} color={COLORS.textMuted} />
                            </Pressable>
                        </View>
                    </View>
                ) : null}
            </Pressable>

            {/* Outside the card's own press target (a Pressable inside a Pressable races for the touch). */}
            {freshnessText ? (
                <Pressable
                    ph-label="runway.balance-freshness"
                    style={styles.freshness}
                    onPress={() => requestCatchUpOpen({ entry: 'freshness_line' })}
                    accessibilityRole="button"
                    accessibilityHint={translateUiString('Opens a quick catch-up where you can update your balance')}
                    testID="runway-balance-freshness"
                >
                    <Text style={styles.freshnessText} translate={false}>{freshnessText}</Text>
                    <ChevronRight size={14} color={COLORS.textMuted} strokeWidth={2} />
                </Pressable>
            ) : null}

            <RunwaySetupSheet
                visible={setupOpen}
                onClose={() => setSetupOpen(false)}
                onSubmit={handleCreate}
            />
            <RunwayFinaleModal finale={finale} onDismiss={runway.dismissFinale} onStartAnother={openSetup} />
        </>
    );
}

/** 'YYYY-MM-DD' from a Date's LOCAL parts (toISOString is UTC and wrong around midnight). */
function toLocalDateKey(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
    // Pulled up into the card's 20px bottom margin so the line reads as part of the card, not a new block.
    freshness: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        minHeight: 44,
        marginTop: -14,
        marginBottom: 12,
        paddingHorizontal: 4,
    },
    freshnessText: {
        flexShrink: 1,
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    // No side margin: the dashboard's scroll content already pads by 20, and
    // the wallet card and goal card above/below run edge to edge inside it.
    card: {
        marginBottom: 20,
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 4,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
    },
    title: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    body: {
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
    },
    cta: {
        marginTop: 14,
        marginBottom: 12,
        height: control.height,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.emerald,
    },
    // On the Home dashboard (compact) the "Add expense" button is the one
    // primary action, so these two are outlined and quiet.
    secondaryCta: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#374151' },
    secondaryCtaText: { color: '#D1D5DB' },
    ctaBusy: { opacity: 0.5 },
    ctaText: {
        color: accent.onAccent,
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    heroRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 8,
    },
    bigNumber: {
        color: COLORS.text,
        fontSize: 34,
        lineHeight: 40,
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: -0.8,
    },
    todayLabel: {
        color: COLORS.textMuted,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    track: {
        marginTop: 14,
        height: 3,
        borderRadius: 2,
        backgroundColor: COLORS.track,
        overflow: 'hidden',
    },
    trackCompact: {
        marginTop: 0,
    },
    fill: {
        height: 3,
        borderRadius: 2,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 52,
    },
    rowStatus: {
        minHeight: 44,
        paddingVertical: 8,
    },
    rowDivider: {
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.divider,
    },
    rowLabel: {
        flexShrink: 1,
        color: COLORS.textMuted,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    rowLabelWarn: {
        color: COLORS.amber,
        fontFamily: 'Inter_500Medium',
    },
    rowLabelDanger: {
        color: COLORS.danger,
        fontFamily: 'Inter_500Medium',
    },
    rowValue: {
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    rowFigure: {
        color: COLORS.text,
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: -0.2,
    },
    topupTitle: {
        flexShrink: 1,
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    topupActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    topupAcceptText: {
        color: COLORS.emerald,
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    // ─── Focused Home look (focused prop only) ──────────────────────────────
    focusedCard: {
        marginBottom: 20,
        padding: 16,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
    },
    focusedTitle: {
        color: '#FFFFFF',
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_600SemiBold',
    },
    focusedTitleGrow: {
        flexShrink: 1,
    },
    focusedHeaderRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 8,
    },
    dismissButton: {
        width: 44,
        height: 44,
        marginTop: -12,
        marginRight: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    focusedCta: {
        marginTop: 14,
        height: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: COLORS.emerald,
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
    },
    focusedCtaText: {
        color: COLORS.emerald,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    focusedStatusRow: {
        minHeight: 36,
        paddingVertical: 4,
        marginTop: 2,
    },
    focusedSpendRow: {
        minHeight: 44,
        justifyContent: 'flex-start',
        gap: 4,
        marginTop: 2,
        paddingBottom: 12,
    },
    focusedSpendText: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
});
