// hooks/useGoalChatReceipts.ts
// Powers iMessage-style "Delivered / Read by N / Read" indicators on the
// sender's most-recent message inside a group goal chat.
//
// Members of a goal = owner (from `goals.user_id`) + everyone in
// `goal_contributors`, deduplicated, MINUS the viewer themselves.
//
// For the viewer's latest message in this goal, we compute:
//   readByCount = members where goal_chat_views.last_viewed_at >= message.created_at
//   totalOthers  = members.length

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export interface MessageReceipt {
    messageId: string;
    readByCount: number;
    totalOthers: number;
    /** 'delivered' (none read), 'partial' (some), 'read' (all). */
    state: 'delivered' | 'partial' | 'read';
}

interface GoalRow { user_id: string }
interface ContribRow { user_id: string }
interface ViewRow { user_id: string; last_viewed_at: string }

export function useGoalChatReceipts(goalId: string | null | undefined, latestOwnMessage: { id: string; created_at: string } | null) {
    const { user } = useAuth();
    const [memberIds, setMemberIds] = useState<string[] | null>(null);
    const [views, setViews] = useState<ViewRow[]>([]);
    const [loading, setLoading] = useState(false);

    // Load member ids once per goal — they rarely change during a session.
    useEffect(() => {
        let cancelled = false;
        if (!goalId || !user) {
            setMemberIds(null);
            return;
        }

        (async () => {
            setLoading(true);
            const [goalRes, contribRes] = await Promise.all([
                supabase.from('goals').select('user_id').eq('id', goalId).maybeSingle(),
                supabase.from('goal_contributors').select('user_id').eq('goal_id', goalId),
            ]);

            if (cancelled) return;

            const goalRow = goalRes.data as GoalRow | null;
            const contribs = (contribRes.data ?? []) as ContribRow[];

            const set = new Set<string>();
            if (goalRow?.user_id && goalRow.user_id !== user.id) set.add(goalRow.user_id);
            contribs.forEach((c) => {
                if (c.user_id && c.user_id !== user.id) set.add(c.user_id);
            });
            setMemberIds(Array.from(set));
            setLoading(false);
        })();

        return () => { cancelled = true; };
    }, [goalId, user]);

    const refresh = useCallback(async () => {
        if (!goalId || !user || !memberIds || memberIds.length === 0) {
            setViews([]);
            return;
        }
        const res = await supabase
            .from('goal_chat_views')
            .select('user_id, last_viewed_at')
            .eq('goal_id', goalId)
            .in('user_id', memberIds);
        setViews(((res.data ?? []) as ViewRow[]));
    }, [goalId, user, memberIds]);

    // Refetch views whenever the latest own message changes (i.e. user just sent).
    useEffect(() => {
        void refresh();
    }, [refresh, latestOwnMessage?.id]);

    // Realtime: refresh receipts when any member opens the chat (their
    // last_viewed_at upserts into goal_chat_views).
    useEffect(() => {
        if (!goalId || !memberIds || memberIds.length === 0) return;
        const channel = supabase
            .channel(`goal-chat-views-${goalId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_chat_views', filter: `goal_id=eq.${goalId}` },
                () => { void refresh(); },
            )
            .subscribe();
        return () => { supabase.removeChannel(channel); };
    }, [goalId, memberIds, refresh]);

    const receipt: MessageReceipt | null = useMemo(() => {
        if (!latestOwnMessage || !memberIds) return null;
        const totalOthers = memberIds.length;
        const messageTime = new Date(latestOwnMessage.created_at).getTime();
        const readByCount = views.filter(
            (v) => new Date(v.last_viewed_at).getTime() >= messageTime,
        ).length;
        let state: MessageReceipt['state'] = 'delivered';
        if (totalOthers === 0) state = 'delivered';
        else if (readByCount >= totalOthers) state = 'read';
        else if (readByCount > 0) state = 'partial';
        return { messageId: latestOwnMessage.id, readByCount, totalOthers, state };
    }, [latestOwnMessage, memberIds, views]);

    return { receipt, loading };
}

export function formatReceipt(receipt: MessageReceipt | null): string {
    if (!receipt) return '';
    if (receipt.totalOthers === 0) return 'Delivered';
    if (receipt.state === 'read') {
        return receipt.totalOthers === 1 ? 'Read' : `Read by ${receipt.totalOthers}`;
    }
    if (receipt.state === 'partial') {
        return `Read by ${receipt.readByCount} of ${receipt.totalOthers}`;
    }
    return 'Delivered';
}
