// hooks/useChatPreviews.ts
// Drives the chat-list status indicators (iMessage-style).
//
// Status model (one per row):
//   new_chat    — no message exists yet
//   delivered   — latest message was sent by ME and no other member has opened since
//   read        — latest message was sent by ME and at least one other member has opened since
//   new_message — latest message was sent by SOMEONE ELSE and I have NOT opened since
//                   (carries unreadCount so the row shows a "N" badge — caps at "9+")
//   received    — latest message was sent by SOMEONE ELSE and I HAVE opened since
//                   (I read it but didn't reply; no badge)
//
// For 1:1 AI chats (Atlas/Solon) we can't distinguish sender at the
// `conversations` row level, so we collapse:
//   new_chat    — no conversation yet
//   new_message — latest update is after my last_opened_at (treat as new)
//   read        — I'm caught up

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { CHAT_PREVIEWS_TILE } from '../lib/screenSeedKeys';
import { supabase } from '../lib/supabase';
import { peekCachedTile, setCachedTile } from '../lib/tileCache';

export type ChatStatus = 'new_chat' | 'new_message' | 'received' | 'read' | 'delivered';

export interface ChatPreview {
    status: ChatStatus;
    /** ISO timestamp of the most-recent activity, or null when none. */
    lastActivityAt: string | null;
}

export interface AssistantPreviewMap {
    atlas: ChatPreview;
    solon: ChatPreview;
}

export interface GroupChatPreview extends ChatPreview {
    goalId: string;
    /** Unread group messages from other members since the user last opened this chat. */
    unreadCount: number;
}

interface ConversationRow {
    persona: string | null;
    updated_at: string;
    last_opened_at: string | null;
}

interface GoalChatRow {
    goal_id: string;
    sender_id: string;
    created_at: string;
}

interface GoalChatView {
    goal_id: string;
    user_id: string;
    last_viewed_at: string;
}

const EMPTY_PREVIEW: ChatPreview = { status: 'new_chat', lastActivityAt: null };

interface ChatPreviewSeed {
    assistants: AssistantPreviewMap;
    groups: Record<string, GroupChatPreview>;
}

