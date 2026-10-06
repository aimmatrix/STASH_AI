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
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { currencyMinorUnitFactor, formatMoney, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount, isolateName } from '../lib/currencyBidi';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { fillPlanTokens, planDayLabel } from '../lib/planCopy';
import { requestPlanDaySheet } from '../lib/planDaySheetEvents';
import { displayBreakdown, type BreakdownPlanRow, type SafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import type { WeeklySafeToSpend } from '../lib/weeklySafeToSpend';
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
    /** Plans can be made for this user (a payday, no runway, a daily number): shows the
     *  quiet "Plan a bigger day" link. Omit/false hides it. */
    plansSupported?: boolean;
    /** The hero headlines the week: shown first (allowance, spent, left, the daily average),
     *  with the daily breakdown below it as "how today's amount adds up". */
    weekly?: WeeklySafeToSpend | null;
}

/** A row label in the user's language, with a single goal's name filled in. */
function rowLabel(label: string, goalName: string | null | undefined): string {
    const template = translateUiString(label);
    return goalName ? fillTokens(template, { '{goal}': isolateName(goalName) }) : template;
}

/** The plan row's label in the user's language, its {label} / {day} / {count} filled in. */
function planRowLabel(plan: BreakdownPlanRow): string {
    // One pass (fillPlanTokens): a label the user typed as "{day}" stays literal.
    return fillPlanTokens(translateUiString(plan.label), {
        '{label}': plan.planLabel ? isolateName(plan.planLabel) : '',
        '{day}': plan.planDate ? planDayLabel(plan.planDate, new Date()) : '',
        '{count}': String(plan.planCount),
    });
}

