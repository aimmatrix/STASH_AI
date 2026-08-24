import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCurrency } from '../context/CurrencyContext';
import { emojiForTransaction, inferCategoryFromMerchant } from '../lib/transactionEmoji';
import { computeCategoryPie, enrichWithAI } from '../lib/activityFeedEnrichment';
import { orderByRecordedAt } from '../lib/activityFilter';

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
    const activitiesRef = useRef<ActivityItem[]>([]);

    useEffect(() => {
        activitiesRef.current = activities;
    }, [activities]);

    const fetchData = useCallback(async (isRefreshing = false) => {
        setError(null);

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
                setError('Sign in to view your activity.');
                setLoading(false);
                setRefreshing(false);
                return;
            }

            // 60-day window (was 30). A bank-statement import backfills roughly
            // the last 35 days of itemized rows, dated when they actually
            // happened — and the statement itself is usually a few weeks old by
            // the time it's exported. A 30-day cutoff hid most of what the user
            // just imported, which reads as "the import did nothing".
            const windowStart = new Date();
            windowStart.setDate(windowStart.getDate() - 60);
            const windowStartISO = windowStart.toISOString();

            // Try to fetch from user_activity_feed view, fallback to transactions if view doesn't exist
            let activityItems: ActivityItem[] = [];

            const { data: feedData, error: feedError } = await supabase
                .from('user_activity_feed')
                .select('*')
                .eq('user_id', user.id)
                .gte('created_at', windowStartISO)
                .order('recorded_at', { ascending: false })
                .limit(100);

            if (feedError || !feedData) {
                if (feedError) {
                    console.warn('Activity feed view unavailable, falling back to transactions:', feedError.message);
                }

                // Fallback: fetch from transactions table directly.
                // Select only the columns we map and cap at 100 rows — without
                // the limit a heavy user pulls every in-window transaction into
                // one un-virtualized list (slow first paint + janky scroll).
                const { data: transactions, error: transactionsError } = await supabase
                    .from('transactions')
                    .select('id, amount, merchant, description, category, created_at, recorded_at')
                    .eq('user_id', user.id)
                    .gte('created_at', windowStartISO)
                    .order('recorded_at', { ascending: false })
                    .limit(100);

                if (transactionsError) {
                    console.error('Activity feed fallback failed:', transactionsError);
                    setError('Could not load activity. Please try again.');
                    return;
                }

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
                        recorded_at: t.recorded_at ?? t.created_at,
                    };
                });
            } else {
                // The view UNIONs live transactions with pot/goal *snapshots*
                // (entity created_at, current total). Those are not recordings —
                // actual pot/goal moves already exist as transactions — and they
                // shuffle the feed away from "order things were logged".
                const recordedRows = feedData.filter(item => item.type !== 'pot' && item.type !== 'goal');
                activityItems = recordedRows.map(item => {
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
                        recorded_at: item.recorded_at ?? item.created_at,
                        // select('*') → present once the view exposes it, undefined before.
                        exclude_from_budget: item.exclude_from_budget ?? null,
                    };
                });
            }

            // Newest-recorded first. The user_activity_feed view UNIONs
            // transactions with pot/goal snapshots and does not guarantee
            // recording order, so two same-day logs can come back oldest-first.
            activityItems = orderByRecordedAt(activityItems);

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

        } catch (err) {
            console.error('Error fetching activity feed:', err);
            setError('Could not load activity. Please try again.');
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

    const refetch = useCallback(() => {
        // Silent refresh when we already have rows; full loading state on retry
        // after an initial failure so the modal shows skeleton, not an empty list.
        fetchData(activitiesRef.current.length > 0);
    }, [fetchData]);

    return { activities, categorySpending, currencySymbol, loading, refreshing, refetch, error };
}
