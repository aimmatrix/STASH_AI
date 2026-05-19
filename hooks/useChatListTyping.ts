// hooks/useChatListTyping.ts
// Subscribes to the SAME global typing broadcast channel as `useGroupTyping`
// and tracks which goal IDs have any non-self typers right now. Uses ONE
// channel for the whole chat list (not one-per-goal) so we never collide with
// the in-chat hook's subscription.
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
    __TYPING_CHANNEL__,
    __TYPING_EVENT__,
    __TYPING_TTL_MS__,
} from './useGroupTyping';

export function useChatListTyping(goalIds: string[], myUserId: string | null | undefined) {
    const [typingByGoal, setTypingByGoal] = useState<Record<string, number>>({});
    const goalIdsRef = useRef<Set<string>>(new Set(goalIds));

    // Keep the latest goalIds available to the broadcast handler without
    // re-subscribing on every list change — re-subscribing causes the same
    // channel-collision symptoms we're trying to avoid.
    useEffect(() => {
        goalIdsRef.current = new Set(goalIds);
    }, [goalIds]);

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
        const channel = supabase
            .channel(__TYPING_CHANNEL__, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: __TYPING_EVENT__ }, (payload: any) => {
                const entry = payload?.payload as { user_id?: string; goal_id?: string | null; at?: number } | null;
                if (!entry?.user_id || !entry.goal_id) return;
                if (myUserId && entry.user_id === myUserId) return;
                if (!goalIdsRef.current.has(entry.goal_id)) return;
                setTypingByGoal((prev) => ({ ...prev, [entry.goal_id as string]: Date.now() }));
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [myUserId]);

    const result = useMemo(() => ({
        isTyping: (goalId: string) => Boolean(typingByGoal[goalId]),
    }), [typingByGoal]);

    return result;
}
