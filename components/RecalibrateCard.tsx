// components/RecalibrateCard.tsx
//
// The replacement for the deleted "you went over today's limit" alert. Going
// over is never named as a failure here — after RECALIBRATE_THRESHOLD days in
// a row the conclusion is about the PLAN, not the person: "your plan doesn't
// match reality, let's fix the plan." Sky accent, no red, no warning icon,
// no lecture (lib/operantConditioning.ts: never guilt, just the number).
//
// Rendering is the orchestrator's call — this component assumes it is only
// mounted when overDayCount >= RECALIBRATE_THRESHOLD and the offer isn't
// snoozed.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SlidersHorizontal, X } from 'lucide-react-native';
import { router } from 'expo-router';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { formatIsolatedAmount } from '../lib/currencyBidi';
import { translateUiString } from '../lib/i18n/translationStore';
import { WEEK_LENGTH_DAYS } from '../lib/weeklySafeToSpend';

interface Props {
    overDayCount: number;
    avgDailySpent: number;
    dailyAllowance: number;
    currencyCode: string;
    onEditBudget: () => void;
    onSnooze: () => void;
    /** Home "focused" look: 16px card, outlined primary, X to dismiss. False = today's card. */
    focused?: boolean;
}

// Constructive, not corrective: sky rather than amber/red.
const ACCENT = '#38BDF8';

export const RecalibrateCard = React.memo(function RecalibrateCard({
    overDayCount,
    avgDailySpent,
    dailyAllowance,
    currencyCode,
    onEditBudget,
    onSnooze,
    focused = false,
}: Props) {
    // Isolate the formatted amounts so RTL prose can't reorder the digits
    // (Arabic currency bidi gotcha) — same idiom as AtlasCheckinCard.
    // The hero headlines the week, so the plan and the reality are told per week (the chain
    // that triggers the card is still counted in days over: "that's {count} days in a row").
    const plan = formatIsolatedAmount('', formatMoneyAnyCurrency(dailyAllowance * WEEK_LENGTH_DAYS, currencyCode));
    const actual = formatIsolatedAmount('', formatMoneyAnyCurrency(avgDailySpent * WEEK_LENGTH_DAYS, currencyCode));

    // Placeholders are substituted AFTER translateUiString so the template
    // still exact-matches the translation table (notificationService idiom).
    const headline = translateUiString('Your plan says {plan}/week. Reality says {actual}.')
        .replace('{plan}', plan)
        .replace('{actual}', actual);

    const body = translateUiString(
        "That's {count} days in a row — the plan is what's off, not you. Adjust it to match real life, or find where the money's leaking.",
    ).replace('{count}', String(overDayCount));

    const openLeaks = () => {
        router.push('/get-money?source=recalibrate');
    };

    if (focused) {
        return (
            <View style={styles.focusedContainer}>
                <View style={styles.focusedHeaderRow}>
                    <View style={styles.focusedHeaderLeft}>
                        <View style={[styles.iconBadge, { backgroundColor: `${ACCENT}1A` }]}>
                            <SlidersHorizontal size={18} color={ACCENT} />
                        </View>
                        <Text style={styles.kicker}>Recalibrate</Text>
                    </View>
                    <Pressable
                        ph-label="home.recalibrate-dismiss"
                        onPress={onSnooze}
                        hitSlop={8}
                        style={styles.dismissButton}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Not now')}
                    >
                        <X size={18} color="#9CA3AF" />
                    </Pressable>
                </View>

                <Text style={styles.focusedHeadline}>{headline}</Text>
                <Text style={styles.body}>{body}</Text>

                <Pressable
                    ph-label="home.recalibrate-make-realistic"
                    onPress={onEditBudget}
                    style={({ pressed }) => [styles.focusedOutlined, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Make the plan realistic')}
                >
                    <Text style={styles.focusedOutlinedLabel}>Make the plan realistic</Text>
                </Pressable>

                <View style={styles.footerRow}>
                    <Pressable
                        ph-label="home.recalibrate-leaks"
                        onPress={openLeaks}
                        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Find where it leaks')}
                    >
                        <Text style={styles.linkLabel}>Find where it leaks</Text>
                    </Pressable>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={styles.headerRow}>
                <View style={[styles.iconBadge, { backgroundColor: `${ACCENT}1A` }]}>
                    <SlidersHorizontal size={18} color={ACCENT} />
                </View>
                <Text style={styles.kicker}>Recalibrate</Text>
            </View>

            <Text style={styles.headline}>{headline}</Text>
            <Text style={styles.body}>{body}</Text>

            <Pressable
                onPress={onEditBudget}
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Make the plan realistic')}
            >
                <Text style={styles.primaryLabel}>Make the plan realistic</Text>
            </Pressable>

            <View style={styles.footerRow}>
                <Pressable
                    onPress={openLeaks}
                    style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Find where it leaks')}
                >
                    <Text style={styles.linkLabel}>Find where it leaks</Text>
                </Pressable>

                <Pressable
                    onPress={onSnooze}
                    style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Not now')}
                >
                    <Text style={styles.quietLabel}>Not now</Text>
                </Pressable>
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#0F172A',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#27272A',
        padding: 14,
        gap: 10,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    iconBadge: {
        width: 32,
        height: 32,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    kicker: {
        color: ACCENT,
        fontSize: 11,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        textTransform: 'uppercase',
        letterSpacing: 1.2,
    },
    headline: {
        color: '#FFFFFF',
        fontSize: 16,
        lineHeight: 22,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    body: {
        color: '#9CA3AF',
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    primary: {
        backgroundColor: ACCENT,
        borderRadius: 10,
        paddingVertical: 12,
        alignItems: 'center',
        marginTop: 2,
    },
    primaryLabel: {
        color: '#08131F',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    footerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    link: { paddingVertical: 4 },
    linkLabel: {
        color: ACCENT,
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    quietLabel: {
        color: '#6B7280',
        fontSize: 13,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    pressed: { opacity: 0.85 },
    // ─── Focused Home look (focused prop only) ──────────────────────────────
    focusedContainer: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        gap: 10,
    },
    focusedHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    focusedHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    dismissButton: {
        width: 44,
        height: 44,
        marginTop: -6,
        marginRight: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    focusedHeadline: {
        color: '#FFFFFF',
        fontSize: 15,
        lineHeight: 21,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    focusedOutlined: {
        height: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#10B981',
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
    },
    focusedOutlinedLabel: {
        color: '#10B981',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
