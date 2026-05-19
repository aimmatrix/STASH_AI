---
phase: 02
plan: 08
type: execute
wave: 3
depends_on: ["02-03"]
files_modified:
  - hooks/useGoalChat.ts
autonomous: true
requirements: [D-08, D-10, D-11, D-13]
tags: [hooks, supabase, realtime, chat]
must_haves:
  truths:
    - "useGoalChat(goalId) returns { messages, loading, sending, error, send, loadOlder, hasMore, capped }"
    - "Subscribes to postgres_changes on goal_chat_messages filtered by goal_id, ONLY while the screen is mounted"
    - "Unsubscribes cleanly on unmount (no leaked channels)"
    - "send(body) inserts via supabase.from('goal_chat_messages').insert and prepends an optimistic row BEFORE awaiting the network call"
    - "loadOlder() calls goal_chat_fetch with p_before_ts = oldest currently-loaded message; hasMore becomes false when a page returns fewer rows than the page size"
    - "capped is sourced from the RPC payload's `capped` field — true iff non-Pro caller AND server has >50 messages for the goal"
  artifacts:
    - path: "hooks/useGoalChat.ts"
      provides: "Chat data + send + pagination + realtime + capped flag"
      contains: "export function useGoalChat"
  key_links:
    - from: "useGoalChat realtime"
      to: "goal_chat_messages"
      via: "postgres_changes filter goal_id=eq.{goalId}"
      pattern: "goal_id=eq"
    - from: "useGoalChat.loadOlder"
      to: "goal_chat_fetch RPC"
      via: "supabase.rpc('goal_chat_fetch', { p_goal_id, p_before_ts })"
      pattern: "goal_chat_fetch"
    - from: "useGoalChat.capped"
      to: "RPC return shape { messages, capped }"
      via: "data.capped read after each successful refetch / loadOlder"
      pattern: "data\\?\\.capped"
---

<objective>
Create the React Native chat hook `useGoalChat(goalId)` that loads messages via the server-gated `goal_chat_fetch` RPC, subscribes to realtime inserts while mounted (D-11), supports pagination via `loadOlder()`, sends new messages with optimistic UI, AND exposes a `capped` flag derived from the RPC response so the UI can decide when to show the Pro upsell.

Purpose: Single chokepoint for chat data + send. The server enforces the 50-message cap for non-Pro callers — the hook just plumbs the pagination cursor and the capped flag.
Output: One new hook file.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@hooks/useGoals.ts
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-03-chat-schema-PLAN.md

<interfaces>
**RPC (revised in 02-03):** `supabase.rpc('goal_chat_fetch', { p_goal_id, p_before_ts })` returns a JSONB object `{ messages: ChatMessage[], capped: boolean }`. The `messages` array is sorted DESC by `created_at`. `capped` is true iff the caller is non-Pro AND the goal has more than 50 messages total. Non-Pro callers receive at most 50 rows total for this goal regardless of cursor.

**Realtime channel pattern (from useGoals.ts line 309):** `supabase.channel('name').on('postgres_changes', { event, schema, table, filter }, cb).subscribe()` and teardown with `supabase.removeChannel(channel)`.

**Direct insert allowed:** RLS on `goal_chat_messages` permits INSERT for any member with `sender_id = auth.uid()`. So `send()` uses `supabase.from('goal_chat_messages').insert({ goal_id, sender_id, body })` — no RPC needed.

**Auth user id:** Read from `useAuth()` (existing context in `../context/AuthContext`). Hook should bail out gracefully when user is null.

**Page size for Pro pagination:** matches server `v_limit = 200`. Hook constant `PAGE_SIZE = 200`. Once a page returns fewer rows than `PAGE_SIZE`, set `hasMore = false`.

