import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface Achievement {
    id: string;
    slug: string;
    title: string;
    description: string;
    icon: string;
    unlocked: boolean;
    earnedAt?: string;
}

const ACHIEVEMENTS: Omit<Achievement, 'unlocked' | 'earnedAt'>[] = [
    { id: '1', slug: 'first-step', title: 'First Step', description: 'Logged your first transaction.', icon: '🏦' },
    { id: '2', slug: 'inbox-zero', title: 'Inbox Zero', description: 'Verified every transaction in your review queue.', icon: '✨' },
    { id: '3', slug: 'subscription-slayer', title: 'Subscription Slayer', description: 'Tracked your first recurring subscription.', icon: '🗡️' },
    { id: '4', slug: 'goal-crusher', title: 'Goal Crusher', description: 'Fully funded your first savings goal.', icon: '🎯' },
    { id: '5', slug: 'pot-pioneer', title: 'Pot Pioneer', description: 'Created your first Virtual Pot.', icon: '🏺' },
    { id: '6', slug: 'atlas-explorer', title: 'Atlas Explorer', description: 'Asked Atlas your first financial question.', icon: '🤖' },
    { id: '7', slug: 'budget-builder', title: 'Budget Builder', description: 'Completed your financial onboarding.', icon: '📊' },
    { id: '8', slug: 'the-one-percent', title: 'The 1%', description: 'Upgraded to Stash Pro.', icon: '👑' },
    { id: '9', slug: 'made-it-last', title: 'Made It Last', description: 'Made a fixed amount stretch all the way to the finish line.', icon: '🛬' },
    { id: '10', slug: 'in-it-together', title: 'In It Together', description: 'Finished a group challenge with your friends.', icon: '🤝' },
];

/**
 * Evaluate which achievements should be unlocked based on real user data.
 * Returns an array of badge slugs that the user has earned.
 */
async function evaluateUnlockConditions(userId: string): Promise<string[]> {
    const earned: string[] = [];

    const [
        transactionsRes,
        unverifiedRes,
        subscriptionsRes,
        goalsRes,
        potsRes,
        chatRes,
        profileRes,
        runwaysRes,
        challengesRes,
    ] = await Promise.all([
        supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('is_verified', false),
        supabase.from('recurring_payments').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        // No user_id filter: RLS scopes this to owned OR shared-member goals.
        // Shared-goal progress is corrected below to use only this viewer's
        // contributions, not the group total on goals.current_amount.
        supabase.from('goals').select('id, current_amount, target_amount, is_shared'),
        supabase.from('pots').select('id, amount_locked, cap_amount, goal_type').eq('user_id', userId),
        supabase.from('chat_history').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('role', 'user'),
        supabase.from('profiles').select('is_pro, has_completed_onboarding').eq('id', userId).single(),
        // Runways: any completed stretch the user actually made it through.
        // A missing table (migration not yet applied) resolves to an error we
        // ignore below, so this badge is simply never earned until it lands.
        supabase
            .from('runways')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', userId)
            .eq('status', 'completed')
            .eq('outcome', 'made_it'),
        // Group challenges: a membership the evaluator marked 'completed'.
        // 'failed' deliberately does not count and is never surfaced as a badge
        // state — finishing together is the thing being celebrated, and a
        // teenager does not need a permanent trophy cabinet entry for a week
        // they overspent. Missing table (migration unapplied) → ignored below.
        supabase
            .from('challenge_members')
            .select('challenge_id', { count: 'exact', head: true })
            .eq('user_id', userId)
            .eq('status', 'completed'),
    ]);

    // 1. First Step — Has logged any transaction
    const totalTransactions = transactionsRes.count ?? 0;
    if (totalTransactions > 0) {
        earned.push('first-step');
    }

    // 2. Inbox Zero — All transactions verified (none unverified) and has at least one
    const unverifiedCount = unverifiedRes.count ?? 0;
    if (totalTransactions > 0 && unverifiedCount === 0) {
        earned.push('inbox-zero');
    }

    // 3. Subscription Slayer — Has at least one recurring payment tracked
    const subCount = subscriptionsRes.count ?? 0;
    if (subCount > 0) {
        earned.push('subscription-slayer');
    }

    // 4. Goal Crusher — Fully funded a goal
    const goals = goalsRes.data ?? [];
    const sharedGoalIds = goals
        .filter(g => !!(g as { is_shared?: boolean | null }).is_shared)
        .map(g => g.id);
    let sharedOwnTotals: Record<string, number> = {};
    if (sharedGoalIds.length > 0) {
        const { data: contributionRows, error: contributionError } = await supabase
            .from('goal_contributions')
            .select('goal_id, amount, withdrawn_amount')
            .eq('contributor_id', userId)
            .in('goal_id', sharedGoalIds);
        if (contributionError) {
            console.error('[Achievements] Error fetching shared goal contributions:', contributionError.message);
        }
        sharedOwnTotals = (contributionRows ?? []).reduce<Record<string, number>>((acc, row) => {
            const amount = Number(row.amount) || 0;
            const withdrawn = Number(row.withdrawn_amount) || 0;
            acc[row.goal_id] = (acc[row.goal_id] ?? 0) + Math.max(0, amount - withdrawn);
            return acc;
        }, {});
    }
    const hasCompletedGoal = goals.some((g) => {
        const target = Number(g.target_amount) || 0;
        if (target <= 0) return false;
        const saved = (g as { is_shared?: boolean | null }).is_shared
            ? (sharedOwnTotals[g.id] ?? 0)
            : Number(g.current_amount) || 0;
        return saved >= target;
    });
    if (hasCompletedGoal) {
        earned.push('goal-crusher');
    }

    // 5. Pot Pioneer — Created at least one savings pot. Debt pots don't
    // count: the badge celebrates saving, not tracking a liability.
    const pots = potsRes.data ?? [];
    if (pots.some(p => (p as any).goal_type !== 'debt_payoff')) {
        earned.push('pot-pioneer');
    }

    // 6. Atlas Explorer — Sent at least one message to Atlas
    const chatCount = chatRes.count ?? 0;
    if (chatCount > 0) {
        earned.push('atlas-explorer');
    }

    // 7. Budget Builder — Completed onboarding
    if (profileRes.data?.has_completed_onboarding) {
        earned.push('budget-builder');
    }

    // 8. The 1% — Upgraded to Stash Pro (check RevenueCat via is_pro flag in profiles)
    if (profileRes.data?.is_pro) {
        earned.push('the-one-percent');
    }

    // 9. Made It Last — survived a runway. Only 'made_it' counts; an abandoned
    // or ran_out stretch is not a failure the user should be reminded of here.
    if ((runwaysRes.count ?? 0) > 0) {
        earned.push('made-it-last');
    }

    // 10. In It Together — finished a group challenge.
    if ((challengesRes.count ?? 0) > 0) {
        earned.push('in-it-together');
    }

    return earned;
}

