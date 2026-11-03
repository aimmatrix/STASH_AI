// components/RunwayDetailSheet.tsx — the bottom sheet behind the runway
// screen's rows.
//
// 'breakdown' (Money left): how the figure adds up, one line per step, then the
// daily amount it spreads to. The bills line opens the money plan, where the
// funding dates and rent instalments are edited.
// 'topups' (Money in): every top-up with its date.
// 'history' (Past runways): finished runways. Pro only — the screen opens the
// paywall instead of this sheet for everyone else, so this sheet never stacks a
// paywall over itself.
//
// Opened by a tap, never automatically, so a plain transparent <Modal> is fine
// here (components/ScreenOverlay.tsx is for auto-presented prompts).

import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
// 'Set aside for bills' and 'Spent so far' are generic sources already
// translated app-wide: one translation per English source.
import { translateUiString } from '../lib/i18n/translationStore';
import { fillTemplate, normalizeTopups, type RunwayRecord, type RunwayState } from '../lib/runway';

export type RunwayDetailMode = 'breakdown' | 'topups' | 'history';

interface Props {
    mode: RunwayDetailMode | null;
    state: RunwayState | null;
    history: RunwayRecord[];
    money: (n: number) => string;
    formatDay: (value: string) => string;
    onClose: () => void;
    onEditBills: () => void;
}

const COLORS = {
    surface: '#1F2937',
    inset: '#111827',
    line: '#374151',
    strongLine: '#4B5563',
    text: '#F9FAFB',
    textSoft: '#D1D5DB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    emeraldText: '#34D399',
    onEmerald: '#052E21',
    danger: '#F87171',
};

