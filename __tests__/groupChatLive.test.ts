/**
 * Group chat "live" behaviour — the three things that made a member leave and
 * reopen the chat before anything showed up:
 *   - a new message must appear while the chat is open even if realtime drops
 *     it (catch-up poll + rejoin on channel error),
 *   - every mount gets its own realtime topic (reopening used to inherit the
 *     previous mount's closing channel),
 *   - an @atlas reply shows for the asker as soon as it is saved.
 * Plus the keyboard overlap maths that keeps the composer above the keyboard.
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(),
        from: jest.fn(),
        channel: jest.fn(),
        removeChannel: jest.fn(),
    },
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { id: 'user-1' } }),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { CATCH_UP_INTERVAL_MS, ChatMessage, mergeIncomingMessages, useGoalChat } from '../hooks/useGoalChat';
import { computeKeyboardOverlap } from '../hooks/useKeyboardInset';
import { supabase } from '../lib/supabase';

const rpcMock = supabase.rpc as jest.Mock;
const fromMock = supabase.from as jest.Mock;
const channelFactory = supabase.channel as jest.Mock;

function row(over: Partial<ChatMessage> = {}): ChatMessage {
    return {
        id: 'm-1',
        goal_id: 'g-1',
        sender_id: 'friend-1',
        body: 'hello',
        created_at: '2026-10-11T10:00:00.000Z',
        ...over,
    };
}

type StatusCb = (status: string) => void;
let statusCallbacks: StatusCb[];

/** Chainable select builder resolving to `rows`. */
function selectReturning(rows: ChatMessage[]) {
    const builder: Record<string, jest.Mock> = {};
    for (const k of ['select', 'eq', 'gte', 'order']) builder[k] = jest.fn(() => builder);
    builder.limit = jest.fn(() => Promise.resolve({ data: rows, error: null }));
    return builder;
}

beforeEach(() => {
    rpcMock.mockReset();
    fromMock.mockReset();
    channelFactory.mockReset();
    statusCallbacks = [];
    channelFactory.mockImplementation(() => {
        type MockChannel = { on: jest.Mock; subscribe: jest.Mock };
        const ch: MockChannel = {
            on: jest.fn((): MockChannel => ch),
            subscribe: jest.fn((cb?: StatusCb): MockChannel => {
                if (cb) statusCallbacks.push(cb);
                return ch;
            }),
        };
        return ch;
    });
});

afterEach(() => {
    jest.useRealTimers();
});

describe('computeKeyboardOverlap', () => {
    const windowHeight = 852;

    it('lifts by the keyboard height for a full-height container', () => {
        expect(computeKeyboardOverlap({ screenY: 516, height: 336, containerBottom: 852, windowHeight })).toBe(336);
    });

    it('only lifts by the part that actually overlaps a shorter container', () => {
        expect(computeKeyboardOverlap({ screenY: 516, height: 336, containerBottom: 800, windowHeight })).toBe(284);
    });

    it('still lifts when iOS reports screenY 0 (cross-fade transitions) — RN KeyboardAvoidingView returned 0 here', () => {
        expect(computeKeyboardOverlap({ screenY: 0, height: 336, containerBottom: 852, windowHeight })).toBe(336);
    });

    it('falls back to the window bottom when the container was not measured', () => {
        expect(computeKeyboardOverlap({ screenY: 516, height: 336, containerBottom: null, windowHeight })).toBe(336);
    });

    it('is 0 for an off-screen (dismissing) keyboard or no keyboard', () => {
        expect(computeKeyboardOverlap({ screenY: 852, height: 336, containerBottom: 852, windowHeight })).toBe(0);
        expect(computeKeyboardOverlap({ screenY: 516, height: 0, containerBottom: 852, windowHeight })).toBe(0);
    });
});

