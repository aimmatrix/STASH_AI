// The expanded half of the safe-to-spend hero: WHY the number is what it is.
//
// Renders inline, INSIDE the hero card — never as a modal or a full-screen
// view. "Can't scroll" reports on this dashboard have historically been a
// transparent overlay swallowing touches (see the dashboard freeze forensics),
// so this panel deliberately occupies real layout space and nothing else.
//
// It computes nothing. Every figure comes from the GoalReserveResult produced
// by lib/goalReserve.ts, which is the single owner of the reservation maths on
// both client and server. Recomputing here would be a third divergent copy.

import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { useTranslation } from '../context/LanguageContext';
import type { GoalReserveLine, GoalReserveResult } from '../lib/goalReserve';
import type { GoalPriority } from '../lib/goalPriority';

const PRIORITY_DOT: Readonly<Record<GoalPriority, string>> = {
    high: '#EF4444',
    medium: '#F59E0B',
    low: '#64748B',
};

interface Props {
    expanded: boolean;
    reserve: GoalReserveResult;
    currencyCode: string;
    /** Today's allowance AFTER whatever was actually reserved — i.e. what
     *  deriveSafeToSpend already netted off. Rendered as "leaves you"; never
     *  re-subtracted here. */
    netAllowancePerDay: number;
    /** Whether the reservation is actually being subtracted. When false the
     *  lines below are what WOULD be held back if it were switched on. */
    applied: boolean;
    /** Flips profiles.sts_reserve_basis. Explicit action only — never fired by
     *  expanding the card. */
    onToggleApplied: (next: boolean) => void;
    /** Honour the OS reduce-motion switch: snap instead of animating. */
    reduceMotion: boolean;
}

function priorityLabelKey(p: GoalPriority) {
    return p === 'high' ? 'goal_priority_high' : p === 'medium' ? 'goal_priority_medium' : 'goal_priority_low';
}

const ReserveRow = ({
    line,
    currencyCode,
}: {
    line: GoalReserveLine;
    currencyCode: string;
}) => {
    const { t } = useTranslation();
    return (
        <View style={styles.row}>
            <View style={[styles.priorityDot, { backgroundColor: PRIORITY_DOT[line.priority] }]} />
            <View style={styles.rowText}>
                <Text style={styles.rowName} numberOfLines={1}>
                    {line.name?.trim() || t('sts_untitled_target')}
                </Text>
                <Text style={styles.rowMeta} numberOfLines={1}>
                    {`${formatMoney(line.remaining, currencyCode as CurrencyCode)} ${t('sts_remaining_across')} ${line.daysLeft} ${
                        line.daysLeft === 1 ? t('sts_day') : t('sts_days')
                    } · ${t(priorityLabelKey(line.priority))}`}
                </Text>
            </View>
            <Text style={styles.rowAmount} numberOfLines={1}>
                {`${formatMoney(line.reservedPerDay, currencyCode as CurrencyCode)}${t('sts_per_day_suffix')}`}
            </Text>
        </View>
    );
};

