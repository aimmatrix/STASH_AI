import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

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

// Emerald Green and Slate Gray color palette for pie chart
const CHART_COLORS = [
    '#10B981', // Emerald 500
    '#059669', // Emerald 600
    '#047857', // Emerald 700
    '#64748B', // Slate 500
    '#475569', // Slate 600
    '#334155', // Slate 700
    '#0D9488', // Teal 600
    '#0F766E', // Teal 700
];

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
            const { data: { user } } = await supabase.auth.getUser();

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
                // Fallback: fetch from transactions table directly
                const { data: transactions } = await supabase
                    .from('transactions')
                    .select('*')
                    .eq('user_id', user.id)
                    .gte('created_at', thirtyDaysAgoISO)
                    .order('created_at', { ascending: false });

                activityItems = (transactions || []).map(t => {
                    const isGoalTransaction = t.category === 'Goal';
                    const type = isGoalTransaction ? 'goal' : 'transaction';

                    return {
                        id: t.id,
                        type,
                        emoji: isGoalTransaction ? '💰' : '🏷️',
                        description: t.merchant || t.description || 'Transaction',
                        amount: Number(t.amount),
                        category: t.category || 'Other',
                        created_at: t.created_at,
                    };
                });
            } else {
                // Map feed data to ActivityItem format
                activityItems = feedData.map(item => {
                    // Check if this is a goal transaction based on category
                    const isGoalTransaction = item.category === 'Goal' || (item.type === 'transaction' && item.category === 'Goal');
                    const type = isGoalTransaction ? 'goal' : (item.type || 'transaction');

                    return {
                        id: item.id,
                        type,
                        emoji: item.emoji || getEmojiForType(type),
                        description: item.description || 'Activity',
                        amount: Number(item.amount),
                        category: item.category || 'Other',
                        created_at: item.created_at,
                    };
                });
            }

            setActivities(activityItems);

            // Aggregate spending by category for pie chart (only negative amounts = spending)
            const categoryTotals: Record<string, number> = {};
            activityItems
                .filter(item => item.amount < 0)
                .forEach(item => {
                    const category = item.category || 'Other';
                    categoryTotals[category] = (categoryTotals[category] || 0) + Math.abs(item.amount);
                });

            // Convert to pie chart format
            const pieData: CategorySpending[] = Object.entries(categoryTotals)
                .sort((a, b) => b[1] - a[1]) // Sort by amount descending
                .slice(0, 8) // Limit to 8 categories for readability
                .map(([name, amount], index) => ({
                    name,
                    amount,
                    color: CHART_COLORS[index % CHART_COLORS.length],
                    legendFontColor: '#FFFFFF',
                    legendFontSize: 12,
                }));

            setCategorySpending(pieData);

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

// Helper function to get emoji based on activity type
function getEmojiForType(type: string): string {
    switch (type) {
        case 'goal':
            return '💰';
        case 'pot':
            return '🏦';
        case 'transaction':
        default:
            return '🏷️';
    }
}
