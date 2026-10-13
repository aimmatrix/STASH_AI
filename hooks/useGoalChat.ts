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
import { AppState } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { useInstanceTopic } from '../lib/realtimeTopic';
import type { NearbyPlacesData } from '../lib/nearbyTypes';

// reply_to_message_id is a UUID column — guard against sentinel ids
// (`prompt-…`) the screen uses when the original row id isn't known yet.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * True when an insert failed purely because the column doesn't exist yet —
 * Postgres reports 42703, PostgREST's schema cache reports PGRST204, and older
 * stacks only ever surface the message text. Lets a client that ships ahead of
 * its migration degrade to the pre-migration behaviour instead of erroring.
 */
function isUndefinedColumnError(
    err: { code?: string | null; message?: string | null } | null,
    column: string,
): boolean {
    if (!err) return false;
    if (err.code === '42703' || err.code === 'PGRST204') return true;
    const msg = (err.message ?? '').toLowerCase();
    return msg.includes(column) && (msg.includes('column') || msg.includes('schema cache'));
}

// Snapshot of the message a reply is attached to. Frozen at send time so the
// quote survives deletion of the original.
export interface ReplySnapshot {
    body: string;
    sender_label: string;
    persona: 'atlas' | 'solon' | 'simulator' | null;
}

// One uploaded image/file riding along with a message. Files live in the
// private `goal-chat-attachments` storage bucket, namespaced by goal id.
export interface ChatAttachment {
    /** Storage object path: `<goalId>/<uuid>.<ext>` — used to mint signed URLs. */
    path: string;
    type: 'image' | 'file';
    name?: string | null;
    mime?: string | null;
    size?: number | null;   // bytes
    width?: number | null;  // image only (aspect ratio)
    height?: number | null; // image only
}

export interface ChatMessage {
    id: string;
    goal_id: string;
    sender_id: string;
    body: string;
    created_at: string;   // ISO
    pending?: boolean;     // optimistic
    // AI-summon support: when set, this message was authored by an AI assistant
    // (Atlas / Solon) invoked via @atlas / @solon in the group chat.
    ai_persona?: 'atlas' | 'solon' | 'simulator' | null;
    invoked_by_user_id?: string | null;
    // Reply threading. Both nullable. Snapshot is what we render — id is what
    // tap-to-jump uses to find the original in the current page.
    reply_to_message_id?: string | null;
    reply_to_snapshot?: ReplySnapshot | null;
    // Uploaded image/file attachments. Empty/absent for text-only messages.
    attachments?: ChatAttachment[] | null;
    // Nearby venue card for an AI reply that ran a Places search. Persisted on
    // the row (not held in the asking device's memory) because an @atlas reply
    // is read by every member — they all need the same card. Rendered verbatim
    // by PlacesCard; validate with normalizeNearbyPlacesData before use.
    places_data?: NearbyPlacesData | null;
}

export interface SendReplyContext {
    messageId: string;
    snapshot: ReplySnapshot;
}

// Safety-net poll while the chat is open. Realtime is the fast path; this
// catches anything it drops (socket asleep after backgrounding, a failed
// channel join) so a new message never waits for leave-and-come-back.
export const CATCH_UP_INTERVAL_MS = 4000;
const CATCH_UP_LIMIT = 50;

/** Insert `incoming` rows not already present (by id), newest first; drops a
 *  matching optimistic bubble of our own. Pure — exported for tests. */