describe('mergeIncomingMessages', () => {
    it('adds new rows newest-first and ignores ones already present', () => {
        const prev = [row({ id: 'a', created_at: '2026-10-11T10:00:00.000Z' })];
        const next = mergeIncomingMessages(prev, [
            row({ id: 'a', created_at: '2026-10-11T10:00:00.000Z' }),
            row({ id: 'b', created_at: '2026-10-11T10:01:00.000Z' }),
        ], 'user-1');
        expect(next.map((m) => m.id)).toEqual(['b', 'a']);
    });

    it('returns the same array when nothing is new (no re-render)', () => {
        const prev = [row({ id: 'a' })];
        expect(mergeIncomingMessages(prev, [row({ id: 'a' })], 'user-1')).toBe(prev);
    });

    it('drops our own matching optimistic bubble', () => {
        const prev = [row({ id: 'pending-1', sender_id: 'user-1', body: 'hi', pending: true })];
        const next = mergeIncomingMessages(prev, [row({ id: 'real-1', sender_id: 'user-1', body: 'hi' })], 'user-1');
        expect(next.map((m) => m.id)).toEqual(['real-1']);
    });
});

describe('useGoalChat live updates', () => {
    it('gives each mounted chat its own realtime topic', async () => {
        rpcMock.mockResolvedValue({ data: { messages: [], capped: false }, error: null });
        const a = renderHook(() => useGoalChat('g-1'));
        const b = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(channelFactory).toHaveBeenCalledTimes(2));
        const [t1, t2] = channelFactory.mock.calls.map((c) => c[0]);
        expect(t1).toMatch(/^goal-chat-g-1:/);
        expect(t1).not.toEqual(t2);
        a.unmount();
        b.unmount();
    });

    it('shows a message realtime missed via the catch-up poll', async () => {
        jest.useFakeTimers();
        rpcMock.mockResolvedValueOnce({ data: { messages: [row({ id: 'old' })], capped: false }, error: null });
        const { result, unmount } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(result.current.messages).toHaveLength(1));

        const missed = row({ id: 'missed', body: 'are you there?', created_at: '2026-10-11T10:05:00.000Z' });
        const builder = selectReturning([row({ id: 'old' }), missed]);
        fromMock.mockImplementation(() => builder);

        await act(async () => {
            jest.advanceTimersByTime(CATCH_UP_INTERVAL_MS);
        });
        await waitFor(() => expect(result.current.messages.map((m) => m.id)).toEqual(['missed', 'old']));
        expect(builder.gte).toHaveBeenCalledWith('created_at', '2026-10-11T10:00:00.000Z');
        unmount();
    });

    it('rejoins on a fresh channel after a channel error', async () => {
        jest.useFakeTimers();
        rpcMock.mockResolvedValue({ data: { messages: [], capped: false }, error: null });
        fromMock.mockImplementation(() => selectReturning([]));
        const { unmount } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(channelFactory).toHaveBeenCalledTimes(1));

        act(() => { statusCallbacks[0]('CHANNEL_ERROR'); });
        await act(async () => { jest.advanceTimersByTime(3000); });
        await waitFor(() => expect(channelFactory).toHaveBeenCalledTimes(2));
        expect(supabase.removeChannel).toHaveBeenCalled();
        unmount();
    });

    it('shows an @atlas reply to the asker as soon as it is saved', async () => {
        rpcMock.mockResolvedValueOnce({ data: { messages: [], capped: false }, error: null });
        const { result, unmount } = renderHook(() => useGoalChat('g-1'));
        await waitFor(() => expect(result.current.loading).toBe(false));

        const saved = row({ id: 'ai-1', sender_id: 'user-1', body: 'You are on track.', ai_persona: 'atlas' });
        fromMock.mockImplementationOnce(() => ({
            insert: jest.fn(() => ({ select: jest.fn(() => ({ single: jest.fn(() => Promise.resolve({ data: saved, error: null })) })) })),
        }));
        await act(async () => {
            await result.current.sendAiReply('You are on track.', 'atlas');
        });
        // No realtime event was delivered — the reply is there anyway.
        expect(result.current.messages.map((m) => m.id)).toEqual(['ai-1']);
        unmount();
    });
});
