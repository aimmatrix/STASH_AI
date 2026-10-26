// components/onboarding/plan/ui/PlanShape.tsx
//
// The vNext plan's one picture: a money bar (what you have, split into money
// kept outside the plan, bills and what is left to spend) with a legend that
// says every segment in words.
//
// Rules it exists to hold:
//  · Colour is never the only signal. Every segment that has an amount gets a
//    text row in the legend, and the whole picture is one accessible element
//    whose label reads those rows in order.
//  · Proportions are honest: widths are shares of the money you have now. A
//    shortfall draws no negative bar; it says "Short by" in words.
//  · The ledger: green fills only the segment that is free to spend, amber is
//    bills, slate is money kept outside the plan.
//  · Nothing is drawn for nothing: a bills total of 0 (the person said nothing
//    is due) has no amber segment and no "Bills £0" legend row. The screen's own
//    note ("You said nothing is due") says it; an amber dot and a zero would only
//    be noise. The bar is still "known" with 0 bills, so what remains still reads
//    "Left to spend", not "Before bills".
//  · Motion is a settle, not a show: each segment grows over BAR_MS, staggered,
//    so the whole bar is done well inside the reveal's 420 ms budget. Reduce
//    Motion draws the final state. Size only; nothing here wraps a TextInput.

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { accent, surface, text as textToken } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { AMBER_LINE, AMBER_TEXT } from './Alert';
import { formatMoney, tf } from './format';
import { BAR_MS, EASE, STAGGER_MS } from './motion';
import { useIsRtl } from './useIsRtl';
import { useReducedMotion } from './useReducedMotion';

/** Slate for money kept outside the plan: present, but not for spending. */
export const KEPT_COLOR = 'rgba(148,163,184,0.45)';
/** The legend repeats amounts the screen already states: readable at 1.4×, never crowding the number. */
const LEGEND_MAX_FONT_MULTIPLIER = 1.4;
/**
 * When the first segment starts growing, so the last one (two staggers later,
 * BAR_MS long) lands at 80 + 2 × 60 + 220 = 420 ms.
 */
export const BAR_START_MS = 80;

export interface PlanShapeProps {
    /** Money available now (may be negative); null before it is entered. */
    balance?: number | null;
    reserve?: number;
    /** Counted bills; omit before the bills step. */
    bills?: number | null;
    currencySymbol?: string;
    language?: string;
    /** Play the grow when values appear or change (off for static copies further down a screen). */
    animate?: boolean;
    testID?: string;
}

interface Shares { kept: number; bills: number; left: number }

function sharesOf(balance: number, reserve: number, bills: number): Shares {
    if (!(balance > 0)) return { kept: 0, bills: 0, left: 0 };
    const kept = Math.min(reserve, balance);
    const billShare = Math.min(bills, Math.max(0, balance - kept));
    const left = Math.max(0, balance - kept - billShare);
    return { kept: kept / balance, bills: billShare / balance, left: left / balance };
}

