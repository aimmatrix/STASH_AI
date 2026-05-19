/**
 * hooks/useGoalChat.ts
 *
 * Single chokepoint for goal-chat data + send (phase 02, plan 08).
 *
 * Loads messages via the server-gated `goal_chat_fetch` RPC (which returns
 * `{ messages, capped }`), subscribes to realtime INSERT/DELETE events on
 * `goal_chat_messages` filtered by `goal_id` while the screen is mounted
 * (D-11), supports pagination via `loadOlder()`, sends new messages with
 * optimistic UI, and exposes the server-derived `capped` flag so the UI
 * can decide when to surface the Pro upsell.
 *
 * The server enforces the 50-message cap for non-Pro callers — this hook
 * does NOT branch on tier, it just plumbs the cursor and the capped flag.
 *
 * Realtime channel pattern mirrors `hooks/useGoals.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

export interface ChatMessage {
    id: string;
    goal_id: string;
    sender_id: string;
    body: string;
    created_at: string;   // ISO
    pending?: boolean;     // optimistic
    // AI-summon support: when set, this message was authored by an AI assistant
    // (Atlas / Solon) invoked via @atlas / @solon in the group chat.
    ai_persona?: 'atlas' | 'solon' | null;
    invoked_by_user_id?: string | null;
}

// Matches server v_limit for Pro callers in goal_chat_fetch.
export const PAGE_SIZE = 200;

interface GoalChatFetchPayload {
    messages?: ChatMessage[];
    capped?: boolean;
}

interface UseGoalChatReturn {
    messages: ChatMessage[];     // sorted DESC (newest first) — match server output and FlatList-inverted UI
    loading: boolean;
    loadingOlder: boolean;
    sending: boolean;
    error: string | null;
    hasMore: boolean;
    capped: boolean;             // server says non-Pro caller AND >50 messages total
    refetch: () => Promise<void>;
    loadOlder: () => Promise<void>;
    send: (body: string) => Promise<void>;
    // Insert an AI assistant reply attributed to the calling user (so RLS
    // passes). `persona` distinguishes Atlas vs Solon for rendering.
    sendAiReply: (body: string, persona: 'atlas' | 'solon') => Promise<void>;
}

export function useGoalChat(goalId: string | null | undefined): UseGoalChatReturn {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [loading, setLoading] = useState<boolean>(Boolean(goalId));
    const [loadingOlder, setLoadingOlder] = useState<boolean>(false);
    const [sending, setSending] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState<boolean>(true);
    const [capped, setCapped] = useState<boolean>(false);

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const mergeNew = useCallback((incoming: ChatMessage[]) => {
        setMessages((prev) => {
            const ids = new Set(prev.map((m) => m.id));
            const additions = incoming.filter((m) => !ids.has(m.id));
            const merged = [...prev, ...additions];
            merged.sort((a, b) => b.created_at.localeCompare(a.created_at));
            return merged;
        });
    }, []);

    const refetch = useCallback(async () => {
        if (!goalId) {
            setMessages([]);
            setLoading(false);
            setCapped(false);
            return;
        }
        setLoading(true);
        const { data, error: rpcErr } = await supabase.rpc('goal_chat_fetch', {
            p_goal_id: goalId,
            p_before_ts: null,
        });
        if (!mountedRef.current) return;
        if (rpcErr) {
            setError(rpcErr.message);
            setMessages([]);
            setHasMore(false);
            setCapped(false);
        } else {
            const payload = (data ?? {}) as GoalChatFetchPayload;
            const rows = (payload.messages ?? []) as ChatMessage[];
            setMessages([...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)));
            setHasMore(rows.length >= PAGE_SIZE);
            setCapped(Boolean(payload.capped));
            setError(null);
        }
        setLoading(false);
    }, [goalId]);

    const loadOlder = useCallback(async () => {
        if (!goalId || loadingOlder || !hasMore) return;
        const oldest = messages[messages.length - 1];
        if (!oldest) return;
        setLoadingOlder(true);
        const { data, error: rpcErr } = await supabase.rpc('goal_chat_fetch', {
            p_goal_id: goalId,
            p_before_ts: oldest.created_at,
        });
        if (!mountedRef.current) return;
        if (rpcErr) {
            setError(rpcErr.message);
            setHasMore(false);
        } else {
            const payload = (data ?? {}) as GoalChatFetchPayload;
            const rows = (payload.messages ?? []) as ChatMessage[];
            mergeNew(rows);
            if (rows.length < PAGE_SIZE) setHasMore(false);
            // capped can flip true after pagination reveals the cap is biting; keep it sticky-true once set.
            if (payload.capped) setCapped(true);
        }
        setLoadingOlder(false);
    }, [goalId, loadingOlder, hasMore, messages, mergeNew]);

    const send = useCallback(
        async (body: string) => {
            const trimmed = body.trim();
            if (!goalId || !userId || !trimmed || trimmed.length > 2000) return;
            setSending(true);

            const optimisticId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const optimistic: ChatMessage = {
                id: optimisticId,
                goal_id: goalId,
                sender_id: userId,
                body: trimmed,
                created_at: new Date().toISOString(),
                pending: true,
            };
            // Optimistic prepend MUST happen before awaiting the insert (D-11 UX).
            setMessages((prev) => [optimistic, ...prev]);

            const { error: insErr } = await supabase
                .from('goal_chat_messages')
                .insert({ goal_id: goalId, sender_id: userId, body: trimmed });

            if (!mountedRef.current) return;
            setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
            if (insErr) {
                setError(insErr.message);
            } else {
                setError(null);
            }
            setSending(false);
        },
        [goalId, userId],
    );

    const sendAiReply = useCallback(
        async (body: string, persona: 'atlas' | 'solon') => {
            const trimmed = (body ?? '').trim();
            // Cap AI replies to body limit; truncate gracefully.
            const safeBody = trimmed.length > 2000 ? `${trimmed.slice(0, 1990)}…` : trimmed;
            if (!goalId || !userId || !safeBody) return;

            const { error: insErr } = await supabase
                .from('goal_chat_messages')
                .insert({
                    goal_id: goalId,
                    sender_id: userId,             // RLS uses caller; reply attributed to invoking user
                    body: safeBody,
                    ai_persona: persona,
                    invoked_by_user_id: userId,
                });

            if (!mountedRef.current) return;
            if (insErr) setError(insErr.message);
        },
        [goalId, userId],
    );

    // Initial load
    useEffect(() => {
        refetch();
    }, [refetch]);

    // Realtime subscription — mounted lifecycle only (D-11).
    useEffect(() => {
        if (!goalId) return;
        const channel = supabase
            .channel(`goal-chat-${goalId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'goal_chat_messages', filter: `goal_id=eq.${goalId}` },
                (payload) => {
                    const row = (((payload as unknown) as { new?: ChatMessage } | null)?.new ?? null) as ChatMessage | null;
                    if (!row) return;
                    setMessages((prev) => {
                        if (prev.some((m) => m.id === row.id)) return prev;
                        const next = [row, ...prev];
                        next.sort((a, b) => b.created_at.localeCompare(a.created_at));
                        return next;
                    });
                },
            )
            .on(
                'postgres_changes',
                { event: 'DELETE', schema: 'public', table: 'goal_chat_messages', filter: `goal_id=eq.${goalId}` },
                (payload) => {
                    const oldId = ((payload as { old?: { id?: string } } | null)?.old)?.id;
                    if (!oldId) return;
                    setMessages((prev) => prev.filter((m) => m.id !== oldId));
                },
            )
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [goalId]);

    return useMemo(
        () => ({
            messages,
            loading,
            loadingOlder,
            sending,
            error,
            hasMore,
            capped,
            refetch,
            loadOlder,
            send,
            sendAiReply,
        }),
        [messages, loading, loadingOlder, sending, error, hasMore, capped, refetch, loadOlder, send, sendAiReply],
    );
}
