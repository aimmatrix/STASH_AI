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
import { Check } from 'lucide-react-native';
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
    /** The allowance BEFORE targets are held back — the collapsed headline. */
    allowancePerDay: number;
    /** True when the user has already adopted the reserved figure as the basis. */
    basisConfirmed: boolean;
    onConfirm: () => void;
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
    allowancePerDay,
    basisConfirmed,
    onConfirm,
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
    const remainingAfter = Math.max(0, allowancePerDay - reserve.appliedPerDay);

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
                    <Text style={styles.totalLabel}>{t('sts_total_reserved')}</Text>
                    <Text style={styles.totalAmount}>
                        {`−${formatMoney(reserve.appliedPerDay, currencyCode as CurrencyCode)}${t('sts_per_day_suffix')}`}
                    </Text>
                </View>
                <View style={styles.totalRow}>
                    <Text style={styles.resultLabel}>{t('sts_leaves_you')}</Text>
                    <Text style={styles.resultAmount}>
                        {`${formatMoney(remainingAfter, currencyCode as CurrencyCode)}${t('sts_per_day_suffix')}`}
                    </Text>
                </View>

                {basisConfirmed ? (
                    <View style={styles.confirmedRow}>
                        <Check size={14} color="#10B981" />
                        <Text style={styles.confirmedText}>{t('sts_basis_active')}</Text>
                    </View>
                ) : (
                    <Pressable
                        onPress={onConfirm}
                        style={styles.confirmBtn}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={t('sts_use_as_basis')}
                    >
                        <Text style={styles.confirmText}>{t('sts_use_as_basis')}</Text>
                    </Pressable>
                )}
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
    resultAmount: {
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        color: '#34D399',
    },
    confirmBtn: {
        marginTop: 12,
        borderRadius: 12,
        paddingVertical: 11,
        alignItems: 'center',
        backgroundColor: '#10B981',
    },
    confirmText: {
        fontSize: 13.5,
        fontFamily: 'Inter_600SemiBold',
        color: '#04231A',
    },
    confirmedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 12,
        paddingVertical: 10,
    },
    confirmedText: {
        fontSize: 12.5,
        fontFamily: 'Inter_600SemiBold',
        color: '#10B981',
    },
});
