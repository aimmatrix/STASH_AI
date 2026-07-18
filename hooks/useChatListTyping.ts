// hooks/useChatListTyping.ts
// Subscribes to the SAME per-goal typing broadcast channels as `useGroupTyping`
// (one channel per visible goal — `group-chat-typing:<goalId>`) and tracks
// which goal IDs have any non-self typers right now. Channels are
// added/removed as `goalIds` changes; the dependency is a stable joined key
// (not the array reference) so an unrelated re-render doesn't tear down and
// re-subscribe every channel.
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
    __TYPING_EVENT__,
    __TYPING_TTL_MS__,
    __typingChannelName__,
} from './useGroupTyping';

export function useChatListTyping(goalIds: string[], myUserId: string | null | undefined) {
    const [typingByGoal, setTypingByGoal] = useState<Record<string, number>>({});
    const goalIdsKey = goalIds.join(',');

    // Prune
    useEffect(() => {
        const t = setInterval(() => {
            const now = Date.now();
            setTypingByGoal((prev) => {
                let changed = false;
                const next: Record<string, number> = {};
                Object.entries(prev).forEach(([gid, at]) => {
                    if (now - at < __TYPING_TTL_MS__) next[gid] = at;
                    else changed = true;
                });
                return changed ? next : prev;
            });
        }, 800);
        return () => clearInterval(t);
    }, []);

    useEffect(() => {
        const ids = goalIdsKey ? goalIdsKey.split(',') : [];
        const channels = ids.map((goalId) =>
            supabase
                .channel(__typingChannelName__(goalId), { config: { broadcast: { self: false } } })
                .on('broadcast', { event: __TYPING_EVENT__ }, (payload: any) => {
                    const entry = payload?.payload as { user_id?: string; goal_id?: string | null; at?: number } | null;
                    if (!entry?.user_id) return;
                    if (myUserId && entry.user_id === myUserId) return;
                    // Belt-and-braces: channel is already scoped to `goalId`.
                    if (entry.goal_id && entry.goal_id !== goalId) return;
                    setTypingByGoal((prev) => ({ ...prev, [goalId]: Date.now() }));
                })
                .subscribe()
        );

        return () => {
            channels.forEach((ch) => supabase.removeChannel(ch));
        };
    }, [goalIdsKey, myUserId]);

    const result = useMemo(() => ({
        isTyping: (goalId: string) => Boolean(typingByGoal[goalId]),
    }), [typingByGoal]);

    return result;
}
