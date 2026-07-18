// hooks/useGroupTyping.ts
// Lightweight typing presence for a single goal chat.
// Scoped to a per-goal Supabase Realtime broadcast channel
// (`group-chat-typing:<goalId>`) so unrelated goals never receive each
// other's typing broadcasts. `useChatListTyping` subscribes to the SAME
// per-goal channel naming (one channel per visible goal) rather than one
// shared global channel — that's what originally avoided the "chat-list hook
// and in-chat hook both subscribe to the same name and one unmount tears the
// other down" collision; scoping by goal id keeps that guarantee while also
// stopping every open chat from broadcasting to every other goal's peers.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

interface ProfileLite {
    id: string;
    nickname?: string | null;
    username?: string | null;
    full_name?: string | null;
    email_prefix?: string | null;
}

interface TypingEntry {
    user_id: string;
    goal_id?: string | null;
    name?: string | null;
    at: number;
}

interface ActiveEntry {
    at: number;
    name: string | null;
}

const TYPING_TTL_MS = 4000;
const PING_INTERVAL_MS = 1800;
const TYPING_CHANNEL_PREFIX = 'group-chat-typing';
const TYPING_EVENT = 'typing';

function typingChannelName(goalId: string): string {
    return `${TYPING_CHANNEL_PREFIX}:${goalId}`;
}

export function useGroupTyping(
    goalId: string | null | undefined,
    myUserId: string | null | undefined,
    profiles: Record<string, ProfileLite>,
    myName?: string | null,
) {
    const [active, setActive] = useState<Record<string, ActiveEntry>>({});
    const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
    const lastPingRef = useRef<number>(0);

    // Prune expired typers every second.
    useEffect(() => {
        const t = setInterval(() => {
            const now = Date.now();
            setActive((prev) => {
                let changed = false;
                const next: Record<string, ActiveEntry> = {};
                Object.entries(prev).forEach(([uid, entry]) => {
                    if (now - entry.at < TYPING_TTL_MS) {
                        next[uid] = entry;
                    } else {
                        changed = true;
                    }
                });
                return changed ? next : prev;
            });
        }, 800);
        return () => clearInterval(t);
    }, []);

    useEffect(() => {
        if (!goalId) return;
        const channel = supabase
            .channel(typingChannelName(goalId), { config: { broadcast: { self: false } } })
            .on('broadcast', { event: TYPING_EVENT }, (payload: any) => {
                const entry = (payload?.payload ?? null) as TypingEntry | null;
                if (!entry || !entry.user_id) return;
                // Channel is already scoped to this goal — this is belt-and-braces
                // in case a stray payload without a matching goal_id ever lands here.
                if (entry.goal_id && entry.goal_id !== goalId) return;
                if (myUserId && entry.user_id === myUserId) return;
                const incomingName = entry.name && String(entry.name).trim() ? String(entry.name).trim() : null;
                setActive((prev) => ({
                    ...prev,
                    [entry.user_id]: { at: Date.now(), name: incomingName ?? prev[entry.user_id]?.name ?? null },
                }));
            })
            .subscribe();
        channelRef.current = channel;
        return () => {
            supabase.removeChannel(channel);
            channelRef.current = null;
        };
    }, [goalId, myUserId]);

    const ping = useCallback(() => {
        if (!goalId || !myUserId) return;
        const now = Date.now();
        if (now - lastPingRef.current < PING_INTERVAL_MS) return;
        lastPingRef.current = now;
        const ch = channelRef.current;
        if (!ch) return;
        const cleanName = myName ? String(myName).trim() : null;
        void ch.send({
            type: 'broadcast',
            event: TYPING_EVENT,
            payload: { user_id: myUserId, goal_id: goalId, name: cleanName || null, at: now },
        });
    }, [goalId, myUserId, myName]);

    const typers = useMemo(() => {
        const ids = Object.keys(active);
        return ids.map((id) => {
            const entry = active[id];
            const p = profiles[id];
            const resolved =
                entry?.name ||
                p?.nickname ||
                p?.username ||
                p?.full_name ||
                p?.email_prefix ||
                null;
            return { id, name: resolved ? String(resolved).trim() : 'Someone' };
        });
    }, [active, profiles]);

    return { typers, ping, isAnyoneTyping: typers.length > 0 };
}

// Exported so the chat-list hook can subscribe to the SAME per-goal channel
// naming + event name (one channel per visible goal, not one shared global one).
export const __TYPING_CHANNEL_PREFIX__ = TYPING_CHANNEL_PREFIX;
export const __typingChannelName__ = typingChannelName;
export const __TYPING_EVENT__ = TYPING_EVENT;
export const __TYPING_TTL_MS__ = TYPING_TTL_MS;
