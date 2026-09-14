import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrency } from '../context/CurrencyContext';
import { emojiForTransaction, inferCategoryFromMerchant } from '../lib/transactionEmoji';
import { computeCategoryPie, enrichWithAI } from '../lib/activityFeedEnrichment';
import { orderByTransactionDate } from '../lib/activityFilter';
import { useAuth } from '../context/AuthContext';

export interface ActivityItem {
    id: string;
    type: 'transaction' | 'goal' | 'pot';
    emoji: string;
    description: string;
    amount: number;
    category: string | null;
    created_at: string;
    /** Server-recorded insertion time used only for stable feed ordering. */
    recorded_at?: string | null;
    /** Visible but out of budgets. Absent pre-migration (20260824210000). */
    exclude_from_budget?: boolean | null;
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
    // Currency comes from CurrencyContext (single source of truth) — avoids a
    // redundant per-load profiles round-trip that duplicated what useDashboardData
    // and useCurrency already provide.
    const { currencySymbol } = useCurrency();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { user } = useAuth();
    const userId = user?.id;
    const generation = useRef({ version: 0 });
    const activitiesRef = useRef<ActivityItem[]>([]);

    useEffect(() => {
        activitiesRef.current = activities;
    }, [activities]);

    const fetchData = useCallback(async (isRefreshing = false) => {
        const request = ++generation.current.version;
        const isCurrent = () => generation.current.version === request;
        setError(null);

        if (isRefreshing) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        try {
            if (!userId) {
                setError('Sign in to view your activity.');
                setLoading(false);
                setRefreshing(false);
                return;
            }

            // Query recordings directly: the legacy view also includes current
            // pot/goal totals. Import time must not outrank a newer purchase.
            const { data: transactions, error: transactionsError } = await supabase
                .from('transactions')
                .select('id, amount, merchant, description, category, created_at, recorded_at, exclude_from_budget')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .order('recorded_at', { ascending: false })
                .order('id', { ascending: false })
                .limit(100);
            if (!isCurrent()) return;
            if (transactionsError) throw transactionsError;
            const activityItems: ActivityItem[] = orderByTransactionDate(transactions ?? []).map(t => {
                const type = t.category === 'Goal' ? 'goal' as const : 'transaction' as const;
                return {
                    id: t.id, type,
                    emoji: emojiForTransaction({ category: t.category, merchant: t.merchant, description: t.description, type }),
                    description: t.merchant || t.description || 'Transaction',
                    amount: Number(t.amount),
                    category: t.category || inferCategoryFromMerchant(t.merchant || t.description) || 'Other',
                    created_at: t.created_at,
                    recorded_at: t.recorded_at,
                    exclude_from_budget: t.exclude_from_budget,
                };
            });
            setActivities(activityItems);
            setCategorySpending(computeCategoryPie(activityItems));

            // Background AI enrichment for items still rule-unmatched. Fails open —
            // the rule-based render above is the user-visible default; AI only
            // upgrades rows where the rule path couldn't pick a category.
            void enrichWithAI(activityItems).then((enriched) => {
                if (isCurrent() && enriched.changed) {
                    setActivities(enriched.items);
                    setCategorySpending(computeCategoryPie(enriched.items));
                }
            }).catch(() => { /* keep the authoritative rows on enrichment failure */ });

        } catch (err) {
            console.error('Error fetching activity feed:', err);
            if (isCurrent()) setError('Could not load activity. Please try again.');
        } finally {
            if (!isCurrent()) return;
            if (isRefreshing) {
                setRefreshing(false);
            } else {
                setLoading(false);
            }
        }
    }, [userId]);

    useEffect(() => {
        setActivities([]);
        setCategorySpending([]);
        activitiesRef.current = [];
        void fetchData();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const channel = userId ? supabase.channel(`activity-${userId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `user_id=eq.${userId}` }, () => {
                if (timer) clearTimeout(timer);
                timer = setTimeout(() => { void fetchData(true); }, 350);
            }).subscribe() : null;
        const lifecycle = generation.current;
        return () => {
            lifecycle.version++;
            if (timer) clearTimeout(timer);
            if (channel) void supabase.removeChannel(channel);
        };
    }, [fetchData, userId]);

    const refetch = useCallback(() => {
        // Silent refresh when we already have rows; full loading state on retry
        // after an initial failure so the modal shows skeleton, not an empty list.
        fetchData(activitiesRef.current.length > 0);
    }, [fetchData]);

    return { activities, categorySpending, currencySymbol, loading, refreshing, refetch, error };
}
