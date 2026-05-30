/**
 * __tests__/useGoalChat.test.ts
 *
 * Coverage for useGoalChat (phase 02 / plan 08):
 *   - On mount with a goalId, calls goal_chat_fetch with p_before_ts=null.
 *   - send() prepends the optimistic row BEFORE awaiting the insert
 *     (verified by holding the insert promise open and asserting state).
 *   - On insert success, the pending row is removed.
 *   - On insert error, the pending row is removed AND `error` surfaces.
 *   - loadOlder() uses the oldest message's created_at; hasMore flips false
 *     when fewer than PAGE_SIZE rows return.
 *   - Unmount calls supabase.removeChannel exactly once.
 *   - Realtime INSERT prepends new row; de-dupes by id.
 *   - `capped` is read from the RPC payload; defaults to false when absent.
 */

jest.mock('../lib/supabase', () => {
    const channelMock = {
        on: jest.fn().mockReturnThis(),
        subscribe: jest.fn().mockReturnThis(),
    };
    return {
        supabase: {
            rpc: jest.fn(),
            from: jest.fn(),
            channel: jest.fn(() => channelMock),
            removeChannel: jest.fn(),
        },
    };
});

const authState: { current: { id: string } | null } = { current: { id: 'user-1' } };
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: authState.current }),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useGoalChat, PAGE_SIZE, ChatMessage } from '../hooks/useGoalChat';
import { supabase } from '../lib/supabase';

const rpcMock = supabase.rpc as jest.Mock;
const fromMock = supabase.from as jest.Mock;
const channelFactory = supabase.channel as jest.Mock;
const removeChannelMock = supabase.removeChannel as jest.Mock;

function makeRow(over: Partial<ChatMessage> = {}): ChatMessage {
    return {
        id: 'm-1',
        goal_id: 'g-1',
        sender_id: 'user-1',
        body: 'hello',
        created_at: '2026-05-16T10:00:00.000Z',
        ...over,
    };
}

function mockInsertOnce(impl: () => Promise<{ error: { message: string } | null }>) {
    fromMock.mockImplementationOnce(() => ({ insert: jest.fn(impl) }));
}

beforeEach(() => {
    rpcMock.mockReset();
    fromMock.mockReset();
    removeChannelMock.mockReset();
    channelFactory.mockClear();
    // Re-install default channel mock (on().on().subscribe() chain).
    const channelMock = {
        on: jest.fn().mockReturnThis(),
        subscribe: jest.fn().mockReturnThis(),
    };
    channelFactory.mockImplementation(() => channelMock);
    authState.current = { id: 'user-1' };
});