export function useChatPreviews(sharedGoalIds: string[]) {
    const { user } = useAuth();
    // Last known statuses for the first paint (lib/screenSeeds.ts): an unread coach
    // changes the card's text, so starting from "new chat" resized it and moved the list.
    const [seed] = useState(() => peekCachedTile<ChatPreviewSeed>(CHAT_PREVIEWS_TILE, user?.id)?.data ?? null);
    const [assistants, setAssistants] = useState<AssistantPreviewMap>(seed?.assistants ?? {
        atlas: EMPTY_PREVIEW,
        solon: EMPTY_PREVIEW,
    });
    const [groups, setGroups] = useState<Record<string, GroupChatPreview>>(seed?.groups ?? {});
    const [loading, setLoading] = useState(true);

    const goalIdsKey = useMemo(() => sharedGoalIds.slice().sort().join(','), [sharedGoalIds]);

    const fetchPreviews = useCallback(async () => {
        if (!user) {
            setAssistants({ atlas: EMPTY_PREVIEW, solon: EMPTY_PREVIEW });
            setGroups({});
            setLoading(false);
            return;
        }

        const goalIds = goalIdsKey ? goalIdsKey.split(',') : [];

        let responses;
        try {
            responses = await Promise.all([
                supabase
                    .from('conversations')
                    .select('persona, updated_at, last_opened_at')
                    .eq('user_id', user.id)
                    .in('persona', ['atlas', 'solon'])
                    .order('updated_at', { ascending: false }),
                goalIds.length > 0
                    ? supabase
                        .from('goal_chat_messages')
                        .select('goal_id, sender_id, created_at')
                        .in('goal_id', goalIds)
                        .order('created_at', { ascending: false })
                    : Promise.resolve({ data: [] as GoalChatRow[], error: null }),
                goalIds.length > 0
                    ? supabase
                        .from('goal_chat_views')
                        .select('goal_id, user_id, last_viewed_at')
                        .in('goal_id', goalIds)
                    : Promise.resolve({ data: [] as GoalChatView[], error: null }),
            ]);
        } catch {
            responses = null;
        }
        // Offline or a failed query must not look like "no chats": keep what is on
        // screen (the seeded / last good values), stop loading, and leave the cached
        // tile alone so the next cold start still has the last good statuses.
        if (!responses || responses.some((res) => res.error)) {
            setLoading(false);
            return;
        }
        const [{ data: convRows }, latestRes, viewsRes] = responses;

        // ── Assistants ──────────────────────────────────────────────────
        const latestPerPersona = new Map<string, ConversationRow>();
        (convRows ?? []).forEach((row) => {
            if (!row.persona) return;
            if (!latestPerPersona.has(row.persona)) {
                latestPerPersona.set(row.persona, row as ConversationRow);
            }
        });

        const assistantPreview = (key: 'atlas' | 'solon'): ChatPreview => {
            const row = latestPerPersona.get(key);
            if (!row) return EMPTY_PREVIEW;
            const updated = new Date(row.updated_at).getTime();
            const opened = row.last_opened_at ? new Date(row.last_opened_at).getTime() : 0;
            return {
                status: updated > opened ? 'new_message' : 'read',
                lastActivityAt: row.updated_at,
            };
        };

        const nextAssistants = { atlas: assistantPreview('atlas'), solon: assistantPreview('solon') };
        setAssistants(nextAssistants);

        // ── Group chats ─────────────────────────────────────────────────
        const allMessages = (latestRes.data ?? []) as GoalChatRow[];
        const allViews = (viewsRes.data ?? []) as GoalChatView[];

        // Bucket messages and views per goal (messages already sorted desc).
        const latestPerGoal = new Map<string, GoalChatRow>();
        allMessages.forEach((row) => {
            if (!latestPerGoal.has(row.goal_id)) latestPerGoal.set(row.goal_id, row);
        });

        const viewsByGoal = new Map<string, GoalChatView[]>();
        allViews.forEach((row) => {
            const list = viewsByGoal.get(row.goal_id) ?? [];
            list.push(row);
            viewsByGoal.set(row.goal_id, list);
        });

        const groupMap: Record<string, GroupChatPreview> = {};
        goalIds.forEach((goalId) => {
            const latest = latestPerGoal.get(goalId) ?? null;
            const views = viewsByGoal.get(goalId) ?? [];
            const myView = views.find((v) => v.user_id === user.id) ?? null;
            const myViewMs = myView ? new Date(myView.last_viewed_at).getTime() : 0;

            if (!latest) {
                groupMap[goalId] = { goalId, status: 'new_chat', lastActivityAt: null, unreadCount: 0 };
                return;
            }

            const latestMs = new Date(latest.created_at).getTime();
            const latestFromMe = latest.sender_id === user.id;

            if (latestFromMe) {
                // Delivered → no other member has opened the chat since I sent.
                // Read     → at least one other member has opened since.
                const otherReadCount = views.filter(
                    (v) => v.user_id !== user.id && new Date(v.last_viewed_at).getTime() >= latestMs,
                ).length;
                groupMap[goalId] = {
                    goalId,
                    status: otherReadCount > 0 ? 'read' : 'delivered',
                    lastActivityAt: latest.created_at,
                    unreadCount: 0,
                };
                return;
            }

            // Latest message is from someone else.
            // I opened since the latest message → I read it but didn't reply.
            // The row shows "Received" with NO badge.
            if (myViewMs >= latestMs) {
                groupMap[goalId] = {
                    goalId,
                    status: 'received',
                    lastActivityAt: latest.created_at,
                    unreadCount: 0,
                };
                return;
            }

            // I haven't opened since → "New message" + unread badge.
            const unreadCount = allMessages.filter(
                (row) =>
                    row.goal_id === goalId &&
                    row.sender_id !== user.id &&
                    new Date(row.created_at).getTime() > myViewMs,
            ).length;

            groupMap[goalId] = {
                goalId,
                status: 'new_message',
                lastActivityAt: latest.created_at,
                unreadCount,
            };
        });
        setGroups(groupMap);
        setLoading(false);
        setCachedTile<ChatPreviewSeed>(CHAT_PREVIEWS_TILE, user.id, { assistants: nextAssistants, groups: groupMap });
    }, [user, goalIdsKey]);

    // Initial + on-focus refresh.
    useEffect(() => {
        void fetchPreviews();
    }, [fetchPreviews]);

    useFocusEffect(useCallback(() => {
        void fetchPreviews();
    }, [fetchPreviews]));

    // Realtime: refetch on any relevant change. Debounced so a quick succession
    // of messages (group chat with multiple peers, or a server-side batch
    // op) doesn't trigger N back-to-back fetchPreviews calls — each one is
    // a full re-aggregation of every goal's preview row.
    const previewsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const schedulePreviews = useCallback(() => {
        if (previewsTimerRef.current) clearTimeout(previewsTimerRef.current);
        previewsTimerRef.current = setTimeout(() => {
            previewsTimerRef.current = null;
            void fetchPreviews();
        }, 400);
    }, [fetchPreviews]);

    useEffect(() => {
        if (!user) return;
        const channel = supabase
            .channel(`chat-previews-${user.id}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'goal_chat_messages' },
                schedulePreviews,
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_chat_views' },
                schedulePreviews,
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'conversations', filter: `user_id=eq.${user.id}` },
                schedulePreviews,
            )
            .subscribe();
        return () => {
            if (previewsTimerRef.current) {
                clearTimeout(previewsTimerRef.current);
                previewsTimerRef.current = null;
            }
            supabase.removeChannel(channel);
        };
    }, [user, schedulePreviews]);

    // Optimistic clear — call when the user taps a row so the unread badge
    // disappears before the DB round-trip / realtime catches up.
    // A peer-sent unread row (`new_message`) flips to `received` (I opened
    // but haven't replied). A self-sent row stays as-is.
    const markOpenedLocal = useCallback((kind: 'assistant' | 'goal', key: string) => {
        if (kind === 'goal') {
            setGroups((prev) => {
                const cur = prev[key];
                if (!cur) return prev;
                if (cur.status === 'new_message') {
                    return { ...prev, [key]: { ...cur, status: 'received', unreadCount: 0 } };
                }
                if (cur.unreadCount > 0) {
                    return { ...prev, [key]: { ...cur, unreadCount: 0 } };
                }
                return prev;
            });
        } else if (kind === 'assistant' && (key === 'atlas' || key === 'solon')) {
            setAssistants((prev) => {
                const cur = prev[key];
                if (cur.status === 'read') return prev;
                return { ...prev, [key]: { ...cur, status: 'read' } };
            });
        }
    }, []);

    return { assistants, groups, loading, refresh: fetchPreviews, markOpenedLocal };
}

/**
 * Compact "Nm / Nh / Nd / Mon D" formatter for the chat list status row.
 * Returns empty string when ts is null so the caller can render conditionally.
 */
export function formatChatTime(ts: string | null): string {
    if (!ts) return '';
    const then = new Date(ts).getTime();
    const now = Date.now();
    const diffMs = Math.max(0, now - then);
    const m = Math.floor(diffMs / 60_000);
    if (m < 1) return 'now';
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h`;
    const d = Math.floor(h / 24);
    if (d < 7) return `${d}d`;
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
