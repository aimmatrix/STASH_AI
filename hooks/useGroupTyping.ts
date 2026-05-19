// hooks/useGroupTyping.ts
// Lightweight typing presence for a single goal chat.
// Uses ONE global Supabase Realtime broadcast channel ('group-chat-typing')
// for the whole app — every peer subscribes to the same channel and the
// `goal_id` lives inside the payload. This avoids the per-goal channel
// sharing collision where the chat-list hook and the in-chat hook both
// subscribe to `goal-typing-<id>` and one unmount tears the other down.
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
const TYPING_CHANNEL = 'group-chat-typing';
const TYPING_EVENT = 'typing';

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
            .channel(TYPING_CHANNEL, { config: { broadcast: { self: false } } })
            .on('broadcast', { event: TYPING_EVENT }, (payload: any) => {
                const entry = (payload?.payload ?? null) as TypingEntry | null;
                if (!entry || !entry.user_id) return;
                // Filter to the goal we're rendering. Sender includes goal_id;
                // older clients without it broadcast on the legacy per-goal
                // channel, but we accept those too if they reach us here.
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

// Exported so the chat-list hook can use the SAME channel/event names.
export const __TYPING_CHANNEL__ = TYPING_CHANNEL;
export const __TYPING_EVENT__ = TYPING_EVENT;
export const __TYPING_TTL_MS__ = TYPING_TTL_MS;
