// components/HabitChangeCard.tsx
//
// Dashboard alert for the Money Personality engine (Phase 2). When the
// personality-engine has detected a material UP-drift this month — a real
// pattern, not a one-off — this surfaces the most student-relevant one.
// Renders nothing for free users or when there's no un-engaged drift.
// Tapping opens the full profile; dismissing marks it dismissed.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useFocusEffect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { formatMoneyAnyCurrency, formatMoneyWholeAnyCurrency } from '../constants/Currencies';
import React, { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { TrendingUp, X } from 'lucide-react-native';
import { QUIET, QuietNotice } from './dashboard/QuietCard';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useProStatus } from '../context/ProStatusContext';
import { Analytics } from '../lib/analytics';
import { fetchPersonalityDrift, setDriftStatus, type DriftEvent } from '../lib/financialPersonality';
import { translateUiString } from '../lib/i18n/translationStore';

interface Props {
    onOpenDetail?: () => void;
    availablePerDay?: number;
    daysRemaining?: number;
    currencyCode?: string;
    /** Home "focused" look: 16px card, outlined "Review my budget", X. False = today's card. */
    focused?: boolean;
}

function fill(template: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        translateUiString(template),
    );
}

export const HabitChangeCard = React.memo(function HabitChangeCard({ onOpenDetail, availablePerDay = Infinity, daysRemaining = 30, currencyCode = 'GBP', focused = false }: Props) {
    const router = useRouter();
    const { user } = useAuth();
    const { viewerIsPro } = useProStatus();
    const [drift, setDrift] = useState<DriftEvent | null>(null);

    useFocusEffect(useCallback(() => {
        let active = true;
        if (!viewerIsPro) return () => { active = false; };
        fetchPersonalityDrift().then(async (list) => {
            if (!active || !list) return;
            // Highest-severity un-engaged UP-drift. Prefer 'high' over 'watch'
            // so a noisy 30% wobble doesn't hide a real 60% food spike.
            const top = list.find(
                (d) => d.direction === 'up'
                    && d.severity === 'high'
                    && (d.status === 'new' || d.status === 'notified'),
            ) ?? list.find(
                (d) => d.direction === 'up'
                    && d.severity === 'watch'
                    && (d.status === 'new' || d.status === 'notified'),
            ) ?? null;
            setDrift(top);
            const extra = top ? Math.max(0, top.projected_monthly - top.baseline_monthly) : 0;
            // Focused Home: the card itself already says this, so never pop an Alert.
            if (!focused && top?.severity === 'high' && extra > Math.max(0, availablePerDay) * Math.max(1, daysRemaining) && user) {
                const key = `habit-impact-shown:${user.id}:${top.id}`;
                const seen = await AsyncStorage.getItem(key);
                if (!seen && active) {
                    await AsyncStorage.setItem(key, '1');
                    if (!active) return;
                    Alert.alert(`${top.category} could squeeze your plan`,
                        `At this pace, ${top.category} is projected to cost ${formatMoneyAnyCurrency(extra, currencyCode)} more than usual this month. That could use up the room left in your plan. Review your budget or discuss a manageable change before it affects essentials.`,
                        [{ text: 'Later', style: 'cancel' }, { text: 'Review budget', onPress: onOpenDetail }, { text: 'Discuss with Atlas', onPress: () => router.push({ pathname: '/assistant/atlas', params: { ask: `My ${top.category} spending is projected to be ${formatMoneyAnyCurrency(extra, currencyCode)} above my usual month. Explain the impact on my bills, daily allowance and goals, and suggest one achievable change. Ask about any missing context before recommending budget changes.` } } as never) }]);
                }
            }
            if (top) {
                Analytics.habitChangeShown({
                    category: top.category,
                    direction: top.direction,
                    severity: top.severity,
                    pct_change: top.pct_change,
                });
            }
        }).catch(() => {});
        return () => { active = false; };
    }, [viewerIsPro, availablePerDay, daysRemaining, currencyCode, user, onOpenDetail, router, focused]));

    if (!viewerIsPro || !drift) return null;

    // The icon carries the tone (amber for a real spike, mint for a 'watch'
    // wobble) so the card itself stays as quiet as its neighbours. One number
    // in the detail line: the engine's own message stacks four of them.
    // The category is a translation key too ("Food" is "Essen"), or a German
    // card would read "Food ist gestiegen" beside chips that say "Essen".
    const category = translateUiString(drift.category);
    const extra = Number(drift.projected_monthly) - Number(drift.baseline_monthly);
    const detail = Number.isFinite(extra) && extra >= 1
        ? fill('On pace to spend {amount} more than usual this month.', { '{amount}': formatMoneyWholeAnyCurrency(Math.round(extra), currencyCode) })
        : fill('Your {category} spending is running above your usual this month.', { '{category}': category });

    const handlePress = () => {
        Analytics.habitChangeExplored({ category: drift.category, severity: drift.severity });
        void setDriftStatus(drift.id, 'seen');
        onOpenDetail?.();
    };
    const handleDismiss = () => {
        Analytics.habitChangeDismissed({ category: drift.category, reason: 'dismiss' });
        void setDriftStatus(drift.id, 'dismissed');
        setDrift(null);
    };

    if (focused) {
        return (
            <View style={focusedStyles.card} testID="habit-change-card">
                <View style={focusedStyles.headerRow}>
                    <TrendingUp size={18} color={drift.severity === 'high' ? QUIET.warn : '#6EE7B7'} />
                    <Text style={focusedStyles.title}>{fill('{category} is up', { '{category}': category })}</Text>
                    <Pressable
                        ph-label="home.habit-change-dismiss"
                        onPress={handleDismiss}
                        hitSlop={8}
                        style={focusedStyles.dismissButton}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Dismiss')}
                        testID="habit-change-dismiss"
                    >
                        <X size={18} color="#9CA3AF" />
                    </Pressable>
                </View>
                <Text style={focusedStyles.detail}>{detail}</Text>
                <Pressable
                    ph-label="home.habit-change-open"
                    onPress={handlePress}
                    style={focusedStyles.outlined}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Review my budget')}
                    testID="habit-change-open"
                >
                    <Text style={focusedStyles.outlinedLabel}>{translateUiString('Review my budget')}</Text>
                </Pressable>
            </View>
        );
    }

    return (
        <QuietNotice
            icon={TrendingUp}
            iconColor={drift.severity === 'high' ? QUIET.warn : '#6EE7B7'}
            title={fill('{category} is up', { '{category}': category })}
            detail={detail}
            action={translateUiString('Review my budget')}
            onPress={handlePress}
            onDismiss={handleDismiss}
            dismissLabel={translateUiString('Dismiss')}
            testID="habit-change-card"
            pressTestID="habit-change-open"
            dismissTestID="habit-change-dismiss"
        />
    );
});

// Focused Home look (focused prop only): the card QuietNotice would draw, in the slot style.
const focusedStyles = StyleSheet.create({
    card: {
        marginBottom: 20,
        padding: 16,
        borderRadius: 16,
        backgroundColor: '#1F2937',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 15,
        lineHeight: 21,
        fontFamily: 'Inter_600SemiBold',
    },
    dismissButton: {
        width: 44,
        height: 44,
        marginTop: -12,
        marginRight: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    detail: {
        color: '#9CA3AF',
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        marginTop: 8,
    },
    outlined: {
        marginTop: 14,
        height: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#10B981',
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
    },
    outlinedLabel: {
        color: '#10B981',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
});
