// components/RunwayWidget.tsx
//
// The dashboard face of a runway. Three states in one card:
//
//   empty   → "Got a set amount to stretch?" + setup sheet (the acquisition hook)
//   active  → the big daily number, days-left ring, pace line
//   topup   → "£40 landed — add it to your runway?" prompt above the numbers
//
// Tone rule (applies to every string in here): survival-mode ally. The card
// never tells the user off for spending. When they're over, it says what
// tomorrow looks like — actionable, not disappointed.
//
// Numbers come from useRunway → lib/runway.ts, so this card can never disagree
// with the detail screen or with what Solon says.

import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { Timer, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { ScoreRing } from './ScoreRing';
import RunwaySetupSheet, { type RunwaySetupResult } from './RunwaySetupSheet';
import RunwayFinaleModal from './RunwayFinaleModal';
import { useCurrency } from '../context/CurrencyContext';
import { useTranslation } from '../context/LanguageContext';
import { useIncomeMode } from '../hooks/useIncomeMode';
import { useRunway } from '../hooks/useRunway';
import { Analytics } from '../lib/analytics';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { fillTemplate, totalRunwayDays, type RunwayState } from '../lib/runway';

const COLORS = {
    surface: '#111827',
    surfaceAlt: '#1F2937',
    border: 'rgba(16,185,129,0.22)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    amber: '#F59E0B',
    danger: '#EF4444',
};

interface Props {
    userId: string;
    onStateChange?: (value: { userId: string; state: RunwayState | null; error: string | null }) => void;
}

/** Ring colour tracks pace, not progress — green while the plan is holding. */
function ringColor(state: RunwayState): string {
    if (state.isBust) return COLORS.danger;
    if (state.pace === 'behind') return COLORS.amber;
    return COLORS.emerald;
}

export default function RunwayWidget({ userId, onStateChange }: Props) {
    const { t } = useTranslation();
    const router = useRouter();
    const { currencyCode, conversionVersion } = useCurrency();
    const { incomeMode } = useIncomeMode();
    const runway = useRunway(userId, currencyCode);
    const [setupOpen, setSetupOpen] = useState(false);

    const { state, loading, pendingTopup, finale } = runway;

    useEffect(() => { onStateChange?.({ userId, state, error: runway.error }); }, [onStateChange, userId, state, runway.error]);

    // The dashboard stays mounted while the user starts, tops up or abandons a
    // runway on app/runway.tsx or from the spending tab, so a mount-only fetch
    // leaves this card showing the PREVIOUS runway's numbers indefinitely.
    // Re-fetch whenever the dashboard regains focus (two small queries).
    // Skips the first focus, which the hook's own mount effect already covers.
    const firstFocusRef = useRef(true);
    const refresh = runway.refresh;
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

    // Nothing at all while the first load runs — an empty-state flash followed by
    // a populated card reads as a bug.
    if (loading && !state) return null;
    // ─── Error state ─────────────────────────────────────────────────────────
    // The load failed (bills, planned cashflows or transactions), so no number
    // here can be trusted — same card shell as the empty state, one retry.
    if (runway.error) {
        return (
            <View style={styles.card} testID="runway-widget-error">
                <View style={styles.header}>
                    <Timer size={18} color={COLORS.amber} />
                    <Text style={styles.title}>{t('runway_hero_title')}</Text>
                </View>
                <Text style={styles.body}>{t('runway_error_body')}</Text>
                <Pressable
                    style={styles.cta}
                    onPress={() => void runway.refresh()}
                    accessibilityRole="button"
                    testID="runway-error-retry"
                >
                    <Text style={styles.ctaText}>{t('runway_error_retry')}</Text>
                </Pressable>
            </View>
        );
    }

    // ─── Empty state ─────────────────────────────────────────────────────────
    if (!state) {
        return (
            <>
                <View style={styles.card} testID="runway-widget-empty">
                    <View style={styles.header}>
                        <Timer size={18} color={COLORS.emerald} />
                        {/* Students live on termly instalments: the runway's
                            end date IS the next instalment, so name that
                            instead of the generic "money that has to last".
                            Every other income mode keeps the generic line. */}
                        <Text style={styles.title}>
                            {incomeMode === 'student' ? t('runway_empty_title_student') : t('runway_empty_title')}
                        </Text>
                    </View>
                    <Text style={styles.body}>{t('runway_empty_body')}</Text>
                    <Pressable style={styles.cta} onPress={openSetup} testID="runway-empty-cta">
                        <Text style={styles.ctaText}>{t('runway_empty_cta')}</Text>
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
    // The ring shows how much of the stretch is BEHIND them, so it fills up as
    // they survive it rather than draining toward zero.
    const ringPct = state.totalDays > 0
        ? Math.round(((state.totalDays - state.daysLeft) / state.totalDays) * 100)
        : 0;

    let paceLine: string;
    if (!state.hasLoggedToday && state.spentToday === 0) {
        // A day with nothing logged is NOT a £0 day — never congratulate on it.
        paceLine = t('runway_pace_unlogged');
    } else if (state.isBust) {
        paceLine = t('runway_bust_body');
    } else if (state.pace === 'ahead') {
        paceLine = fillTemplate(t('runway_pace_ahead'), { amount: money(state.paceDelta) });
    } else if (state.pace === 'behind') {
        paceLine = fillTemplate(t('runway_pace_behind'), {
            amount: money(Math.abs(state.paceDelta)),
            tomorrow: money(state.tomorrowAllowance),
        });
    } else {
        paceLine = t('runway_pace_on_track');
    }

    return (
        <>
            <Pressable
                style={styles.card}
                onPress={openDetail}
                accessibilityRole="button"
                accessibilityLabel={`${t('runway_hero_title')}. ${money(state.todaySafeToSpend)} ${t('runway_today_label')}. ${state.daysLeft} ${daysLabel}.`}
                testID="runway-widget-active"
            >
                <View style={styles.header}>
                    <Timer size={18} color={COLORS.emerald} />
                    {/* Flagship hero copy: the card is the dashboard's one
                        number now, so it says what the number IS. The pill,
                        the /runway screen and the setup sheet keep the
                        action-shaped runway_widget_title. */}
                    <Text style={styles.title}>{t('runway_hero_title')}</Text>
                    {state.runway.reason ? (
                        <Text style={styles.reason} numberOfLines={1} translate={false}>
                            {state.runway.reason}
                        </Text>
                    ) : null}
                </View>

                {pendingTopup ? (
                    <View style={styles.topup} testID="runway-topup-prompt">
                        <View style={styles.topupTextWrap}>
                            <Text style={styles.topupTitle}>
                                {fillTemplate(t('runway_topup_title'), {
                                    amount: money(Math.abs(Number(pendingTopup.amount))),
                                })}
                            </Text>
                            <Text style={styles.topupBody}>{t('runway_topup_body')}</Text>
                        </View>
                        <View style={styles.topupActions}>
                            <Pressable
                                style={styles.topupAccept}
                                onPress={() => { void runway.acceptTopup(pendingTopup); }}
                            >
                                <Text style={styles.topupAcceptText}>{t('runway_topup_accept')}</Text>
                            </Pressable>
                            <Pressable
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

                <View style={styles.mainRow}>
                    <View style={styles.numberWrap}>
                        <Text style={styles.bigNumber}>{money(state.todaySafeToSpend)}</Text>
                        <Text style={styles.todayLabel}>{t('runway_today_label')}</Text>
                        <Text style={styles.remaining}>
                            {`${money(state.remaining)} ${t('runway_remaining_label')}`}
                        </Text>
                    </View>
                    <ScoreRing
                        score={ringPct}
                        color={ringColor(state)}
                        size={92}
                        strokeWidth={8}
                        caption={`${state.daysLeft} ${daysLabel}`}
                        accessibilityLabel={fillTemplate(t('runway_day_of'), {
                            day: state.dayIndex,
                            total: state.totalDays,
                        })}
                    />
                </View>

                <Text style={styles.remaining}>
                    {fillTemplate(t('runway_reserved_line'), { amount: money(state.reservedForBills), days: String(state.daysLeft) })}
                </Text>
                <Text style={[styles.pace, state.pace === 'behind' && styles.paceWarn]}>{paceLine}</Text>
            </Pressable>

            <RunwaySetupSheet
                visible={setupOpen}
                onClose={() => setSetupOpen(false)}
                onSubmit={handleCreate}
            />
            <RunwayFinaleModal finale={finale} onDismiss={runway.dismissFinale} onStartAnother={openSetup} />
        </>
    );
}

const styles = StyleSheet.create({
    card: {
        marginHorizontal: 20,
        marginBottom: 20,
        padding: 16,
        borderRadius: 16,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    reason: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        flexShrink: 1,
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
        paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: COLORS.emerald,
    },
    ctaText: {
        color: '#000000',
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    mainRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        marginTop: 14,
    },
    numberWrap: {
        flexShrink: 1,
    },
    bigNumber: {
        color: COLORS.text,
        fontSize: 38,
        fontFamily: 'Inter_700Bold',
    },
    todayLabel: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        marginTop: -2,
    },
    remaining: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
    },
    pace: {
        color: COLORS.emerald,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_600SemiBold',
        marginTop: 14,
    },
    paceWarn: {
        color: COLORS.amber,
    },
    topup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 12,
        padding: 12,
        borderRadius: 12,
        backgroundColor: COLORS.surfaceAlt,
    },
    topupTextWrap: {
        flex: 1,
    },
    topupTitle: {
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    topupBody: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    topupActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    topupAccept: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: COLORS.emerald,
    },
    topupAcceptText: {
        color: '#000000',
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
    },
});
