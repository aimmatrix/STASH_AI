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
    { id: '1', slug: 'first-step', title: 'First Step', description: 'Connected your first bank account.', icon: '🏦' },
    { id: '2', slug: 'inbox-zero', title: 'Inbox Zero', description: 'Cleared your transaction review queue for the first time.', icon: '✨' },
    { id: '3', slug: 'penny-pincher', title: 'Penny Pincher', description: 'Stayed under your daily budget for 3 days in a row.', icon: '🤏' },
    { id: '4', slug: 'subscription-slayer', title: 'Subscription Slayer', description: 'Flagged or canceled your first recurring subscription.', icon: '🗡️' },
    { id: '5', slug: 'consistent-stasher', title: 'Consistent Stasher', description: 'Checked your stash 7 days in a row.', icon: '🔥' },
    { id: '6', slug: 'goal-crusher', title: 'Goal Crusher', description: 'Fully funded your first Virtual Pot.', icon: '🎯' },
    { id: '7', slug: 'split-master', title: 'Split Master', description: 'Settled a split bill with a friend.', icon: '🍕' },
    { id: '8', slug: 'the-one-percent', title: 'The 1%', description: 'Upgraded to Stash Pro.', icon: '👑' },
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
        profileRes,
    ] = await Promise.all([
        supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('is_verified', false),
        supabase.from('recurring_payments').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase.from('goals').select('id, current_amount, target_amount').eq('user_id', userId),
        supabase.from('pots').select('id, amount_locked, cap_amount, goal_type').eq('user_id', userId),
        supabase.from('profiles').select('is_pro').eq('id', userId).single(),
    ]);

    // 1. First Step — Has imported any transactions (bank CSV or manual)
    const totalTransactions = transactionsRes.count ?? 0;
    if (totalTransactions > 0) {
        earned.push('first-step');
    }

    // 2. Inbox Zero — All transactions verified (none unverified) and has at least one
    const unverifiedCount = unverifiedRes.count ?? 0;
    if (totalTransactions > 0 && unverifiedCount === 0) {
        earned.push('inbox-zero');
    }

    // 3. Penny Pincher — Requires daily spending snapshot tracking (V1.1)
    // Cannot reliably compute without a daily_budget_status table

    // 4. Subscription Slayer — Has at least one recurring payment tracked
    const subCount = subscriptionsRes.count ?? 0;
    if (subCount > 0) {
        earned.push('subscription-slayer');
    }

    // 5. Consistent Stasher — Requires session/login tracking table (V1.1)
    // No session_log table exists yet

    // 6. Goal Crusher — Fully funded a goal or capped savings pot
    const goals = goalsRes.data ?? [];
    const hasCompletedGoal = goals.some(
        g => g.target_amount > 0 && Number(g.current_amount) >= Number(g.target_amount)
    );
    const pots = potsRes.data ?? [];
    const hasFullPot = pots.some(
        p => p.goal_type === 'capped_savings' && p.cap_amount && Number(p.amount_locked) >= Number(p.cap_amount)
    );
    if (hasCompletedGoal || hasFullPot) {
        earned.push('goal-crusher');
    }

    // 7. Split Master — Split Bills feature is V2

    // 8. The 1% — Upgraded to Stash Pro
    if (profileRes.data?.is_pro) {
        earned.push('the-one-percent');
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
