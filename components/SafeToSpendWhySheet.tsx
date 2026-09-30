// components/SafeToSpendWhySheet.tsx
//
// "Why this number": the lines that add up to today's daily allowance
// (audit B6, 2026-09-29). Read-only, one quiet button. Every figure comes from
// buildSafeToSpendBreakdown (lib/safeToSpendBreakdown.ts), which is unit-tested
// to reconcile to the ring's `dailyAllowance` — nothing is computed here.
//
// In-tree via ScreenOverlay, like BankNameSheet: the dashboard renders it as a
// direct child of the screen root, after the scroll content (an overlay nested
// in the hero would be boxed into it). User-tapped, but the overlay costs
// nothing and can never be orphaned as a native window.

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { currencyMinorUnitFactor, formatMoney, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount, isolateName } from '../lib/currencyBidi';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { displayBreakdown, type SafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

const COLORS = {
    panel: '#101b2a',
    border: 'rgba(16,185,129,0.22)',
    text: '#F9FAFB',
    muted: '#9CA3AF',
    hairline: '#374151',
    emerald: '#10b981',
    sky: '#38BDF8',
    amber: '#F59E0B',
};

interface Props {
    visible: boolean;
    onClose: () => void;
    breakdown: SafeToSpendBreakdown | null;
    currencyCode: string;
}

/** A row label in the user's language, with a single goal's name filled in. */
function rowLabel(label: string, goalName: string | null | undefined): string {
    const template = translateUiString(label);
    return goalName ? fillTokens(template, { '{goal}': isolateName(goalName) }) : template;
}

export function SafeToSpendWhySheet({ visible, onClose, breakdown, currencyCode }: Props) {
    const cc = currencyCode as CurrencyCode;
    const money = (n: number) => formatIsolatedAmount('', formatMoney(n, cc));
    // Rows and total rounded together so the printed lines add up to the minor unit.
    const shown = breakdown ? displayBreakdown(breakdown, currencyMinorUnitFactor(cc)) : null;
    const perDay = (n: number) => translateUiString('{amount}/day').replace('{amount}', money(n));

    // The sheet renders nothing without a breakdown. If the data disappears while
    // it is open (a stale/logged-out snapshot, a runway taking over), ask the
    // parent to close it now — otherwise its `visible` flag stays true and the
    // sheet re-pops the moment a breakdown returns. Belt and braces with the
    // dashboard's own effect; harmless when the parent already closed it.
    useEffect(() => {
        if (visible && !breakdown) onClose();
    }, [visible, breakdown, onClose]);

    return (
        <ScreenOverlay visible={visible && !!breakdown} onRequestClose={onClose} animationType="fade" testID="sts-why-sheet">
            <Pressable
                style={styles.overlay}
                onPress={onClose}
                testID="sts-why-backdrop"
                accessibilityLabel="Close"
            >
                {/* Swallow taps inside the sheet so they don't dismiss it. */}
                <Pressable style={styles.sheet} onPress={() => { }} accessible={false}>
                    {breakdown ? (
                        <>
                            <Text style={styles.title}>Why this number</Text>
                            {breakdown.basis === 'cash' ? (
                                <Text style={styles.note}>Limited by the cash in your accounts</Text>
                            ) : null}
                            {breakdown.pacing === 'no_logging' ? (
                                <Text translate={false} style={styles.note} testID="sts-why-pacing">
                                    {translateUiString("You haven't logged spending this cycle, so we're assuming your usual pace")}
                                </Text>
                            ) : null}
                            {breakdown.overBudget > 0 ? (
                                <Text translate={false} style={styles.noteWarn} testID="sts-why-over-budget">
                                    {translateUiString("You're {amount} over budget this cycle")
                                        .replace('{amount}', money(breakdown.overBudget))}
                                </Text>
                            ) : null}

                            <View style={styles.rows}>
                                {(shown?.rows ?? []).map(row => (
                                    <View key={row.key} style={styles.row}>
                                        <Text translate={false} style={styles.rowLabel} numberOfLines={3}>
                                            {rowLabel(row.label, row.goalName)}
                                        </Text>
                                        <Text translate={false} style={styles.rowAmount}>{money(row.amount)}</Text>
                                    </View>
                                ))}
                                <View style={[styles.row, styles.rowTop]}>
                                    <Text style={styles.rowLabel}>Available to spread</Text>
                                    <Text translate={false} style={styles.rowAmount}>{money(Math.max(0, shown?.pool ?? 0))}</Text>
                                </View>
                                <View style={styles.row}>
                                    <Text translate={false} style={styles.rowLabel}>
                                        {breakdown.days === 1
                                            ? translateUiString('÷ 1 day')
                                            : translateUiString('÷ {days} days').replace('{days}', String(breakdown.days))}
                                    </Text>
                                    <Text translate={false} style={styles.rowAmount}>
                                        {perDay(breakdown.basis === 'stretch' ? breakdown.perDayBeforeHold : breakdown.perDay)}
                                    </Text>
                                </View>
                                {breakdown.basis === 'stretch' && breakdown.perDayHold > 0 ? (
                                    <>
                                        <View style={styles.row}>
                                            <Text style={styles.rowLabel}>Held for your goals</Text>
                                            <Text translate={false} style={styles.rowAmount}>{perDay(-breakdown.perDayHold)}</Text>
                                        </View>
                                        <View style={[styles.row, styles.rowTop]}>
                                            <Text style={styles.rowLabel}>Your daily amount</Text>
                                            <Text translate={false} style={styles.rowAmountStrong}>{perDay(breakdown.perDay)}</Text>
                                        </View>
                                    </>
                                ) : (
                                    <View style={[styles.row, styles.rowTop]}>
                                        <Text style={styles.rowLabel}>Your daily amount</Text>
                                        <Text translate={false} style={styles.rowAmountStrong}>{perDay(breakdown.perDay)}</Text>
                                    </View>
                                )}
                            </View>

                            {breakdown.tomorrow != null && breakdown.tomorrow > 0 ? (
                                <Text translate={false} style={styles.tomorrow}>
                                    {translateUiString('From tomorrow: {amount}/day').replace('{amount}', money(breakdown.tomorrow))}
                                </Text>
                            ) : null}

                            <Pressable onPress={onClose} style={styles.closeBtn} testID="sts-why-close" accessibilityRole="button">
                                <Text style={styles.closeText}>Close</Text>
                            </Pressable>
                        </>
                    ) : null}
                </Pressable>
            </Pressable>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: COLORS.panel,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 20,
        paddingBottom: 32,
    },
    title: { color: COLORS.text, fontSize: 20, fontFamily: 'Inter_700Bold' },
    note: { color: COLORS.sky, fontSize: 13, fontFamily: 'Inter_500Medium', marginTop: 6 },
    noteWarn: { color: COLORS.amber, fontSize: 13, fontFamily: 'Inter_500Medium', marginTop: 6 },
    rows: { marginTop: 16 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 40,
    },
    rowTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.hairline, marginTop: 4, paddingTop: 4 },
    rowLabel: { flexShrink: 1, color: COLORS.muted, fontSize: 14, fontFamily: 'Inter_400Regular' },
    rowAmount: { color: COLORS.text, fontSize: 15, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    rowAmountStrong: { color: COLORS.emerald, fontSize: 18, fontFamily: 'Inter_700Bold', letterSpacing: -0.2 },
    tomorrow: { color: COLORS.sky, fontSize: 13, fontFamily: 'Inter_500Medium', textAlign: 'center', marginTop: 12 },
    closeBtn: { marginTop: 16, paddingVertical: 12, alignItems: 'center' },
    closeText: { color: COLORS.muted, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
});