export function SafeToSpendWhySheet({ visible, onClose, breakdown, currencyCode, plansSupported = false, weekly = null }: Props) {
    const cc = currencyCode as CurrencyCode;
    // At the largest accessibility text sizes a label and its amount can't share a line (the label
    // was squeezed to a few letters per line), so each row stacks: label above amount. And the
    // sheet is never taller than the screen: it scrolls instead of running under the status bar.
    const { fontScale } = useWindowDimensions();
    const stacked = fontScale > 1.5;
    const rowStyle = [styles.row, stacked && styles.rowStacked];
    const money = (n: number) => formatIsolatedAmount('', formatMoney(n, cc));
    // Rows and total rounded together so the printed lines add up to the minor unit.
    const shown = breakdown ? displayBreakdown(breakdown, currencyMinorUnitFactor(cc)) : null;
    const perDay = (n: number) => translateUiString('{amount}/day').replace('{amount}', money(n));
    // A big day moves money BETWEEN days after the spread: its one row is per-day and signed.
    const signedPerDay = (n: number) => translateUiString('{amount}/day').replace(
        '{amount}', formatIsolatedAmount('', `${n > 0 ? '+' : ''}${formatMoney(n, cc)}`));
    const plan = shown?.plan && breakdown?.basis !== 'stretch' ? shown.plan : null;
    // The week block: three rows that add up, then the average a day it works out to.
    const week = weekly && !weekly.noAllowance ? weekly : null;
    const weekAverage = week && week.left > 0
        ? (week.daysLeft <= 1 ? null : (week.endsAtPayday
            ? translateUiString('About {amount} a day until payday')
            : translateUiString('About {amount} a day until Sunday')).replace('{amount}', money(week.perDay)))
        : null;

    // The sheet renders nothing without a breakdown. If the data disappears while
    // it is open (a stale/logged-out snapshot, a runway taking over), ask the
    // parent to close it now — otherwise its `visible` flag stays true and the
    // sheet re-pops the moment a breakdown returns. Belt and braces with the
    // dashboard's own effect; harmless when the parent already closed it.
    useEffect(() => {
        if (visible && !breakdown) onClose();
    }, [visible, breakdown, onClose]);

    return (
        <ScreenOverlay visible={visible && !!breakdown} onRequestClose={onClose} animationType="fade" style={styles.dim} testID="sts-why-sheet">
            {/* The scrim above the sheet closes it. The sheet is a SIBLING, not a child of the scrim:
                a ScrollView inside a Pressable would not scroll, and at the largest text sizes
                this sheet has to. */}
            <Pressable
                style={styles.backdrop}
                onPress={onClose}
                testID="sts-why-backdrop"
                accessibilityLabel="Close"
            />
            <View style={styles.sheet}>
                {breakdown ? (
                    <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} bounces={false}>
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

                        {week ? (
                            <View style={styles.rows} testID="sts-why-week">
                                <View style={rowStyle}>
                                    <Text style={styles.rowLabel}>Allowance this week</Text>
                                    <Text translate={false} style={styles.rowAmount}>{money(week.total)}</Text>
                                </View>
                                <View style={rowStyle}>
                                    <Text style={styles.rowLabel}>Spent so far</Text>
                                    <Text translate={false} style={styles.rowAmount}>{money(-week.spent)}</Text>
                                </View>
                                <View style={[rowStyle, styles.rowTop]}>
                                    <Text style={styles.rowLabel}>Left this week</Text>
                                    <Text translate={false} style={styles.rowAmountStrong}>{money(week.left)}</Text>
                                </View>
                                {weekAverage ? <Text translate={false} style={styles.weekAverage}>{weekAverage}</Text> : null}
                                <Text style={styles.sectionHeading}>How today's amount adds up</Text>
                            </View>
                        ) : null}

                        <View style={week ? styles.rowsAfterWeek : styles.rows}>
                            {(shown?.rows ?? []).map(row => (
                                <View key={row.key} style={rowStyle}>
                                    <Text translate={false} style={styles.rowLabel} numberOfLines={3}>
                                        {rowLabel(row.label, row.goalName)}
                                    </Text>
                                    <Text translate={false} style={styles.rowAmount}>{money(row.amount)}</Text>
                                </View>
                            ))}
                            <View style={[rowStyle, styles.rowTop]}>
                                <Text style={styles.rowLabel}>Available to spread</Text>
                                <Text translate={false} style={styles.rowAmount}>{money(Math.max(0, shown?.pool ?? 0))}</Text>
                            </View>
                            <View style={rowStyle}>
                                <Text translate={false} style={styles.rowLabel}>
                                    {breakdown.days === 1
                                        ? translateUiString('÷ 1 day')
                                        : translateUiString('÷ {days} days').replace('{days}', String(breakdown.days))}
                                </Text>
                                <Text translate={false} style={styles.rowAmount}>
                                    {perDay(breakdown.basis === 'stretch'
                                        ? breakdown.perDayBeforeHold
                                        // With a plan, ÷ days prints the plan-less figure, then the plan row, then
                                        // the daily amount: every printed line adds up.
                                        : plan && shown?.perDayBeforePlan != null ? shown.perDayBeforePlan : breakdown.perDay)}
                                </Text>
                            </View>
                            {plan ? (
                                <View style={rowStyle}>
                                    <Text translate={false} style={styles.rowLabel} numberOfLines={3} testID="sts-why-plan-label">
                                        {planRowLabel(plan)}
                                    </Text>
                                    <Text translate={false} style={styles.rowAmount} testID="sts-why-plan-amount">
                                        {signedPerDay(plan.amount)}
                                    </Text>
                                </View>
                            ) : null}
                            {breakdown.basis === 'stretch' && breakdown.perDayHold > 0 ? (
                                <>
                                    <View style={rowStyle}>
                                        <Text style={styles.rowLabel}>Held for your goals</Text>
                                        <Text translate={false} style={styles.rowAmount}>{perDay(-breakdown.perDayHold)}</Text>
                                    </View>
                                    <View style={[rowStyle, styles.rowTop]}>
                                        <Text style={styles.rowLabel}>Your daily amount</Text>
                                        <Text translate={false} style={styles.rowAmountStrong}>{perDay(breakdown.perDay)}</Text>
                                    </View>
                                </>
                            ) : (
                                <View style={[rowStyle, styles.rowTop]}>
                                    <Text style={styles.rowLabel}>Your daily amount</Text>
                                    <Text translate={false} style={styles.rowAmountStrong}>
                                        {perDay(plan && shown?.perDay != null ? shown.perDay : breakdown.perDay)}
                                    </Text>
                                </View>
                            )}
                        </View>

                        {breakdown.tomorrow != null && breakdown.tomorrow > 0 ? (
                            <Text translate={false} style={styles.tomorrow}>
                                {translateUiString('From tomorrow: {amount}/day').replace('{amount}', money(breakdown.tomorrow))}
                            </Text>
                        ) : null}

                        {plansSupported ? (
                            <Pressable
                                onPress={() => { onClose(); requestPlanDaySheet({ source: 'manual' }); }}
                                style={styles.planLink}
                                testID="sts-why-plan-link"
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Plan a bigger day')}
                            >
                                <Text style={styles.planLinkText}>Plan a bigger day</Text>
                            </Pressable>
                        ) : null}

                        <Pressable onPress={onClose} style={[styles.closeBtn, plansSupported && styles.closeBtnAfterLink]} testID="sts-why-close" accessibilityRole="button">
                            <Text style={styles.closeText}>Close</Text>
                        </Pressable>
                    </ScrollView>
                ) : null}
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    // The dim covers the whole overlay (behind the sheet's rounded corners too).
    dim: { backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    backdrop: { flex: 1 },
    sheet: {
        backgroundColor: COLORS.panel,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 20,
        paddingBottom: 32,
        // Never taller than the area the overlay covers (the status bar and header stay clear);
        // the content scrolls inside. No effect while it all fits.
        maxHeight: '100%',
    },
    // flexGrow 0: the scroller is exactly as tall as its content up to the sheet's maxHeight.
    scroll: { flexGrow: 0 },
    title: { color: COLORS.text, fontSize: 20, fontFamily: 'Inter_700Bold' },
    note: { color: COLORS.sky, fontSize: 13, fontFamily: 'Inter_500Medium', marginTop: 6 },
    noteWarn: { color: COLORS.amber, fontSize: 13, fontFamily: 'Inter_500Medium', marginTop: 6 },
    rows: { marginTop: 16 },
    rowsAfterWeek: { marginTop: 0 },
    weekAverage: { color: COLORS.muted, fontSize: 13, fontFamily: 'Inter_500Medium', marginTop: 6 },
    sectionHeading: { color: COLORS.text, fontSize: 15, fontFamily: 'Inter_700Bold', marginTop: 22, marginBottom: 4 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 40,
    },
    rowStacked: { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 2, paddingVertical: 6 },
    rowTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.hairline, marginTop: 4, paddingTop: 4 },
    rowLabel: { flexShrink: 1, color: COLORS.muted, fontSize: 14, fontFamily: 'Inter_400Regular' },
    rowAmount: { color: COLORS.text, fontSize: 15, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    rowAmountStrong: { color: COLORS.emerald, fontSize: 18, fontFamily: 'Inter_700Bold', letterSpacing: -0.2 },
    tomorrow: { color: COLORS.sky, fontSize: 13, fontFamily: 'Inter_500Medium', textAlign: 'center', marginTop: 12 },
    planLink: { marginTop: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    planLinkText: { color: COLORS.emerald, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
    closeBtn: { marginTop: 16, paddingVertical: 12, alignItems: 'center' },
    closeBtnAfterLink: { marginTop: 4 },
    closeText: { color: COLORS.muted, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
});