describe('useGoalChat', () => {
    it('on mount with goalId, calls goal_chat_fetch with p_before_ts=null', async () => {
        rpcMock.mockResolvedValueOnce({ data: { messages: [], capped: false }, error: null });

        const { result } = renderHook(() => useGoalChat('g-1'));

        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(rpcMock).toHaveBeenCalledTimes(1);
        expect(rpcMock).toHaveBeenCalledWith('goal_chat_fetch', {
            p_goal_id: 'g-1',
            p_before_ts: null,
        });
        expect(result.current.messages).toEqual([]);
        expect(result.current.capped).toBe(false);
    });

    it('send() prepends optimistic row BEFORE awaiting the insert, then removes it on success', async () => {
        rpcMock.mockResolvedValueOnce({ data: { messages: [], capped: false }, error: null });

        // Hold the insert promise open so we can observe state between
        // the optimistic prepend and the network resolution.
        let resolveInsert: (v: { error: null }) => void = () => undefined;
        const insertPromise = new Promise<{ error: null }>((resolve) => {
            resolveInsert = resolve;
        });
        mockInsertOnce(() => insertPromise as Promise<{ error: null }>);

        const { result } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(result.current.loading).toBe(false));

        // Fire send but do NOT await — we want to inspect the in-flight state.
        let sendPromise: Promise<void> = Promise.resolve();
        act(() => {
            sendPromise = result.current.send('hello there');
        });

        // After the synchronous part of `send` runs, the optimistic row must
        // already be in state, before the insert resolves.
        expect(result.current.messages.length).toBe(1);
        expect(result.current.messages[0].body).toBe('hello there');
        expect(result.current.messages[0].pending).toBe(true);
        expect(result.current.sending).toBe(true);

        // Now resolve the insert and let the hook finalize.
        await act(async () => {
            resolveInsert({ error: null });
            await sendPromise;
        });

        expect(result.current.messages).toEqual([]);   // optimistic removed; canonical row will arrive via realtime
        expect(result.current.error).toBeNull();
        expect(result.current.sending).toBe(false);
        expect(fromMock).toHaveBeenCalledWith('goal_chat_messages');
    });

    it('send() error path removes the pending row AND surfaces error', async () => {
        rpcMock.mockResolvedValueOnce({ data: { messages: [], capped: false }, error: null });
        mockInsertOnce(async () => ({ error: { message: 'rls denied' } }));

        const { result } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(result.current.loading).toBe(false));

        await act(async () => {
            try {
                await result.current.send('nope');
            } catch (e) {
                // send() re-throws after setError so screens can Alert — same as goal-chat screen.
                expect(e).toMatchObject({ message: 'rls denied' });
            }
        });

        expect(result.current.messages).toEqual([]);
        expect(result.current.error).toBe('rls denied');
        expect(result.current.sending).toBe(false);
    });

    it('loadOlder() uses oldest message timestamp; flips hasMore=false when page is partial', async () => {
        // Initial fetch returns exactly PAGE_SIZE rows so hasMore stays true.
        const initialRows: ChatMessage[] = Array.from({ length: PAGE_SIZE }).map((_, i) => makeRow({
            id: `m-${i}`,
            // Strictly descending timestamps so the oldest is the last entry.
            created_at: `2026-05-16T${String(10 - Math.floor(i / 60)).padStart(2, '0')}:${String(59 - (i % 60)).padStart(2, '0')}:00.000Z`,
        }));
        // Sort DESC to mimic what the server returns.
        initialRows.sort((a, b) => b.created_at.localeCompare(a.created_at));
        const oldest = initialRows[initialRows.length - 1];

        rpcMock.mockResolvedValueOnce({ data: { messages: initialRows, capped: false }, error: null });
        // Older page has fewer than PAGE_SIZE → hasMore=false.
        rpcMock.mockResolvedValueOnce({
            data: {
                messages: [makeRow({ id: 'm-old-1', created_at: '2026-05-15T09:00:00.000Z' })],
                capped: false,
            },
            error: null,
        });

        const { result } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.hasMore).toBe(true);

        await act(async () => {
            await result.current.loadOlder();
        });

        expect(rpcMock).toHaveBeenCalledTimes(2);
        expect(rpcMock).toHaveBeenLastCalledWith('goal_chat_fetch', {
            p_goal_id: 'g-1',
            p_before_ts: oldest.created_at,
        });
        expect(result.current.hasMore).toBe(false);
    });

    it('unmount removes the realtime channel exactly once', async () => {
        rpcMock.mockResolvedValueOnce({ data: { messages: [], capped: false }, error: null });

        const { unmount } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(channelFactory).toHaveBeenCalled());

        unmount();

        expect(removeChannelMock).toHaveBeenCalledTimes(1);
    });

    it('realtime INSERT handler prepends new row and de-dupes by id', async () => {
        rpcMock.mockResolvedValueOnce({
            data: {
                messages: [makeRow({ id: 'existing', created_at: '2026-05-16T09:00:00.000Z' })],
                capped: false,
            },
            error: null,
        });

        // Capture the registered handlers so we can invoke them manually.
        type Handler = (payload: unknown) => void;
        const handlers: Record<string, Handler> = {};
        interface ChannelLike {
            on: jest.Mock;
            subscribe: jest.Mock;
        }
        const customChannel: ChannelLike = {
            on: jest.fn((_evt: string, cfg: { event: string }, cb: Handler) => {
                handlers[cfg.event] = cb;
                return customChannel;
            }),
            subscribe: jest.fn().mockReturnThis(),
        };
        channelFactory.mockImplementation(() => customChannel);

        const { result } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(handlers.INSERT).toBeDefined();

        const newRow = makeRow({ id: 'new-1', body: 'incoming', created_at: '2026-05-16T11:00:00.000Z' });

        await act(async () => {
            handlers.INSERT({ new: newRow });
        });
        expect(result.current.messages[0].id).toBe('new-1');
        expect(result.current.messages).toHaveLength(2);

        // Duplicate insert (same id) — must be ignored.
        await act(async () => {
            handlers.INSERT({ new: newRow });
        });
        expect(result.current.messages).toHaveLength(2);
    });

    it('exposes capped from RPC payload; defaults to false when field is absent', async () => {
        // Case 1: capped: true
        rpcMock.mockResolvedValueOnce({ data: { messages: [], capped: true }, error: null });
        const { result: r1, unmount: u1 } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(r1.current.loading).toBe(false));
        expect(r1.current.capped).toBe(true);
        u1();

        // Case 2: capped: false
        rpcMock.mockResolvedValueOnce({ data: { messages: [], capped: false }, error: null });
        const { result: r2, unmount: u2 } = renderHook(() => useGoalChat('g-2'));
        await waitFor(() => expect(r2.current.loading).toBe(false));
        expect(r2.current.capped).toBe(false);
        u2();

        // Case 3: field absent
        rpcMock.mockResolvedValueOnce({ data: { messages: [] }, error: null });
        const { result: r3, unmount: u3 } = renderHook(() => useGoalChat('g-3'));
        await waitFor(() => expect(r3.current.loading).toBe(false));
        expect(r3.current.capped).toBe(false);
        u3();
    });
});
