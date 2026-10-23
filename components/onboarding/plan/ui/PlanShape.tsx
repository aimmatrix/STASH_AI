// components/onboarding/plan/ui/PlanShape.tsx
//
// The vNext onboarding's one recurring picture: "the plan takes shape". A money
// bar (what you have, split into money kept outside the plan, bills and what is
// left to spend) above the existing Timeline (today → the day money arrives).
//
// Rules it exists to hold:
//  · Colour is never the only signal. Every segment that has an amount gets a
//    text row in the legend, and the whole picture is one accessible element
//    whose label reads those rows in order.
//  · Proportions are honest: widths are shares of the money you have now. A
//    shortfall draws no negative bar; it says "Short by" in words.
//  · Motion is a settle, not a show: widths ease for 220 ms when a value
//    settles, and the "forming" welcome version plays once. Reduce Motion draws
//    the final state. Opacity/size only; nothing here wraps a TextInput.

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { accent, surface, text as textToken } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { AMBER_LINE, AMBER_TEXT } from './Alert';
import { formatMoney, tf } from './format';
import { Timeline, type TimelineProps } from './Timeline';
import { useReducedMotion } from './useReducedMotion';

const SETTLE_MS = 220;
const FORM_MS = 420;
/** Slate for money kept outside the plan: present, but not for spending. */
export const KEPT_COLOR = 'rgba(148,163,184,0.45)';

export interface PlanShapeProps {
    /** 'forming' = the amount-free welcome picture; 'plan' = labelled amounts. */
    variant: 'forming' | 'plan';
    /** Money available now (may be negative); null before it is entered. */
    balance?: number | null;
    reserve?: number;
    /** Counted bills; omit before the bills step. */
    bills?: number | null;
    currencySymbol?: string;
    language?: string;
    /** The time line under the bar; omit to draw the bar alone. */
    timeline?: Pick<TimelineProps, 'startLabel' | 'endLabel' | 'hasEnd' | 'ticks' | 'amber' | 'endLabelMuted'> | null;
    /** Play the settle when values change (off for static copies further down a screen). */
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

/** One bar segment whose width settles on its target share. */
function Segment({ share, color, animate, delay = 0, testID }: { share: number; color: string; animate: boolean; delay?: number; testID?: string }) {
    const reduced = useReducedMotion();
    const width = useSharedValue(animate && !reduced ? 0 : share);
    useEffect(() => {
        if (!animate || reduced) { width.value = share; return; }
        width.value = withDelay(delay, withTiming(share, { duration: delay ? FORM_MS : SETTLE_MS, easing: Easing.out(Easing.cubic) }));
    }, [share, animate, reduced, delay, width]);
    const style = useAnimatedStyle(() => ({ width: `${Math.max(0, Math.min(1, width.value)) * 100}%` }));
    return <Animated.View testID={testID} style={[styles.segment, { backgroundColor: color }, style]} />;
}

export function PlanShape({
    variant,
    balance = null,
    reserve = 0,
    bills = null,
    currencySymbol = '£',
    language,
    timeline,
    animate = true,
    testID,
}: PlanShapeProps) {
    if (variant === 'forming') {
        // Decorative: the plan forming, with no amounts and nothing to read.
        return (
            <View style={styles.root} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
                <View style={styles.bar}>
                    <Segment share={0.16} color={KEPT_COLOR} animate={animate} delay={60} />
                    <Segment share={0.3} color={AMBER_LINE} animate={animate} delay={160} />
                    <Segment share={0.54} color={accent.base} animate={animate} delay={260} />
                </View>
                <View style={styles.formingTimeline}>
                    <Timeline startLabel="" endLabel="" hasEnd animate={animate} ticks={[0.35, 0.7]} />
                </View>
            </View>
        );
    }

    const money = (n: number) => formatMoney(n, currencySymbol, language);
    const known = balance !== null && Number.isFinite(balance);
    const billsKnown = bills !== null && bills !== undefined;
    const shares = known ? sharesOf(balance, reserve, billsKnown ? bills : 0) : { kept: 0, bills: 0, left: 0 };
    const short = known ? Math.max(0, reserve + (billsKnown ? bills : 0) - balance) : 0;
    const leftAmount = known ? Math.max(0, balance - reserve - (billsKnown ? bills : 0)) : 0;

    const rows: { key: string; color: string; label: string; outline?: boolean }[] = [];
    if (known && reserve > 0) rows.push({ key: 'kept', color: KEPT_COLOR, label: tf('Kept outside {amount}', { '{amount}': money(reserve) }) });
    if (known && billsKnown) rows.push({ key: 'bills', color: AMBER_LINE, label: tf('Bills {amount}', { '{amount}': money(bills) }) });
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
    const a11y = [...rows.map((row) => row.label), timeline?.hasEnd ? timeline.endLabel : null].filter(Boolean).join('. ');

    return (
        <View style={styles.root} accessible accessibilityRole="image" accessibilityLabel={a11y || undefined} testID={testID}>
            <View style={[styles.bar, known && balance <= 0 && styles.barEmpty]}>
                {known && balance > 0 ? (
                    <>
                        <Segment share={shares.kept} color={KEPT_COLOR} animate={animate} testID="plan-shape-kept" />
                        <Segment share={shares.bills} color={AMBER_LINE} animate={animate} testID="plan-shape-bills" />
                        <Segment share={shares.left} color={accent.base} animate={animate} testID="plan-shape-left" />
                    </>
                ) : null}
            </View>
            {rows.length > 0 ? (
                <View style={styles.legend} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    {rows.map((row) => (
                        <View key={row.key} style={styles.legendRow}>
                            <View style={[styles.swatch, row.outline ? { borderColor: row.color, borderWidth: 1.5 } : { backgroundColor: row.color }]} />
                            <Text translate={false} style={[styles.legendText, row.key === 'short' && styles.legendShort]}>{row.label}</Text>
                        </View>
                    ))}
                </View>
            ) : null}
            {timeline ? (
                <View style={styles.timeline} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    <Timeline {...timeline} animate={animate} />
                </View>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { gap: 12 },
    bar: {
        flexDirection: 'row',
        height: 12,
        borderRadius: 6,
        overflow: 'hidden',
        backgroundColor: surface.track,
        gap: 2,
    },
    barEmpty: { borderWidth: 1, borderColor: AMBER_LINE, backgroundColor: 'transparent' },
    segment: { height: '100%', borderRadius: 2 },
    // Side by side under the bar, wrapping only when the text is too big to fit.
    legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    swatch: { width: 10, height: 10, borderRadius: 3 },
    legendText: { fontSize: 14, lineHeight: 20, color: textToken.primary, flexShrink: 1 },
    legendShort: { color: AMBER_TEXT, fontWeight: '600' },
    timeline: { marginTop: 4 },
    formingTimeline: { marginTop: 10, opacity: 0.8 },
});

export default PlanShape;
