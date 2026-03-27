import { useCallback, useEffect, useState } from 'react';
import { DEMO_GOALS, USE_DEMO_DATA } from '../lib/demoData';
import { scheduleGoalReachedNotification } from '../lib/notificationService';
import { supabase } from '../lib/supabase';

export interface Goal {
    id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    created_at: string;
    percentage: number;
    is_top_goal: boolean;
    target_date?: string | null;
}

const IS_DEMO = __DEV__ && USE_DEMO_DATA;

export function useGoals() {
    const [goals, setGoals] = useState<Goal[]>(IS_DEMO ? DEMO_GOALS : []);
    const [loading, setLoading] = useState(!IS_DEMO);
    const [refreshing, setRefreshing] = useState(false);
    const [currencySymbol, setCurrencySymbol] = useState(IS_DEMO ? '£' : '$');
    const [currencyCode, setCurrencyCode] = useState(IS_DEMO ? 'GBP' : 'USD');

    const calculatePercentage = (current: number, target: number): number => {
        // Handle edge case where target is 0
        if (target <= 0) return 0;
        const percentage = (current / target) * 100;
        // Cap at 100%
        return Math.min(percentage, 100);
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
                setLoading(false);
                setRefreshing(false);
                return;
            }

            // Fetch profile for currency symbol
            const { data: profile } = await supabase
                .from('profiles')
                .select('currency_symbol, currency_code')
                .eq('id', user.id)
                .single();

            if (profile?.currency_symbol) {
                setCurrencySymbol(profile.currency_symbol);
            }
            if (profile?.currency_code) {
                setCurrencyCode(profile.currency_code);
            }

            const { data, error } = await supabase
                .from('goals')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Error fetching goals:', error);
                setLoading(false);
                setRefreshing(false);
                return;
            }

            const goalsWithPercentage: Goal[] = (data || []).map(goal => ({
                id: goal.id,
                name: goal.name || 'Untitled Goal',
                emoji: goal.emoji || '🎯',
                target_amount: Number(goal.target_amount) || 0,
                current_amount: Number(goal.current_amount) || 0,
                created_at: goal.created_at,
                percentage: calculatePercentage(
                    Number(goal.current_amount) || 0,
                    Number(goal.target_amount) || 0
                ),
                is_top_goal: goal.is_top_goal || false,
                target_date: goal.target_date || null,
            }));

            setGoals(goalsWithPercentage);
        } catch (error) {
            console.error('Error fetching goals:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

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

    const refetch = useCallback(() => fetchGoals(true), [fetchGoals]);

    return { goals, loading, refreshing, currencySymbol, currencyCode, refetch, addSavings, deleteGoal, setTopGoal };
}