/** One bar segment whose width grows to its share; `order` staggers it behind the one before. */
function Segment({ share, color, animate, order = 0, testID }: { share: number; color: string; animate: boolean; order?: number; testID?: string }) {
    const reduced = useReducedMotion();
    const width = useSharedValue(animate && !reduced ? 0 : share);
    useEffect(() => {
        if (!animate || reduced) { width.value = share; return; }
        width.value = withDelay(BAR_START_MS + order * STAGGER_MS, withTiming(share, { duration: BAR_MS, easing: EASE }));
    }, [share, animate, reduced, order, width]);
    const style = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, width.value)) * 100}%` }));
    return <Animated.View testID={testID} style={[styles.segment, { backgroundColor: color }, style]} />;
}

export function PlanShape({
    balance = null,
    reserve = 0,
    bills = null,
    currencySymbol = '£',
    language,
    animate = true,
    testID,
}: PlanShapeProps) {
    const money = (n: number) => formatMoney(n, currencySymbol, language);
    // The app does not force-mirror, so the picture mirrors itself in Arabic: the bar and its
    // legend start on the right, each swatch before (to the right of) its label.
    const isRtl = useIsRtl();
    const known = balance !== null && Number.isFinite(balance);
    const billsKnown = bills !== null && bills !== undefined;
    // A segment and a legend row exist only for money that is actually set aside for bills.
    const showBills = billsKnown && bills > 0;
    const shares = known ? sharesOf(balance, reserve, billsKnown ? bills : 0) : { kept: 0, bills: 0, left: 0 };
    const short = known ? Math.max(0, reserve + (billsKnown ? bills : 0) - balance) : 0;
    const leftAmount = known ? Math.max(0, balance - reserve - (billsKnown ? bills : 0)) : 0;

    const rows: { key: string; color: string; label: string; outline?: boolean }[] = [];
    if (known && reserve > 0) rows.push({ key: 'kept', color: KEPT_COLOR, label: tf('Kept outside {amount}', { '{amount}': money(reserve) }) });
    if (known && showBills) rows.push({ key: 'bills', color: AMBER_LINE, label: tf('Bills {amount}', { '{amount}': money(bills) }) });
    if (known && short > 0) {
        rows.push({ key: 'short', color: AMBER_TEXT, outline: true, label: tf('Short by {amount}', { '{amount}': money(short) }) });
    } else if (known && billsKnown) {
        rows.push({ key: 'left', color: accent.base, label: tf('Left to spend {amount}', { '{amount}': money(leftAmount) }) });
    } else if (known && reserve > 0) {
        // Bills not asked yet: what remains is only "before bills", not spendable.
        rows.push({ key: 'left', color: accent.base, label: tf('Before bills {amount}', { '{amount}': money(leftAmount) }) });
    } else if (known) {
        rows.push({ key: 'available', color: accent.base, label: tf('Available now {amount}', { '{amount}': money(balance) }) });
    }
    const a11y = rows.map((row) => row.label).join('. ');

    return (
        <View style={styles.root} accessible accessibilityRole="image" accessibilityLabel={a11y || undefined} testID={testID}>
            <View style={[styles.bar, isRtl && styles.reverse, known && balance <= 0 && styles.barEmpty]}>
                {known && balance > 0 ? (
                    <>
                        <Segment share={shares.kept} color={KEPT_COLOR} animate={animate} order={0} testID="plan-shape-kept" />
                        {showBills ? <Segment share={shares.bills} color={AMBER_LINE} animate={animate} order={1} testID="plan-shape-bills" /> : null}
                        <Segment share={shares.left} color={accent.base} animate={animate} order={showBills ? 2 : 1} testID="plan-shape-left" />
                    </>
                ) : null}
            </View>
            {rows.length > 0 ? (
                <View style={[styles.legend, isRtl && styles.reverse]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    {rows.map((row) => (
                        <View key={row.key} style={[styles.legendRow, isRtl && styles.reverse]}>
                            <View style={[styles.swatch, row.outline ? { borderColor: row.color, borderWidth: 1.5 } : { backgroundColor: row.color }]} />
                            <Text translate={false} maxFontSizeMultiplier={LEGEND_MAX_FONT_MULTIPLIER} style={[styles.legendText, row.key === 'short' && styles.legendShort]}>{row.label}</Text>
                        </View>
                    ))}
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 12 },
    bar: {
        flexDirection: 'row',
        height: 14,
        borderRadius: 7,
        overflow: 'hidden',
        backgroundColor: surface.track,
        gap: 2,
    },
    barEmpty: { borderWidth: 1, borderColor: AMBER_LINE, backgroundColor: 'transparent' },
    segment: { height: '100%', borderRadius: 3 },
    // Side by side under the bar, wrapping only when the text is too big to fit.
    legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 },
    reverse: { flexDirection: 'row-reverse' },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    swatch: { width: 10, height: 10, borderRadius: 3 },
    // No fixed lineHeight: it keeps scaling past the capped font and drops the swatch below its label.
    legendText: { fontSize: 14, color: textToken.primary, flexShrink: 1 },
    legendShort: { color: AMBER_TEXT, fontWeight: '600' },
});

export default PlanShape;
