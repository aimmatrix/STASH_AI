// components/GoalPaceRiskCard.tsx
//
// "At this pace, Ibiza lands 3 weeks late." — the one place priority is allowed
// to interrupt.
//
// Only HIGH-priority dated goals qualify (see assessGoalPace), and even then the
// card respects the priority nudge cadence: a HIGH goal may raise this at most
// once a week, MEDIUM once a month, LOW never. Dismissing stamps the same
// cadence clock, so "not now" is honoured for a full interval rather than until
// the next re-render.
//
// Follows the BudgetRebalanceCard pattern: propose, never act. The two options
// offered are the two real ways out — put more in each week, or move the date.

import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CalendarClock, X } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { translateUiString } from '../lib/i18n/translationStore';
import type { Goal } from '../hooks/useGoals';
import { assessGoalPace, shouldNudgeGoal, type GoalPaceRisk } from '../lib/goalPriority';
import { goalPlanRoute } from '../lib/goalPlanRoute';
import { getLastGoalNudgeAt, markGoalNudged } from '../lib/goalNudgeStore';

const MS_PER_WEEK = 1000 * 60 * 60 * 24 * 7;

interface Props {
    goals: Goal[];
    currencyCode: string;
}

/**
 * Observed weekly savings pace: everything saved so far, spread over the goal's
 * lifetime. Deliberately the goal's OWN history rather than a global savings
 * rate — the question is "is THIS goal on track", and a goal that has taken 8
 * weeks to reach £80 is running at £10/week regardless of what else moved.
 *
 * Returns 0 for a brand-new goal (under a week old), which makes assessGoalPace
 * bail out: there's no pace to project from yet, so there's nothing honest to say.
 */
function observedWeeklyRate(goal: Goal, now: Date): number {
    const created = new Date(goal.created_at).getTime();
    if (!Number.isFinite(created)) return 0;
    const weeksElapsed = (now.getTime() - created) / MS_PER_WEEK;
    if (weeksElapsed < 1) return 0;
    return goal.current_amount / weeksElapsed;
}

export function GoalPaceRiskCard({ goals, currencyCode }: Props) {
    const { user } = useAuth();
    const router = useRouter();
    const [atRisk, setAtRisk] = useState<{ goal: Goal; risk: GoalPaceRisk } | null>(null);
    const [dismissed, setDismissed] = useState(false);

    // Stable signal: re-evaluate when the set of goals or their saved totals
    // move, not on every parent render.
    const goalsKey = goals.map((g) => `${g.id}:${g.current_amount}:${g.priority}:${g.target_date}:${g.target_amount}`).join('|');

    useEffect(() => {
        let cancelled = false;
        if (!user?.id) return;

        (async () => {
            const now = new Date();

            // Worst offender first — the goal projected to land latest.
            const candidates = goals
                .map((goal) => ({
                    goal,
                    risk: assessGoalPace(
                        { ...goal, recentWeeklyRate: observedWeeklyRate(goal, now) },
                        undefined,
                        now,
                    ),
                }))
                .filter((c): c is { goal: Goal; risk: GoalPaceRisk } => c.risk !== null)
                .sort((a, b) => b.risk.weeksLate - a.risk.weeksLate);

            for (const candidate of candidates) {
                const lastNudgedAt = await getLastGoalNudgeAt(user.id, candidate.goal.id);
                if (cancelled) return;
                if (shouldNudgeGoal({ priority: candidate.goal.priority, lastNudgedAt, now })) {
                    setAtRisk(candidate);
                    return;
                }
            }
            setAtRisk(null);
        })();

        return () => { cancelled = true; };
        // Keyed on goalsKey (a value string) rather than `goals`, whose array
        // identity changes on every refetch even when nothing about the goals
        // actually moved.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [goalsKey, user?.id]);

    const stampNudge = useCallback(async () => {
        if (user?.id && atRisk) await markGoalNudged(user.id, atRisk.goal.id);
    }, [user?.id, atRisk]);

    if (!atRisk || dismissed) return null;

    const { goal, risk } = atRisk;
    const currency = (goal.currency_code ?? currencyCode) as CurrencyCode;
    const weeksLateLabel = `${risk.weeksLate} ${translateUiString(risk.weeksLate === 1 ? 'week' : 'weeks')}`;

    return (
        <View style={styles.card} accessibilityRole="summary">
            <View style={styles.header}>
                <View style={styles.iconChip}>
                    <CalendarClock color="#FB923C" size={16} />
                </View>
                <Text style={styles.title} numberOfLines={2}>
                    {translateUiString('At this pace,')} {goal.name} {translateUiString('lands')} {weeksLateLabel} {translateUiString('late.')}
                </Text>
                <Pressable
                    onPress={() => { setDismissed(true); void stampNudge(); }}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Dismiss')}
                >
                    <X color="#6B7280" size={16} />
                </Pressable>
            </View>

            <Text style={styles.body}>
                {translateUiString('Add')} {formatMoney(risk.shortfallPerWeek, currency)}
                {translateUiString('/week to land on time — or push the date.')}
            </Text>

            <Pressable accessibilityRole="button" onPress={() => router.navigate(goalPlanRoute({
                // Shared goal → its group chat, so the plan is for everyone;
                // personal goal → the 1:1 Atlas chat. See lib/goalPlanRoute.ts.
                // navigate dedupes a double tap onto one screen (push would
                // post the shared ask twice).
                goal,
                currency,
                perWeek: risk.requiredPerWeek,
                shortfallPerWeek: risk.shortfallPerWeek,
            }) as never)}>
                <Text style={styles.body}>Work out a plan with Atlas →</Text>
            </Pressable>
            <View style={styles.actions}>
                <Pressable
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.btnPressed]}
                    onPress={() => {
                        void stampNudge();
                        setDismissed(true);
                        router.push(`/(tabs)/goals/${goal.id}` as never);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Open this goal to add savings')}
                >
                    <Text style={styles.primaryBtnText}>{translateUiString('Top it up')}</Text>
                </Pressable>
                <Pressable
                    style={({ pressed }) => [styles.ghostBtn, pressed && styles.btnPressed]}
                    onPress={() => { setDismissed(true); void stampNudge(); }}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Not now')}
                >
                    <Text style={styles.ghostBtnText}>{translateUiString('Not now')}</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(249, 115, 22, 0.35)',
        gap: 10,
        marginBottom: 14,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    iconChip: {
        backgroundColor: 'rgba(249, 115, 22, 0.14)',
        padding: 7,
        borderRadius: 10,
    },
    title: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        lineHeight: 19,
    },
    body: {
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
    actions: {
        flexDirection: 'row',
        gap: 8,
    },
    primaryBtn: {
        flex: 1,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 11,
        alignItems: 'center',
    },
    primaryBtnText: {
        color: '#04140D',
        fontSize: 13,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    ghostBtn: {
        flex: 1,
        borderRadius: 12,
        paddingVertical: 11,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#374151',
    },
    ghostBtnText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    btnPressed: {
        opacity: 0.8,
    },
});