const SafeToSpendBreakdownImpl = ({
    expanded,
    reserve,
    currencyCode,
    netAllowancePerDay,
    applied,
    onToggleApplied,
    reduceMotion,
}: Props) => {
    const { t } = useTranslation();
    const progress = useRef(new Animated.Value(expanded ? 1 : 0)).current;
    const [contentHeight, setContentHeight] = useState(0);

    useEffect(() => {
        const anim = Animated.timing(progress, {
            toValue: expanded ? 1 : 0,
            duration: reduceMotion ? 0 : expanded ? 260 : 200,
            easing: reduceMotion ? Easing.linear : Easing.bezier(0.22, 1, 0.36, 1),
            // Height cannot be driven natively; this subtree is small and
            // memoised, so the JS-driven pass stays cheap.
            useNativeDriver: false,
        });
        anim.start();
        return () => anim.stop();
    }, [expanded, reduceMotion, progress]);

    // Deliberately stays mounted while collapsed so its height is measured
    // before the first open — unmounting made the first expand pop to full
    // size instead of stretching. Collapsed it is height 0 with overflow
    // hidden and pointerEvents 'none', so it has no touch surface at all and
    // cannot swallow a tap meant for the dashboard.

    return (
        <Animated.View
            pointerEvents={expanded ? 'auto' : 'none'}
            style={[
                styles.wrap,
                {
                    opacity: progress,
                    // Until the content has been measured, a collapsed panel is
                    // pinned to 0 so it can't occupy layout space it should not
                    // have. The inner view still lays out at its natural height
                    // inside the clip, so onLayout measures correctly from the
                    // first frame.
                    height: contentHeight
                        ? progress.interpolate({ inputRange: [0, 1], outputRange: [0, contentHeight] })
                        : (expanded ? undefined : 0),
                },
            ]}
        >
            <View
                style={styles.measure}
                onLayout={e => {
                    const h = e.nativeEvent.layout.height;
                    if (h > 0 && Math.abs(h - contentHeight) > 1) setContentHeight(h);
                }}
            >
                <Text style={styles.heading}>{t('sts_why_heading')}</Text>

                {reserve.lines.map(line => (
                    <ReserveRow key={line.goalId} line={line} currencyCode={currencyCode} />
                ))}

                {reserve.capped ? (
                    <Text style={styles.cappedNote}>
                        {`${t('sts_capped_note')} ${formatMoney(reserve.capPerDay, currencyCode as CurrencyCode)}${t('sts_per_day_suffix')}.`}
                    </Text>
                ) : null}

                <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>
                        {applied ? t('sts_total_reserved') : t('sts_would_reserve')}
                    </Text>
                    <Text style={[styles.totalAmount, applied ? null : styles.totalAmountMuted]}>
                        {`${applied ? '−' : ''}${formatMoney(reserve.appliedPerDay, currencyCode as CurrencyCode)}${t('sts_per_day_suffix')}`}
                    </Text>
                </View>
                <View style={styles.totalRow}>
                    <Text style={styles.resultLabel}>{t('sts_leaves_you')}</Text>
                    <Text style={styles.resultAmount}>
                        {`${formatMoney(Math.max(0, netAllowancePerDay), currencyCode as CurrencyCode)}${t('sts_per_day_suffix')}`}
                    </Text>
                </View>

                <Pressable
                    onPress={() => onToggleApplied(!applied)}
                    style={[styles.toggleBtn, applied ? styles.toggleBtnOff : styles.toggleBtnOn]}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityState={{ checked: applied }}
                    accessibilityLabel={applied ? t('sts_stop_reserving') : t('sts_start_reserving')}
                >
                    <Text style={[styles.toggleText, applied ? styles.toggleTextOff : styles.toggleTextOn]}>
                        {applied ? t('sts_stop_reserving') : t('sts_start_reserving')}
                    </Text>
                </Pressable>
                <Text style={styles.toggleHint}>
                    {applied ? t('sts_stop_reserving_hint') : t('sts_start_reserving_hint')}
                </Text>

            </View>
        </Animated.View>
    );
};

export const SafeToSpendBreakdown = memo(SafeToSpendBreakdownImpl);

const styles = StyleSheet.create({
    wrap: {
        overflow: 'hidden',
        alignSelf: 'stretch',
    },
    measure: {
        paddingTop: 12,
        paddingHorizontal: 4,
    },
    heading: {
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        color: '#9CA3AF',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        marginBottom: 8,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 7,
    },
    priorityDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        marginRight: 9,
    },
    rowText: {
        flex: 1,
        minWidth: 0,
    },
    // This card sits on the dark hero surface (#1A1A1A) — text colours follow
    // BalanceHeader's own light-on-dark palette, not a light-theme one.
    rowName: {
        fontSize: 13.5,
        fontFamily: 'Inter_600SemiBold',
        color: '#E5E7EB',
    },
    rowMeta: {
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
        marginTop: 1,
    },
    rowAmount: {
        fontSize: 13.5,
        fontFamily: 'Inter_700Bold',
        color: '#F3F4F6',
        marginLeft: 10,
    },
    cappedNote: {
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        color: '#FBBF24',
        marginTop: 6,
        lineHeight: 15,
    },
    totalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 8,
        paddingTop: 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#374151',
    },
    totalLabel: {
        fontSize: 12.5,
        fontFamily: 'Inter_500Medium',
        color: '#9CA3AF',
    },
    totalAmount: {
        fontSize: 13,
        fontFamily: 'Inter_700Bold',
        color: '#FBBF24',
    },
    resultLabel: {
        fontSize: 12.5,
        fontFamily: 'Inter_600SemiBold',
        color: '#E5E7EB',
    },
    totalAmountMuted: {
        color: '#9CA3AF',
    },
    toggleBtn: {
        marginTop: 14,
        borderRadius: 12,
        paddingVertical: 11,
        alignItems: 'center',
    },
    toggleBtnOn: {
        backgroundColor: '#10B981',
    },
    toggleBtnOff: {
        backgroundColor: '#1F2937',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: '#374151',
    },
    toggleText: {
        fontSize: 13.5,
        fontFamily: 'Inter_600SemiBold',
    },
    toggleTextOn: {
        color: '#04231A',
    },
    toggleTextOff: {
        color: '#E5E7EB',
    },
    toggleHint: {
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 7,
        lineHeight: 15,
    },
    resultAmount: {
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        color: '#34D399',
    },
});
