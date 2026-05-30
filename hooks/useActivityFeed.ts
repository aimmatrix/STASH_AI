import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { emojiForTransaction, inferCategoryFromMerchant } from '../lib/transactionEmoji';
import { computeCategoryPie, enrichWithAI } from '../lib/activityFeedEnrichment';

export interface ActivityItem {
    id: string;
    type: 'transaction' | 'goal' | 'pot';
    emoji: string;
    description: string;
    amount: number;
    category: string | null;
    created_at: string;
}

export interface CategorySpending {
    name: string;
    amount: number;
    color: string;
    legendFontColor: string;
    legendFontSize: number;
}

export function useActivityFeed() {
    const [activities, setActivities] = useState<ActivityItem[]>([]);
    const [categorySpending, setCategorySpending] = useState<CategorySpending[]>([]);
    const [currencySymbol, setCurrencySymbol] = useState('$');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchData = useCallback(async (isRefreshing = false) => {
        if (isRefreshing) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        try {
            // Cached session (no network RTT) — we only need user.id; auth is validated by AuthContext.
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;

            if (!user) {
                setLoading(false);
                setRefreshing(false);
                return;
            }

            // Fetch user's currency symbol
            const { data: profile } = await supabase
                .from('profiles')
                .select('currency_symbol')
                .eq('id', user.id)
                .single();

            setCurrencySymbol(profile?.currency_symbol || '$');

            // Calculate 30 days ago
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            const thirtyDaysAgoISO = thirtyDaysAgo.toISOString();

            // Try to fetch from user_activity_feed view, fallback to transactions if view doesn't exist
            let activityItems: ActivityItem[] = [];

            const { data: feedData, error: feedError } = await supabase
                .from('user_activity_feed')
                .select('*')
                .eq('user_id', user.id)
                .gte('created_at', thirtyDaysAgoISO)
                .order('created_at', { ascending: false })
                .limit(100);

            if (feedError || !feedData) {
                // Fallback: fetch from transactions table directly.
                // Select only the columns we map and cap at 100 rows — without
                // the limit a heavy user pulls every 30-day transaction into one
                // un-virtualized list (slow first paint + janky scroll).
                const { data: transactions } = await supabase
                    .from('transactions')
                    .select('id, amount, merchant, description, category, created_at')
                    .eq('user_id', user.id)
                    .gte('created_at', thirtyDaysAgoISO)
                    .order('created_at', { ascending: false })
                    .limit(100);

                activityItems = (transactions || []).map(t => {
                    const isGoalTransaction = t.category === 'Goal';
                    const type = isGoalTransaction ? 'goal' : 'transaction';
                    const resolvedCategory = t.category || inferCategoryFromMerchant(t.merchant || t.description) || 'Other';

                    return {
                        id: t.id,
                        type,
                        emoji: emojiForTransaction({ category: t.category, merchant: t.merchant, description: t.description, type }),
                        description: t.merchant || t.description || 'Transaction',
                        amount: Number(t.amount),
                        category: resolvedCategory,
                        created_at: t.created_at,
                    };
                });
            } else {
                // Map feed data to ActivityItem format
                activityItems = feedData.map(item => {
                    // Check if this is a goal transaction based on category
                    const isGoalTransaction = item.category === 'Goal' || (item.type === 'transaction' && item.category === 'Goal');
                    const type = isGoalTransaction ? 'goal' : (item.type || 'transaction');
                    const resolvedCategory = item.category || inferCategoryFromMerchant(item.description) || 'Other';

                    return {
                        id: item.id,
                        type,
                        emoji: emojiForTransaction({ category: item.category, merchant: null, description: item.description, type }),
                        description: item.description || 'Activity',
                        amount: Number(item.amount),
                        category: resolvedCategory,
                        created_at: item.created_at,
                    };
                });
            }

            setActivities(activityItems);
            setCategorySpending(computeCategoryPie(activityItems));

            // Background AI enrichment for items still rule-unmatched. Fails open —
            // the rule-based render above is the user-visible default; AI only
            // upgrades rows where the rule path couldn't pick a category.
            void enrichWithAI(activityItems).then((enriched) => {
                if (enriched.changed) {
                    setActivities(enriched.items);
                    setCategorySpending(computeCategoryPie(enriched.items));
                }
            });

        } catch (error) {
            console.error('Error fetching activity feed:', error);
        } finally {
            if (isRefreshing) {
                setRefreshing(false);
            } else {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const refetch = useCallback(() => fetchData(true), [fetchData]);

    return { activities, categorySpending, currencySymbol, loading, refreshing, refetch };
}