export default function RunwayDetailSheet({ mode, state, history, money, formatDay, onClose, onEditBills }: Props) {
    const { t } = useTranslation();
    const visible = mode !== null && state !== null;

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel={t('runway_sheet_close')}>
                {/* Swallow taps inside the sheet so they don't dismiss it. */}
                <Pressable style={styles.sheet} onPress={() => { }} accessible={false}>
                    <View style={styles.grabber} />
                    <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
                        {state && mode === 'breakdown' ? (
                            <Breakdown state={state} money={money} formatDay={formatDay} onEditBills={onEditBills} />
                        ) : null}
                        {state && mode === 'topups' ? (
                            <>
                                <Text style={styles.title}>{t('runway_row_money_in')}</Text>
                                {normalizeTopups(state.runway.topups).length === 0 ? (
                                    <Text style={styles.muted}>{t('runway_detail_no_topups')}</Text>
                                ) : (
                                    normalizeTopups(state.runway.topups).map((topup, i) => (
                                        <View key={`${topup.date}-${i}`} style={[styles.line, i > 0 && styles.lineDivider]}>
                                            <Text style={styles.lineLabel} translate={false}>{formatDay(topup.date)}</Text>
                                            <Text style={[styles.lineValue, styles.positive]} translate={false}>{`+${money(topup.amount)}`}</Text>
                                        </View>
                                    ))
                                )}
                            </>
                        ) : null}
                        {mode === 'history' ? (
                            <>
                                <Text style={styles.title}>{t('runway_history_title')}</Text>
                                {history.length === 0 ? (
                                    <Text style={styles.muted}>{t('runway_history_empty')}</Text>
                                ) : (
                                    history.map((row, i) => (
                                        <View key={row.id} style={[styles.line, i > 0 && styles.lineDivider]}>
                                            <Text style={styles.lineLabel} translate={false}>
                                                {`${formatDay(row.start_date)} → ${formatDay(row.end_date)}`}
                                            </Text>
                                            <Text
                                                style={[styles.lineValue, row.outcome === 'ran_out' && styles.negative]}
                                                translate={false}
                                            >
                                                {formatMoneyAnyCurrency(Number(row.starting_amount), row.currency)}
                                            </Text>
                                        </View>
                                    ))
                                )}
                            </>
                        ) : null}
                    </ScrollView>
                    <Pressable style={styles.closeBtn} onPress={onClose} accessibilityRole="button">
                        <Text style={styles.closeText}>{t('runway_sheet_close')}</Text>
                    </Pressable>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

function Breakdown({
    state,
    money,
    formatDay,
    onEditBills,
}: {
    state: RunwayState;
    money: (n: number) => string;
    formatDay: (value: string) => string;
    onEditBills: () => void;
}) {
    const { t } = useTranslation();
    const started = Number(state.runway.starting_amount) || 0;
    // available − starting, not the raw top-up list: a top-up dated later in the
    // stretch hasn't landed yet, and the lines below must add up to Money left.
    const moneyIn = Math.max(0, state.available - started);
    const left = state.spendableRemaining;
    const summary = state.daysLeft <= 1
        ? fillTemplate(t('runway_breakdown_summary_one'), { daily: money(state.dailyAllowance) })
        : fillTemplate(t('runway_breakdown_summary'), { days: state.daysLeft, daily: money(state.dailyAllowance) });

    return (
        <>
            <Text style={styles.kicker}>{t('runway_row_money_left')}</Text>
            <Text style={[styles.bigValue, left < 0 && styles.negative]} translate={false}>{money(left)}</Text>

            <View style={styles.lines}>
                <View style={styles.line}>
                    <View style={styles.lineLabelWrap}>
                        <Text style={[styles.lineLabel, styles.lineLabelStacked]}>{t('runway_breakdown_started')}</Text>
                        <Text style={styles.lineSub} translate={false}>{formatDay(state.runway.start_date)}</Text>
                    </View>
                    <Text style={styles.lineValue} translate={false}>{money(started)}</Text>
                </View>
                {moneyIn > 0 ? (
                    <View style={[styles.line, styles.lineDivider]}>
                        <Text style={styles.lineLabel}>{t('runway_row_money_in')}</Text>
                        <Text style={[styles.lineValue, styles.positive]} translate={false}>{`+${money(moneyIn)}`}</Text>
                    </View>
                ) : null}
                <Pressable style={[styles.line, styles.lineDivider]} onPress={onEditBills} accessibilityRole="button">
                    <Text style={styles.lineLabel} translate={false}>{translateUiString('Set aside for bills')}</Text>
                    <Text style={styles.lineValue} translate={false}>{`−${money(state.reservedForBills)}`}</Text>
                    <ChevronRight size={16} color={COLORS.textMuted} />
                </Pressable>
                <View style={[styles.line, styles.lineDivider]}>
                    <Text style={styles.lineLabel} translate={false}>{translateUiString('Spent so far')}</Text>
                    <Text style={styles.lineValue} translate={false}>{`−${money(state.spent)}`}</Text>
                </View>
                <View style={[styles.line, styles.totalLine]}>
                    <Text style={[styles.lineLabel, styles.totalText]}>{t('runway_row_money_left')}</Text>
                    <Text style={[styles.lineValue, styles.totalText, left < 0 && styles.negative]} translate={false}>{money(left)}</Text>
                </View>
            </View>

            <View style={styles.summary}>
                <Text style={styles.summaryText}>{summary}</Text>
                {state.assumedUnloggedSpend > 0 ? (
                    <Text style={styles.summaryNote}>
                        {fillTemplate(t('runway_breakdown_unlogged'), { amount: money(state.assumedUnloggedSpend) })}
                    </Text>
                ) : null}
            </View>
        </>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    sheet: {
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 34,
        maxHeight: '85%',
    },
    grabber: {
        alignSelf: 'center',
        width: 40,
        height: 5,
        borderRadius: 3,
        backgroundColor: COLORS.strongLine,
    },
    // flexShrink (not flex:1) so the sheet still hugs short content.
    body: {
        flexShrink: 1,
    },
    bodyContent: {
        paddingTop: 20,
        paddingBottom: 8,
    },
    title: {
        color: COLORS.text,
        fontSize: 20,
        fontFamily: 'Inter_700Bold',
        marginBottom: 12,
    },
    kicker: {
        color: COLORS.textMuted,
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
    },
    bigValue: {
        color: COLORS.text,
        fontSize: 40,
        lineHeight: 48,
        fontFamily: 'Inter_700Bold',
        fontVariant: ['tabular-nums'],
        marginTop: 2,
    },
    muted: {
        color: COLORS.textMuted,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    lines: {
        marginTop: 20,
    },
    line: {
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    lineDivider: {
        borderTopWidth: 1,
        borderTopColor: COLORS.line,
    },
    lineLabelWrap: {
        flex: 1,
    },
    lineLabel: {
        flex: 1,
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
    },
    // Inside the stacked label+date column: flex:1 would stretch it and push
    // the date (and the row's value) down.
    lineLabelStacked: {
        flex: 0,
    },
    lineSub: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    lineValue: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
        fontVariant: ['tabular-nums'],
    },
    totalLine: {
        minHeight: 56,
        borderTopWidth: 2,
        borderTopColor: COLORS.strongLine,
    },
    totalText: {
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    positive: {
        color: COLORS.emeraldText,
    },
    negative: {
        color: COLORS.danger,
    },
    summary: {
        marginTop: 12,
        padding: 16,
        borderRadius: 14,
        backgroundColor: COLORS.inset,
        gap: 6,
    },
    summaryText: {
        color: COLORS.textSoft,
        fontSize: 15,
        lineHeight: 22,
        fontFamily: 'Inter_400Regular',
    },
    summaryNote: {
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    closeBtn: {
        marginTop: 16,
        height: 56,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.emerald,
    },
    closeText: {
        color: COLORS.onEmerald,
        fontSize: 17,
        fontFamily: 'Inter_600SemiBold',
    },
});