**Non-Pro behaviour:** server caps at 50 total. If the first fetch returns 50 rows and a subsequent `loadOlder` returns 0 (because the cap is hit), `hasMore` becomes false. The hook does NOT branch on tier — it trusts the server's response shape.
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Implement useGoalChat hook (exposes capped)</name>
  <files>hooks/useGoalChat.ts, __tests__/useGoalChat.test.ts</files>
  <behavior>
    - Test: on mount with goalId, calls supabase.rpc('goal_chat_fetch', { p_goal_id: goalId, p_before_ts: null }) once.
    - Test: `send('hello')` calls setState to prepend the optimistic message BEFORE awaiting supabase.from('goal_chat_messages').insert (assert ordering: the messages state contains the optimistic row at the moment the insert promise is created, not after it resolves).
    - Test: on insert success, removes the pending row (realtime/select will deliver the canonical row).
    - Test: on insert ERROR, removes the pending row AND surfaces `error`.
    - Test: `loadOlder()` calls goal_chat_fetch with p_before_ts equal to the oldest message's created_at; setting `hasMore` to false when the response has fewer than PAGE_SIZE rows.
    - Test: unmount removes the realtime channel (supabase.removeChannel called once).
    - Test: realtime INSERT event prepends the new row only if not already present (de-dupe by id).
    - Test: `capped` is read from the RPC response (`data.capped`) and exposed in the hook return; defaults to false when the field is absent.
  </behavior>
  <action>
Create `hooks/useGoalChat.ts` with TypeScript content below. Mirror imports and patterns from `useGoals.ts`.

```typescript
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
}

const PAGE_SIZE = 200;          // matches server v_limit for Pro callers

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
            setMessages(rows.sort((a, b) => b.created_at.localeCompare(a.created_at)));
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
            // capped can flip true after pagination reveals the cap is biting; keep it sticky-true once set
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
                    const row = (payload?.new ?? null) as ChatMessage | null;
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
                    const oldId = (payload?.old as { id?: string } | null)?.id;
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
        }),
        [messages, loading, loadingOlder, sending, error, hasMore, capped, refetch, loadOlder, send],
    );
}
```

Create `__tests__/useGoalChat.test.ts` covering all behaviours above. Mock `../lib/supabase` (`rpc`, `from().insert`, `channel`, `removeChannel`) and `../context/AuthContext`'s `useAuth` per `__tests__/useCashflowSummary.test.ts` mutable-holder pattern.

**For the optimistic-prepend ordering test:** make the `from('goal_chat_messages').insert` mock return a Promise that does NOT resolve immediately. Inside the test, call `send('hello')` (do not await yet). Synchronously (or after a microtask flush) assert that `result.current.messages[0].body === 'hello'` AND `result.current.messages[0].pending === true`. THEN resolve the insert promise and assert the optimistic row is removed (and `error` is null).

**For the capped test:** make the rpc mock return `{ data: { messages: [...], capped: true }, error: null }` and assert `result.current.capped === true`. Then with `{ data: { messages: [...], capped: false }, error: null }` assert `result.current.capped === false`. Also assert that with missing field `{ data: { messages: [...] }, error: null }` `capped` defaults to false.
  </action>
  <verify>
    <automated>test -f hooks/useGoalChat.ts &amp;&amp; grep -q "export function useGoalChat" hooks/useGoalChat.ts &amp;&amp; grep -q "goal_id=eq" hooks/useGoalChat.ts &amp;&amp; grep -q "removeChannel" hooks/useGoalChat.ts &amp;&amp; grep -q "capped" hooks/useGoalChat.ts &amp;&amp; npx jest __tests__/useGoalChat.test.ts --no-coverage 2>&amp;1 | grep -qE "PASS|passed"</automated>
  </verify>
  <done>useGoalChat hook compiles, subscribes to INSERT and DELETE events, unsubscribes on unmount, optimistic-send works with verified ordering, exposes `capped`, and all jest tests pass.</done>
</task>

</tasks>

<verification>
- New hook file + test file exist.
- Hook subscribes to INSERT and DELETE postgres_changes events on goal_chat_messages filtered by goal_id.
- Mount/unmount lifecycle is clean (channel removed on cleanup).
- `capped` is part of the return type and is read from the RPC payload.
- Optimistic prepend ordering verified by a test.
</verification>

<success_criteria>
- `grep -c "supabase.rpc\|supabase.channel" hooks/useGoalChat.ts` returns >= 3.
- `grep -q "capped" hooks/useGoalChat.ts` succeeds.
- jest tests pass.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-08-SUMMARY.md`.
</output>
