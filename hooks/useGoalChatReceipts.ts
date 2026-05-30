// hooks/useGoalChatReceipts.ts
// iMessage-style "Delivered / Read by N / Read" on the sender's latest bubble.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
    buildAllGoalMemberIds,
    computeMessageReceipt,
    extractUniqueMemberIdsFromGoalDetail,
    formatReceipt,
    type MessageReceipt,
    type OwnMessageForReceipt,
} from '../lib/goalChatReceipts';
import { supabase } from '../lib/supabase';

export type { MessageReceipt, OwnMessageForReceipt };
export { formatReceipt };

interface GoalRow { user_id: string }
interface ContribRow { user_id: string }
interface ViewRow { user_id: string; last_viewed_at: string }

export function useGoalChatReceipts(
    goalId: string | null | undefined,
    latestOwnMessage: OwnMessageForReceipt | null,
    chatParticipantIds: string[],
) {
    const { user } = useAuth();
    const [dbMemberIds, setDbMemberIds] = useState<string[] | null>(null);
    const [views, setViews] = useState<ViewRow[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;
        if (!goalId || !user) {
            setDbMemberIds(null);
            return;
        }

        (async () => {
            setLoading(true);
            const { data: detailData, error: detailError } = await supabase.rpc('get_shared_goal_detail', {
                p_goal_id: goalId,
            });

            if (cancelled) return;

            const detail = detailData as { error?: string; contributors?: Array<{ user_id?: string | null }> } | null;
            if (!detailError && detail && !detail.error) {
                const rpcMembers = extractUniqueMemberIdsFromGoalDetail(detail);
                if (rpcMembers.length > 0) {
                    setDbMemberIds(rpcMembers);
                    setLoading(false);
                    return;
                }
            }

            const [goalRes, contribRes] = await Promise.all([
                supabase.from('goals').select('user_id').eq('id', goalId).maybeSingle(),
                supabase.from('goal_contributors').select('user_id').eq('goal_id', goalId),
            ]);

            if (cancelled) return;

            const goalRow = goalRes.data as GoalRow | null;
            const contribs = (contribRes.data ?? []) as ContribRow[];
            setDbMemberIds(buildAllGoalMemberIds(
                goalRow?.user_id,
                contribs.map((c) => c.user_id),
            ));
            setLoading(false);
        })();

        return () => { cancelled = true; };
    }, [goalId, user]);

    const refresh = useCallback(async () => {
        if (!goalId || !user) {
            setViews([]);
            return;
        }
        const res = await supabase
            .from('goal_chat_views')
            .select('user_id, last_viewed_at')
            .eq('goal_id', goalId);
        setViews(((res.data ?? []) as ViewRow[]));
    }, [goalId, user]);

    useEffect(() => {
        void refresh();
    }, [refresh, latestOwnMessage?.id]);

    useEffect(() => {
        if (!goalId) return;
        const channel = supabase
            .channel(`goal-chat-views-${goalId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_chat_views', filter: `goal_id=eq.${goalId}` },
                () => { void refresh(); },
            )
            .subscribe();
        return () => { supabase.removeChannel(channel); };
    }, [goalId, refresh]);

    const receipt: MessageReceipt | null = useMemo(() => {
        if (!latestOwnMessage || !dbMemberIds) return null;
        return computeMessageReceipt(
            latestOwnMessage,
            dbMemberIds,
            chatParticipantIds,
            views,
            user?.id,
        );
    }, [latestOwnMessage, dbMemberIds, chatParticipantIds, views, user?.id]);

    return { receipt, loading };
}
