import { useCallback, useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import type { CurrencyCode } from '../constants/Currencies';
import { useCurrency } from '../context/CurrencyContext';
import { DEMO_GOALS, USE_DEMO_DATA } from '../lib/demoData';
import { convertAmount } from '../lib/exchangeRates';
import { GOALS_CHANGED_EVENT } from '../lib/goals';
import { scheduleGoalReachedNotification } from '../lib/notificationService';
import { supabase } from '../lib/supabase';

export interface Goal {
    id: string;
    user_id: string;
    name: string;
    emoji: string;
    /** Stored target amount, in `currency_code` (the goal's denomination). */
    target_amount: number;
    /** Stored current amount, in `currency_code` (the goal's denomination). */
    current_amount: number;
    created_at: string;
    percentage: number;
    is_top_goal: boolean;
    target_date?: string | null;
    is_shared: boolean;
    invite_code: string | null;
    /** ISO 4217 code the goal is denominated in. Set from creator's profile at create time. */
    currency_code: CurrencyCode;
    /** target_amount converted to the VIEWER's currency for display.
        Equal to target_amount when goal currency == viewer currency. */
    display_target_amount: number;
    /** current_amount converted to the VIEWER's currency for display.
        Equal to current_amount when goal currency == viewer currency. */
    display_current_amount: number;
    /** Currency the display_* fields are denominated in. Equal to viewer's
        currency when conversion succeeds; falls back to goal's currency when
        the FX rate is unavailable (no network and no cache). */
    display_currency_code: CurrencyCode;
    /** Rate used for goal_currency → display_currency conversion. 1 when
        currencies match or conversion fell back. */
    display_exchange_rate: number;
}

const IS_DEMO = __DEV__ && USE_DEMO_DATA;

interface GoalRow {
    id: string;
    user_id: string;
    name: string | null;
    emoji: string | null;
    target_amount: number | string | null;
    current_amount: number | string | null;
    created_at: string;
    is_top_goal: boolean | null;
    target_date?: string | null;
    is_shared?: boolean | null;
    invite_code?: string | null;
    currency_code?: string | null;
}

interface GoalMembershipRow {
    goal_id: string;
    joined_at: string;
}

export function useGoals() {
    const [goals, setGoals] = useState<Goal[]>(IS_DEMO ? DEMO_GOALS : []);
    const [loading, setLoading] = useState(!IS_DEMO);
    const [refreshing, setRefreshing] = useState(false);
    // Viewer's own profile currency — used as the DEFAULT for newly-created
    // goals and as the TARGET currency the goal totals are converted into
    // for display. Each individual Goal carries its own `currency_code` (the
    // creator's currency at create time) so cross-region math stays coherent.
    const [currencySymbol, setCurrencySymbol] = useState(IS_DEMO ? '£' : '$');
    const [currencyCode, setCurrencyCode] = useState<CurrencyCode>(IS_DEMO ? 'GBP' : 'USD' as CurrencyCode);
    const [viewerUserId, setViewerUserId] = useState<string | null>(null);
    // Pull viewer's live currency from CurrencyContext so that switching
    // currency in Settings re-runs FX conversion without a stale display.
    const { currencyCode: liveViewerCurrency, conversionVersion } = useCurrency();

    const calculatePercentage = (current: number | null | undefined, target: number | null | undefined): number => {
        const t = Number(target) || 0;
        const c = Number(current) || 0;
        if (t <= 0) return 0;
        return Math.min((c / t) * 100, 100);
    };

    // ... (rest of the code)

    const fetchGoals = useCallback(async (isRefreshing = false) => {
        if (IS_DEMO) return; // Demo mode — skip all network calls

        if (isRefreshing) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        try {
            const { data: { user } } = await supabase.auth.getUser();

            if (!user) {
                setViewerUserId(null);
                setGoals([]);
                setLoading(false);
                setRefreshing(false);
                return;
            }

            setViewerUserId(user.id);

            const [
                { data: profile },
                { data: visibleGoals, error: goalsError },
                { data: contributorRows, error: contributorError },
            ] = await Promise.all([
                supabase
                    .from('profiles')
                    .select('currency_symbol, currency_code')
                    .eq('id', user.id)
                    .maybeSingle(),
                supabase
                    .from('goals')
                    .select('*')
                    .order('created_at', { ascending: false }),
                supabase
                    .from('goal_contributors')
                    .select('goal_id, joined_at')
                    .eq('user_id', user.id),
            ]);

            if (profile?.currency_symbol) {
                setCurrencySymbol(profile.currency_symbol);
            }
            if (profile?.currency_code) {
                setCurrencyCode(profile.currency_code as CurrencyCode);
            }

            if (goalsError) {
                console.error('Error fetching goals:', goalsError);
                setLoading(false);
                setRefreshing(false);
                return;
            }

            if (contributorError) {
                console.error('Error fetching goal memberships:', contributorError);
            }

            const membershipByGoalId = new Map(
                ((contributorRows as GoalMembershipRow[] | null) || []).map((row) => [row.goal_id, row.joined_at])
            );

            const allGoals = ((visibleGoals as GoalRow[] | null) || [])
                .slice()
                .sort((a, b) => {
                    const aSortDate = a.user_id === user.id
                        ? a.created_at
                        : membershipByGoalId.get(a.id) || a.created_at;
                    const bSortDate = b.user_id === user.id
                        ? b.created_at
                        : membershipByGoalId.get(b.id) || b.created_at;

                    return new Date(bSortDate).getTime() - new Date(aSortDate).getTime();
                });

            // Prefer the LIVE viewer currency from CurrencyContext over the
            // profile snapshot — context updates immediately on a Settings
            // change while the profile row may lag a tick.
            const viewerCurrency = liveViewerCurrency
                || (profile?.currency_code as CurrencyCode)
                || currencyCode;

            const goalsBase = allGoals.map(goal => {
                const goalCurrency =
                    (goal.currency_code as CurrencyCode) || viewerCurrency;
                const targetAmt = Number(goal.target_amount) || 0;
                const currentAmt = Number(goal.current_amount) || 0;
                return {
                    id: goal.id,
                    user_id: goal.user_id,
                    name: goal.name || 'Untitled Goal',
                    emoji: goal.emoji || '🎯',
                    target_amount: targetAmt,
                    current_amount: currentAmt,
                    created_at: goal.created_at,
                    percentage: calculatePercentage(currentAmt, targetAmt),
                    is_top_goal: goal.is_top_goal || false,
                    target_date: goal.target_date || null,
                    is_shared: goal.is_shared || false,
                    invite_code: goal.invite_code || null,
                    // Goals created before the multi-currency migration may
                    // not have currency_code set — fall back to the viewer's
                    // currency (matches the pre-migration assumption that
                    // everything was treated as the viewer's currency).
                    currency_code: goalCurrency,
                };
            });

            // Convert each goal's amounts into the VIEWER's currency for
            // display. Goals already in viewer currency take a fast path with
            // rate=1. Cross-currency goals hit lib/exchangeRates which is
            // memoised + AsyncStorage-cached so this is cheap on warm runs.
            // If the FX rate is unavailable, we degrade gracefully by
            // displaying in the goal's own currency rather than refusing to
            // render — better to show £5,000 than a blank card.
            const goalsWithDisplay: Goal[] = await Promise.all(
                goalsBase.map(async (g) => {
                    if (g.currency_code === viewerCurrency) {
                        return {
                            ...g,
                            display_target_amount: g.target_amount,
                            display_current_amount: g.current_amount,
                            display_currency_code: viewerCurrency,
                            display_exchange_rate: 1,
                        };
                    }
                    const [tgt, curr] = await Promise.all([
                        convertAmount(g.target_amount, g.currency_code, viewerCurrency),
                        convertAmount(g.current_amount, g.currency_code, viewerCurrency),
                    ]);
                    if (!tgt || !curr) {
                        // No rate available — show original currency rather
                        // than a meaningless symbol-swap.
                        return {
                            ...g,
                            display_target_amount: g.target_amount,
                            display_current_amount: g.current_amount,
                            display_currency_code: g.currency_code,
                            display_exchange_rate: 1,
                        };
                    }
                    return {
                        ...g,
                        display_target_amount: tgt.converted,
                        display_current_amount: curr.converted,
                        display_currency_code: viewerCurrency,
                        display_exchange_rate: tgt.rate,
                    };
                }),
            );

            setGoals(goalsWithDisplay);
        } catch (error) {
            console.error('Error fetching goals:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [liveViewerCurrency]);

    const addSavings = useCallback(async (goalId: string, amount: number): Promise<boolean> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return false;

            // Get current goal
            const { data: goal, error: fetchError } = await supabase
                .from('goals')
                .select('current_amount, target_amount, name, emoji')
                .eq('id', goalId)
                .eq('user_id', user.id)
                .single();

            if (fetchError || !goal) {
                console.error('Error fetching goal:', fetchError);
                return false;
            }

            const newAmount = Number(goal.current_amount || 0) + amount;

            // Update the goal
            const { error: updateError } = await supabase
                .from('goals')
                .update({ current_amount: newAmount })
                .eq('id', goalId)
                .eq('user_id', user.id);

            if (updateError) {
                console.error('Error updating goal:', updateError);
                return false;
            }

            // Create a transaction for this saving event
            // This ensures it affects "Safe to Spend" and appears in Activity
            const { error: transactionError } = await supabase
                .from('transactions')
                .insert({
                    user_id: user.id,
                    amount: -Math.abs(amount), // Negative because it reduces safe-to-spend
                    merchant: `Saved to ${goal.name || 'Goal'}`,
                    category: 'Goal',
                    created_at: new Date().toISOString()
                });

            if (transactionError) {
                console.error('Error creating goal transaction:', transactionError);
                // We don't return false here because the goal WAS updated successfully.
                // In a perfect world we'd use a transaction (RPC) to ensure atomicity.
            }

            // Fire goal-reached notification if this top-up completes the goal
            const targetAmount = Number(goal.target_amount || 0);
            const wasIncomplete = Number(goal.current_amount || 0) < targetAmount;
            if (wasIncomplete && targetAmount > 0 && newAmount >= targetAmount) {
                scheduleGoalReachedNotification(
                    goal.name || 'Goal',
                    goal.emoji || '🎯',
                    goalId,
                ).catch(() => {});
            }

            // Refresh goals list
            await fetchGoals(true);
            return true;
        } catch (error) {
            console.error('Error adding savings:', error);
            return false;
        }
    }, [fetchGoals]);

    const deleteGoal = useCallback(async (goalId: string): Promise<boolean> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return false;

            const { error } = await supabase
                .from('goals')
                .delete()
                .eq('id', goalId)
                .eq('user_id', user.id);

            if (error) {
                console.error('Error deleting goal:', error);
                return false;
            }

            await fetchGoals(true);
            return true;
        } catch (error) {
            console.error('Error deleting goal:', error);
            return false;
        }
    }, [fetchGoals]);

    const setTopGoal = useCallback(async (goalId: string): Promise<boolean> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return false;

            // First, reset all goals to not be top goal
            await supabase
                .from('goals')
                .update({ is_top_goal: false })
                .eq('user_id', user.id);

            // Then set the selected goal as top goal
            const { error } = await supabase
                .from('goals')
                .update({ is_top_goal: true })
                .eq('id', goalId)
                .eq('user_id', user.id);

            if (error) {
                console.error('Error setting top goal:', error);
                return false;
            }

            await fetchGoals(true);
            return true;
        } catch (error) {
            console.error('Error setting top goal:', error);
            return false;
        }
    }, [fetchGoals]);

    useEffect(() => {
        fetchGoals();
    }, [fetchGoals]);

    // Re-run FX conversion when CurrencyContext signals a wallet conversion
    // (setCurrency() bumps conversionVersion). Without this, switching from
    // GBP→NGN in Settings leaves goal cards showing yesterday's display
    // amounts in the previous currency until the next refetch trigger.
    useEffect(() => {
        if (IS_DEMO) return;
        if (conversionVersion === 0) return; // skip initial mount
        fetchGoals(true);
    }, [conversionVersion, fetchGoals]);

    // Listen for goal-change events (e.g. created from the modal "new goal" screen,
    // where useFocusEffect on the parent may not re-fire on dismiss).
    useEffect(() => {
        if (IS_DEMO) return;
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, () => {
            fetchGoals(true);
        });
        return () => sub.remove();
    }, [fetchGoals]);

    // Realtime backstop: refetch whenever owned goals or shared-goal memberships change.
    useEffect(() => {
        if (IS_DEMO || !viewerUserId) return;

        const goalsChannel = supabase
            .channel(`goals-${viewerUserId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goals', filter: `user_id=eq.${viewerUserId}` },
                () => fetchGoals(true),
            )
            .subscribe();

        const membershipsChannel = supabase
            .channel(`goal-memberships-${viewerUserId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_contributors', filter: `user_id=eq.${viewerUserId}` },
                () => fetchGoals(true),
            )
            .subscribe();

        return () => {
            supabase.removeChannel(goalsChannel);
            supabase.removeChannel(membershipsChannel);
        };
    }, [fetchGoals, viewerUserId]);

    // For shared goals you joined but do not own, other members update the
    // creator's goal row, so listen to per-goal contribution activity as well.
    useEffect(() => {
        if (IS_DEMO || !viewerUserId) return;

        const joinedSharedGoalIds = goals
            .filter((goal) => goal.is_shared && goal.user_id !== viewerUserId)
            .map((goal) => goal.id);

        if (joinedSharedGoalIds.length === 0) return;

        const contributionChannels = joinedSharedGoalIds.map((goalId) => (
            supabase
                .channel(`goal-contributions-${viewerUserId}-${goalId}`)
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'goal_contributions', filter: `goal_id=eq.${goalId}` },
                    () => fetchGoals(true),
                )
                .subscribe()
        ));

        return () => {
            contributionChannels.forEach((channel) => {
                supabase.removeChannel(channel);
            });
        };
    }, [fetchGoals, goals, viewerUserId]);

    const refetch = useCallback(() => fetchGoals(true), [fetchGoals]);

    return { goals, loading, refreshing, currencySymbol, currencyCode, refetch, addSavings, deleteGoal, setTopGoal };
}
