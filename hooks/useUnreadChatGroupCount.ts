// hooks/useUnreadChatGroupCount.ts
// Counts the number of GROUP CHATS that have at least one unread message for
// the current user. Powers the Chat-tab badge — the rule is "count groups not
// messages", so a group with 50 unread counts as 1, two groups each with 5
// unread counts as 2.
//
// Atlas / Solon assistants are deliberately excluded: their unread state is
// already visible on the Chat list itself; the bottom-nav badge is reserved
// for true social activity (group chats).
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { useGoals } from './useGoals';
import { supabase } from '../lib/supabase';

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

    const compute = useCallback(async () => {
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

    useEffect(() => {
        void compute();
    }, [compute]);

    useFocusEffect(useCallback(() => {
        void compute();
    }, [compute]));

    // Live updates: refetch whenever a relevant table changes.
    useEffect(() => {
        if (!user) return;
        const channel = supabase
            .channel(`unread-chat-${user.id}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'goal_chat_messages' },
                () => { void compute(); },
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_chat_views', filter: `user_id=eq.${user.id}` },
                () => { void compute(); },
            )
            .subscribe();
        return () => { supabase.removeChannel(channel); };
    }, [user, compute]);

    return { count, refresh: compute };
}
