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
import { CalendarClock, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import type { Goal } from '../hooks/useGoals';
import { assessGoalPace, shouldNudgeGoal, type GoalPaceRisk } from '../lib/goalPriority';
import { goalPlanRoute } from '../lib/goalPlanRoute';
import { getLastGoalNudgeAt, markGoalNudged } from '../lib/goalNudgeStore';

const MS_PER_WEEK = 1000 * 60 * 60 * 24 * 7;

interface Props {
    goals: Goal[];
    /** Goals with an accepted plan: the plan is the agreement, so no pace interruption. */
    excludeGoalIds?: Set<string>;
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

export function GoalPaceRiskCard({ goals, currencyCode, excludeGoalIds }: Props) {
    const { user } = useAuth();
    const router = useRouter();
    const { t, isRtl } = useTranslation();
    const [atRisk, setAtRisk] = useState<{ goal: Goal; risk: GoalPaceRisk } | null>(null);
    const [dismissed, setDismissed] = useState(false);

    // A dismissal belongs to ONE goal. If a different goal becomes the at-risk
    // one (the first was funded, re-dated, or re-prioritised), start clean so
    // the new goal's card is not swallowed by the old goal's "Not now".
    const atRiskGoalId = atRisk?.goal.id ?? null;
    useEffect(() => { setDismissed(false); }, [atRiskGoalId]);

    // Stable signal: re-evaluate when the set of goals or their saved totals
    // move, not on every parent render.
    const goalsKey = goals.map((g) => `${g.id}:${g.current_amount}:${g.priority}:${g.target_date}:${g.target_amount}:${excludeGoalIds?.has(g.id) ? 'p' : ''}`).join('|');

    useEffect(() => {
        let cancelled = false;
        if (!user?.id) return;

        (async () => {
            const now = new Date();

            // Worst offender first — the goal projected to land latest.
            const candidates = goals
                .filter((goal) => !excludeGoalIds?.has(goal.id))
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
    const titleText = risk.weeksLate === 1
        ? fillTokens(t('goal_pace_title_one'), { '{goal}': goal.name })
        : fillTokens(t('goal_pace_title_other'), { '{goal}': goal.name, '{count}': String(risk.weeksLate) });
    const bodyText = fillTokens(t('goal_pace_body'), { '{amount}': formatMoney(risk.shortfallPerWeek, currency) });
    const planLabel = t('goal_pace_plan_cta');
    const PlanChevron = isRtl ? ChevronLeft : ChevronRight;

    return (
        <View style={styles.card} accessibilityRole="summary">
            <View style={styles.header}>
                <View style={styles.iconChip}>
                    <CalendarClock color="#FB923C" size={16} />
                </View>
                <Text style={styles.title} numberOfLines={2}>
                    {titleText}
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

            <Text style={styles.body}>{bodyText}</Text>

            <Pressable
                style={styles.planLink}
                accessibilityRole="button"
                accessibilityLabel={planLabel}
                hitSlop={8}
                onPress={() => {
                    // Same nudge clock as "Not now" / "Top it up": opening the
                    // plan is an answer to the card, so it must not return on
                    // every visit.
                    void stampNudge();
                    setDismissed(true);
                    router.navigate(goalPlanRoute({
                        // Shared goal → its group chat, so the plan is for
                        // everyone; personal goal → the 1:1 Atlas chat. See
                        // lib/goalPlanRoute.ts. navigate dedupes a double tap
                        // onto one screen (push would post the shared ask twice).
                        goal,
                        currency,
                        perWeek: risk.requiredPerWeek,
                        shortfallPerWeek: risk.shortfallPerWeek,
                    }) as never);
                }}
            >
                <Text style={styles.planLinkText}>{planLabel}</Text>
                <PlanChevron color="#10B981" size={16} />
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
    // Quiet text link, not a second filled button: "Top it up" stays the one
    // primary action on the card.
    planLink: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 2,
    },
    planLinkText: {
        color: '#10B981',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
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
