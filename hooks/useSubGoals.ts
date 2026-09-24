import { useCallback, useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { useInstanceTopic } from '../lib/realtimeTopic';
import { supabase } from '../lib/supabase';
import { emitGoalsChanged, GOALS_CHANGED_EVENT } from '../lib/goals';

export interface SubGoal {
    sub_goal_id: string;
    name: string;
    target_amount: number | null;
    current_amount: number;
}

interface UseSubGoalsReturn {
    subGoals: SubGoal[];
    loading: boolean;
    error: string | null;
    refetch: () => Promise<void>;
    create: (name: string, targetAmount?: number | null) => Promise<string>;
    update: (
        subGoalId: string,
        patch: { name?: string; targetAmount?: number | null },
    ) => Promise<void>;
    remove: (subGoalId: string) => Promise<void>;
}

export function useSubGoals(parentGoalId: string | null | undefined): UseSubGoalsReturn {
    const [subGoals, setSubGoals] = useState<SubGoal[]>([]);
    const [loading, setLoading] = useState<boolean>(Boolean(parentGoalId));
    const [error, setError] = useState<string | null>(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const fetchAll = useCallback(async () => {
        if (!parentGoalId) {
            setSubGoals([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        const { data, error: rpcErr } = await supabase.rpc('get_sub_goal_progress', {
            p_parent_goal_id: parentGoalId,
        });
        if (!mountedRef.current) return;
        if (rpcErr) {
            setError(rpcErr.message ?? 'sub_goals_fetch_failed');
            setSubGoals([]);
        } else {
            setError(null);
            setSubGoals((data ?? []) as SubGoal[]);
        }
        setLoading(false);
    }, [parentGoalId]);

    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    // Cross-instance event sync — when ANY useSubGoals (or any other hook) fires
    // `emitGoalsChanged({ reason: 'sub_goal_changed', goalId: <parent> })`,
    // every instance pointing at the same parent refetches immediately. This is
    // the instant-update path; the realtime backstop below covers cross-device.
    useEffect(() => {
        if (!parentGoalId) return;
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, (payload: { reason?: string; goalId?: string }) => {
            if (!payload) return;
            if (payload.reason !== 'sub_goal_changed' && payload.reason !== 'contribution_changed') return;
            // Match on parentGoalId OR no goalId at all (broad invalidation).
            if (payload.goalId && payload.goalId !== parentGoalId) return;
            fetchAll();
        });
        return () => sub.remove();
    }, [parentGoalId, fetchAll]);

    // Realtime backstop — any change to a sub-goal of this parent triggers a refetch.
    // Per-instance: the goal screen and its sub-goal list/sheet use this hook together.
    const realtimeTopic = useInstanceTopic(`sub-goals-${parentGoalId ?? ''}`);
    useEffect(() => {
        if (!parentGoalId) return;
        const channel = supabase
            .channel(realtimeTopic)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'goals',
                    filter: `parent_goal_id=eq.${parentGoalId}`,
                },
                () => {
                    fetchAll();
                },
            )
            // Also refetch when a contribution earmarks/un-earmarks against any sub-goal of this parent
            // (covers the case where another member contributes from a different device).
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'goal_contributions',
                    filter: `goal_id=eq.${parentGoalId}`,
                },
                () => {
                    fetchAll();
                },
            )
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [parentGoalId, fetchAll, realtimeTopic]);

    const create = useCallback(
        async (name: string, targetAmount?: number | null): Promise<string> => {
            if (!parentGoalId) throw new Error('parent_goal_id required');
            const { data, error: rpcErr } = await supabase.rpc('create_sub_goal', {
                p_parent_goal_id: parentGoalId,
                p_name: name,
                p_target_amount: targetAmount ?? null,
            });
            if (rpcErr) throw new Error(rpcErr.message);
            await fetchAll();
            emitGoalsChanged({ reason: 'sub_goal_changed', goalId: parentGoalId });
            return data as string;
        },
        [parentGoalId, fetchAll],
    );

    const update = useCallback(
        async (
            subGoalId: string,
            patch: { name?: string; targetAmount?: number | null },
        ) => {
            const { error: rpcErr } = await supabase.rpc('update_sub_goal', {
                p_sub_goal_id: subGoalId,
                p_name: patch.name ?? null,
                p_target_amount: patch.targetAmount === undefined ? null : patch.targetAmount,
            });
            if (rpcErr) throw new Error(rpcErr.message);
            await fetchAll();
            if (parentGoalId) emitGoalsChanged({ reason: 'sub_goal_changed', goalId: parentGoalId });
        },
        [fetchAll, parentGoalId],
    );

    const remove = useCallback(
        async (subGoalId: string) => {
            const { error: rpcErr } = await supabase.rpc('delete_sub_goal', {
                p_sub_goal_id: subGoalId,
            });
            if (rpcErr) throw new Error(rpcErr.message);
            await fetchAll();
            if (parentGoalId) emitGoalsChanged({ reason: 'sub_goal_changed', goalId: parentGoalId });
        },
        [fetchAll, parentGoalId],
    );

    return {
        subGoals,
        loading,
        error,
        refetch: fetchAll,
        create,
        update,
        remove,
    };
}