/**
 * Award a badge to the user. Safe to call repeatedly — unique constraint prevents duplicates.
 */
async function awardBadge(userId: string, badgeId: string): Promise<void> {
    const { error } = await supabase
        .from('user_badges')
        .upsert(
            { user_id: userId, badge_id: badgeId },
            { onConflict: 'user_id,badge_id', ignoreDuplicates: true }
        );

    if (error) {
        console.error('[Achievements] Error awarding badge:', error.message);
    }
}

export function useAchievements(userId: string | undefined) {
    const [achievements, setAchievements] = useState<Achievement[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!userId) {
            setAchievements(ACHIEVEMENTS.map(a => ({ ...a, unlocked: false })));
            setLoading(false);
            return;
        }

        async function fetchAndEvaluate() {
            try {
                setLoading(true);

                // 1. Fetch badge catalogue (slug → UUID mapping)
                const { data: badgeCatalogue } = await supabase
                    .from('badges')
                    .select('id, slug');

                const slugToUuid = new Map<string, string>();
                badgeCatalogue?.forEach(b => slugToUuid.set(b.slug, b.id));

                // 2. Fetch already-earned badges
                const { data: userBadgesData } = await supabase
                    .from('user_badges')
                    .select('badge_id, earned_at')
                    .eq('user_id', userId!);

                const earnedMap = new Map<string, string>();
                userBadgesData?.forEach(ub => {
                    earnedMap.set(ub.badge_id, ub.earned_at);
                });

                // 3. Evaluate current conditions
                const earnedSlugs = await evaluateUnlockConditions(userId!);

                // 4. Award newly earned badges (idempotent)
                for (const slug of earnedSlugs) {
                    const badgeUuid = slugToUuid.get(slug);
                    if (badgeUuid && !earnedMap.has(badgeUuid)) {
                        await awardBadge(userId!, badgeUuid);
                        earnedMap.set(badgeUuid, new Date().toISOString());
                    }
                }

                // 5. Build display list
                const merged: Achievement[] = ACHIEVEMENTS.map(a => {
                    const badgeUuid = slugToUuid.get(a.slug);
                    const isEarned = badgeUuid ? earnedMap.has(badgeUuid) : false;
                    return {
                        ...a,
                        unlocked: isEarned,
                        earnedAt: badgeUuid ? earnedMap.get(badgeUuid) : undefined,
                    };
                });

                setAchievements(merged);
            } catch (error) {
                console.error('Error fetching achievements:', error);
                setAchievements(ACHIEVEMENTS.map(a => ({ ...a, unlocked: false })));
            } finally {
                setLoading(false);
            }
        }

        fetchAndEvaluate();
    }, [userId]);

    return { achievements, loading };
}
