import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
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

    // Invalidation from OUTSIDE this hook — a contribution earmarked against a
    // sub-goal, a sub-goal edited from somewhere else — arrives as a
    // `GOALS_CHANGED_EVENT` and refetches immediately. This is the instant path;
    // the realtime effect below is the cross-device backstop.
    //
    // It used to double as fan-out BETWEEN instances of this hook, because the
    // goal detail screen mounted three of them. It no longer does: SubGoalList
    // and SubGoalBottomSheet are presentational now, so the screen owns the one
    // instance and hands the values down. The listener still earns its place
    // for the external emitters (`contribution_changed`, and broad
    // invalidations that carry no goalId at all).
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

    /**
     * Distinct per mounted instance, so two instances can never collide on one
     * topic — see the channel below.
     */
    const instanceId = useId();

    // Realtime backstop — any change to a sub-goal of this parent triggers a refetch.
    //
    // The topic carries `instanceId` because supabase-js DEDUPES `channel()` BY
    // TOPIC: a second caller is handed the FIRST caller's RealtimeChannel, its
    // `.on()` bindings are appended to that shared object, and its `.subscribe()`
    // silently no-ops because the channel is no longer `closed`. The server then
    // ACKs the join with fewer bindings than the client holds and realtime-js
    // errors the whole channel ("mismatch between server and client bindings"),
    // so TWO instances meant NO realtime rather than two — and the first to
    // unmount called `removeChannel` on the shared object, killing it for the
    // other. The goal detail screen used to mount three instances; that is fixed
    // at the source (the two child components no longer call this hook), but the
    // suffix keeps the collision unreachable even so, because nothing stops the
    // same goal being pushed twice — `app/(tabs)/goals/index.tsx` pushes
    // `/(tabs)/goals/[id]` on a plain tap, and a double tap mounts two screens
    // for one id.
    useEffect(() => {
        if (!parentGoalId) return;
        const channel = supabase
            .channel(`sub-goals-${parentGoalId}-${instanceId}`)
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
            // Without a status callback the failure above is completely
            // invisible: nothing throws, nothing logs, the rows just stop
            // updating. Cheap insurance against the next version of this bug.
            .subscribe((status) => {
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.warn(`[useSubGoals] realtime ${status} for parent ${parentGoalId}`);
                }
            });
        return () => {
            supabase.removeChannel(channel);
        };
    }, [parentGoalId, fetchAll, instanceId]);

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