export function mergeIncomingMessages(prev: ChatMessage[], incoming: ChatMessage[], userId: string | null): ChatMessage[] {
    const ids = new Set(prev.map((m) => m.id));
    const additions = incoming.filter((m) => m && m.id && !ids.has(m.id));
    if (additions.length === 0) return prev;
    let base = prev;
    for (const row of additions) {
        if (userId && row.sender_id === userId) {
            base = base.filter((m) => !(m.pending && m.body === row.body));
        }
    }
    const next = [...additions, ...base];
    next.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return next;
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
    send: (
        body: string,
        replyTo?: SendReplyContext | null,
        attachments?: ChatAttachment[],
    ) => Promise<void>;
    // Insert an AI assistant reply attributed to the calling user (so RLS
    // passes). `persona` distinguishes Atlas vs Solon for rendering.
    sendAiReply: (
        body: string,
        persona: 'atlas' | 'solon' | 'simulator',
        replyTo?: SendReplyContext | null,
        placesData?: NearbyPlacesData | null,
    ) => Promise<void>;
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
        async (
            body: string,
            replyTo?: SendReplyContext | null,
            attachments?: ChatAttachment[],
        ) => {
            const trimmed = body.trim();
            const atts = attachments ?? [];
            if (!goalId || !userId || trimmed.length > 2000) return;
            // Allow an empty body ONLY when at least one attachment rides along.
            if (!trimmed && atts.length === 0) return;
            setSending(true);

            const optimisticId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const optimistic: ChatMessage = {
                id: optimisticId,
                goal_id: goalId,
                sender_id: userId,
                body: trimmed,
                created_at: new Date().toISOString(),
                pending: true,
                reply_to_message_id: replyTo?.messageId ?? null,
                reply_to_snapshot: replyTo?.snapshot ?? null,
                attachments: atts,
            };
            // Optimistic prepend MUST happen before awaiting the insert (D-11 UX).
            setMessages((prev) => [optimistic, ...prev]);

            const insertRow: Record<string, unknown> = {
                goal_id: goalId,
                sender_id: userId,
                body: trimmed,
            };
            if (atts.length > 0) insertRow.attachments = atts;
            if (replyTo) {
                insertRow.reply_to_message_id = replyTo.messageId;
                insertRow.reply_to_snapshot = replyTo.snapshot;
            }
            // .select().single() returns the persisted row so we can swap it in
            // atomically instead of waiting on the realtime INSERT event — that
            // closes both the silent-loss window (event missed → message
            // vanished until refetch) and the brief optimistic+realtime
            // duplicate flash (dedupe below).
            const { data: inserted, error: insErr } = await supabase
                .from('goal_chat_messages')
                .insert(insertRow)
                .select()
                .single();

            if (!mountedRef.current) return;
            setSending(false);
            if (insErr) {
                // Propagate so the screen can surface a "Could not send" alert
                // and keep the user's text in the composer for retry. Without
                // this throw the optimistic row vanishes silently — which is
                // exactly what looked like "sent then deleted" pre-migration.
                setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
                setError(insErr.message);
                throw insErr;
            }
            const persisted = inserted as ChatMessage;
            setMessages((prev) => {
                const withoutOptimistic = prev.filter((m) => m.id !== optimisticId);
                // A realtime copy may have already landed while we awaited the
                // insert response — dedupe by id rather than adding a second copy.
                if (withoutOptimistic.some((m) => m.id === persisted.id)) {
                    return withoutOptimistic;
                }
                const next = [persisted, ...withoutOptimistic];
                next.sort((a, b) => b.created_at.localeCompare(a.created_at));
                return next;
            });
            setError(null);
        },
        [goalId, userId],
    );

    const sendAiReply = useCallback(
        async (
            body: string,
            persona: 'atlas' | 'solon' | 'simulator',
            replyTo?: SendReplyContext | null,
            placesData?: NearbyPlacesData | null,
        ) => {
            const trimmed = (body ?? '').trim();
            // Cap AI replies to body limit; truncate gracefully.
            const safeBody = trimmed.length > 2000 ? `${trimmed.slice(0, 1990)}…` : trimmed;
            if (!goalId || !userId || !safeBody) return;

            const insertRow: Record<string, unknown> = {
                goal_id: goalId,
                sender_id: userId,             // RLS uses caller; reply attributed to invoking user
                body: safeBody,
                ai_persona: persona,
                invoked_by_user_id: userId,
            };
            // Only set when a Places search actually ran this turn — the column
            // is absent on clients talking to a pre-migration database, and
            // writing an unknown column would 42703 the whole reply.
            if (placesData) insertRow.places_data = placesData;
            if (replyTo) {
                // The screen passes a `prompt-…` sentinel id when the AI quotes
                // the user's just-sent message (the real row id isn't known yet).
                // reply_to_message_id is a UUID column — writing the sentinel
                // made EVERY plain @mention reply fail with "invalid input
                // syntax for type uuid", so the AI never appeared. Persist the
                // id only when it's a real UUID; the quote renders from the
                // snapshot either way and tap-to-jump no-ops without an id.
                if (UUID_RE.test(replyTo.messageId)) {
                    insertRow.reply_to_message_id = replyTo.messageId;
                }
                insertRow.reply_to_snapshot = replyTo.snapshot;
            }
            // .select().single() so the reply shows for the person who asked
            // straight away, without waiting on the realtime echo.
            let { data: inserted, error: insErr } = await supabase
                .from('goal_chat_messages')
                .insert(insertRow)
                .select()
                .single();

            // Pre-migration databases have no places_data column (42703 /
            // PGRST204). The venue card is a bonus on top of the reply — losing
            // the whole AI message over it would be far worse — so drop the
            // column and re-insert the text.
            if (insErr && placesData && isUndefinedColumnError(insErr, 'places_data')) {
                delete insertRow.places_data;
                ({ data: inserted, error: insErr } = await supabase
                    .from('goal_chat_messages')
                    .insert(insertRow)
                    .select()
                    .single());
            }

            if (!mountedRef.current) return;
            if (insErr) {
                setError(insErr.message);
                throw insErr;
            }
            if (inserted) {
                setMessages((prev) => mergeIncomingMessages(prev, [inserted as ChatMessage], userId));
            }
        },
        [goalId, userId],
    );

    // Initial load
    useEffect(() => {
        refetch();
    }, [refetch]);

    // Newest server-confirmed message time — where catch-up resumes from.
    const newestConfirmedRef = useRef<string | null>(null);
    useEffect(() => {
        newestConfirmedRef.current = messages.find((m) => !m.pending)?.created_at ?? null;
    }, [messages]);

    // Fetch anything newer than what we hold and merge it in. Never replaces
    // the list, so it can't drop optimistic rows or paged-in history.
    const catchUpInFlight = useRef(false);
    const catchUp = useCallback(async () => {
        if (!goalId || catchUpInFlight.current) return;
        const since = newestConfirmedRef.current;
        catchUpInFlight.current = true;
        try {
            // Empty chat so far: take the newest page; otherwise everything
            // from our newest row on (gte + id dedupe handles equal stamps).
            let query = supabase
                .from('goal_chat_messages')
                .select('*')
                .eq('goal_id', goalId);
            query = since
                ? query.gte('created_at', since).order('created_at', { ascending: true })
                : query.order('created_at', { ascending: false });
            const { data, error: selErr } = await query.limit(CATCH_UP_LIMIT);
            if (!mountedRef.current || selErr || !Array.isArray(data) || data.length === 0) return;
            setMessages((prev) => mergeIncomingMessages(prev, data as ChatMessage[], userId));
        } finally {
            catchUpInFlight.current = false;
        }
    }, [goalId, userId]);

    // Realtime subscription — mounted lifecycle only (D-11). Per-mount topic:
    // reopening the chat quickly used to get handed the previous mount's
    // still-closing channel (supabase.channel() dedupes by topic), leaving
    // the screen with no live updates until it was left and reopened.
    const topic = useInstanceTopic(`goal-chat-${goalId ?? 'none'}`);
    const [channelEpoch, setChannelEpoch] = useState(0);
    useEffect(() => {
        if (!goalId) return;
        let retryTimer: ReturnType<typeof setTimeout> | null = null;
        let active = true;
        const channel = supabase
            .channel(topic)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'goal_chat_messages', filter: `goal_id=eq.${goalId}` },
                (payload) => {
                    const row = (((payload as unknown) as { new?: ChatMessage } | null)?.new ?? null) as ChatMessage | null;
                    if (!row) return;
                    // D4 — mergeIncomingMessages drops our own matching
                    // optimistic bubble in the same update, so a realtime echo
                    // that beats send()'s insert response never renders twice.
                    setMessages((prev) => mergeIncomingMessages(prev, [row], userId));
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
            .subscribe((status) => {
                if (!active) return;
                if (status === 'SUBSCRIBED') {
                    // Anything sent while we were joining arrives here.
                    void catchUp();
                } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                    // Rejoin on a fresh channel; the poll covers the gap.
                    if (!retryTimer) {
                        retryTimer = setTimeout(() => {
                            if (active) setChannelEpoch((n) => n + 1);
                        }, 3000);
                    }
                }
            });
        return () => {
            active = false;
            if (retryTimer) clearTimeout(retryTimer);
            supabase.removeChannel(channel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [goalId, userId, topic, channelEpoch]);

    // Safety net: poll while the app is in the foreground, and catch up the
    // moment it returns from the background (the socket is often asleep).
    useEffect(() => {
        if (!goalId) return;
        let timer: ReturnType<typeof setInterval> | null = null;
        const start = () => {
            if (timer) return;
            timer = setInterval(() => { void catchUp(); }, CATCH_UP_INTERVAL_MS);
        };
        const stop = () => {
            if (timer) clearInterval(timer);
            timer = null;
        };
        // currentState can be 'unknown' right after a cold start — only a
        // known background state should hold the poll back.
        if (AppState.currentState !== 'background') start();
        const sub = AppState.addEventListener('change', (next) => {
            if (next === 'active') {
                void catchUp();
                start();
            } else {
                stop();
            }
        });
        return () => {
            stop();
            sub.remove();
        };
    }, [goalId, catchUp]);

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
