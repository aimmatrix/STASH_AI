// hooks/useUnreadChatGroupCount.ts
// Counts the number of GROUP CHATS that have at least one unread message for
// the current user. Powers the Chat-tab badge — the rule is "count groups not
// messages", so a group with 50 unread counts as 1, two groups each with 5
// unread counts as 2.
//
// Atlas / Solon assistants are deliberately excluded: their unread state is
// already visible on the Chat list itself; the bottom-nav badge is reserved
// for true social activity (group chats).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { useGoals } from './useGoals';
import { supabase } from '../lib/supabase';

/**
 * How long a computed badge count stays "fresh enough" to skip a refocus
 * recompute. The realtime channel below pushes changes as they happen, so this
 * only bounds the belt-and-braces refocus path.
 */
const UNREAD_FRESHNESS_MS = 60_000;

interface GoalChatMessageRow {
    goal_id: string;
    sender_id: string;
    created_at: string;
}
interface GoalChatViewRow {
    goal_id: string;
    user_id: string;
    last_viewed_at: string;
}

export function useUnreadChatGroupCount(): { count: number; refresh: () => void } {
    const { user } = useAuth();
    const { goals } = useGoals();
    const [count, setCount] = useState(0);
    /** When the count was last recomputed — gates the refocus recompute below. */
    const lastComputedAtRef = useRef(0);

    const compute = useCallback(async () => {
        lastComputedAtRef.current = Date.now();

        if (!user) {
            setCount(0);
            return;
        }

        const sharedGoalIds = (goals ?? []).filter((g) => g.is_shared).map((g) => g.id);
        if (sharedGoalIds.length === 0) {
            setCount(0);
            return;
        }

        const [msgsRes, viewsRes] = await Promise.all([
            supabase
                .from('goal_chat_messages')
                .select('goal_id, sender_id, created_at')
                .in('goal_id', sharedGoalIds)
                .order('created_at', { ascending: false }),
            supabase
                .from('goal_chat_views')
                .select('goal_id, user_id, last_viewed_at')
                .eq('user_id', user.id)
                .in('goal_id', sharedGoalIds),
        ]);

        const messages = (msgsRes.data ?? []) as GoalChatMessageRow[];
        const views = (viewsRes.data ?? []) as GoalChatViewRow[];

        const latestPerGoal = new Map<string, GoalChatMessageRow>();
        messages.forEach((row) => {
            if (!latestPerGoal.has(row.goal_id)) latestPerGoal.set(row.goal_id, row);
        });

        const myViewByGoal = new Map<string, number>();
        views.forEach((v) => {
            myViewByGoal.set(v.goal_id, new Date(v.last_viewed_at).getTime());
        });

        let unreadGroups = 0;
        sharedGoalIds.forEach((goalId) => {
            const latest = latestPerGoal.get(goalId);
            if (!latest) return;
            if (latest.sender_id === user.id) return; // I sent the latest → not unread
            const myViewMs = myViewByGoal.get(goalId) ?? 0;
            const latestMs = new Date(latest.created_at).getTime();
            if (myViewMs < latestMs) unreadGroups += 1;
        });

        setCount(unreadGroups);
    }, [user, goals]);

    // `compute` changes identity on every goals refetch (the `goals` array is a
    // fresh reference each time). Reading it through a ref keeps the effects
    // below stable, so they are driven by what actually changed rather than by
    // callback identity.
    const computeRef = useRef(compute);
    computeRef.current = compute;

    // Recompute only when the SET of shared goals actually changes — not on
    // every useGoals refetch that returns an equivalent list.
    const sharedGoalIdsKey = (goals ?? [])
        .filter((g) => g.is_shared)
        .map((g) => g.id)
        .sort()
        .join(',');

    useEffect(() => {
        void computeRef.current();
    }, [user, sharedGoalIdsKey]);

    // This hook is mounted by the tab layout, so this fires whenever the tab
    // group regains focus (e.g. popping back from a pushed screen). The badge
    // is already kept live by the realtime channel below, so recompute only
    // when the cached count is old enough to be worth a round trip.
    useFocusEffect(useCallback(() => {
        if (Date.now() - lastComputedAtRef.current < UNREAD_FRESHNESS_MS) return;
        void computeRef.current();
    }, []));

    // Live updates: refetch whenever a relevant table changes.
    // Depends on `user` only — using `compute` here tore down and re-subscribed
    // the websocket on every goals refetch.
    useEffect(() => {
        if (!user) return;
        const channel = supabase
            .channel(`unread-chat-${user.id}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'goal_chat_messages' },
                () => { void computeRef.current(); },
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_chat_views', filter: `user_id=eq.${user.id}` },
                () => { void computeRef.current(); },
            )
            .subscribe();
        return () => { supabase.removeChannel(channel); };
    }, [user]);

    return { count, refresh: compute };
}
