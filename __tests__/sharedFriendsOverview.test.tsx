/* eslint-disable import/first */
/**
 * The one friends overview Home shares (hooks/useSharedFriendsOverview.ts):
 * every mount reads the same store, so Home makes one overview fetch and opens
 * one realtime channel however many cards use it; a refresh during a fetch
 * queues exactly one more, not a concurrent one; the channel closes with the
 * last mount; and one user's friends never show for another.
 */
import React from 'react';
import { Text } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockChannel = jest.fn();
const mockRemoveChannel = jest.fn();
let mockUserId = 'me';

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...args: unknown[]) => mockRpc(...args),
        channel: (...args: unknown[]) => mockChannel(...args),
        removeChannel: (...args: unknown[]) => mockRemoveChannel(...args),
    },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUserId } }) }));

import {
    resetSharedFriendsOverviewForTests,
    useSharedFriendsOverview,
} from '../hooks/useSharedFriendsOverview';

type Result = ReturnType<typeof useSharedFriendsOverview>;
let latest: Result[] = [];

function Probe({ slot }: { slot: number }) {
    const value = useSharedFriendsOverview();
    latest[slot] = value;
    return <Text testID={`probe-${slot}`}>{String(value.data.friends.length)}</Text>;
}

const friend = (n: number) => ({
    request_id: `r${n}`, user_id: `u${n}`, username: `f${n}`, full_name: `F ${n}`, nickname: null, avatar_url: null,
});
const ok = (friends: unknown[], incoming: unknown[] = []) => ({
    data: { friends, incoming_pending: incoming, outgoing_pending: [] },
    error: null,
});
function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
}

beforeEach(() => {
    jest.clearAllMocks();
    resetSharedFriendsOverviewForTests();
    latest = [];
    mockUserId = 'me';
    mockChannel.mockImplementation(() => { const c: any = { on: () => c, subscribe: () => c }; return c; });
    mockRpc.mockResolvedValue(ok([friend(1), friend(2)]));
});

describe('shared friends overview', () => {
    it('two mounts make one fetch and one channel, and share the answer', async () => {
        const { getByTestId } = render(<><Probe slot={0} /><Probe slot={1} /></>);
        await waitFor(() => expect(getByTestId('probe-0').props.children).toBe('2'));
        expect(getByTestId('probe-1').props.children).toBe('2');
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('list_friends_overview');
        expect(mockChannel).toHaveBeenCalledTimes(1);
    });

    it('closes the channel with the last mount, not before, and keeps the numbers', async () => {
        const a = render(<Probe slot={0} />);
        const b = render(<Probe slot={1} />);
        await waitFor(() => expect(a.getByTestId('probe-0').props.children).toBe('2'));
        a.unmount();
        expect(mockRemoveChannel).not.toHaveBeenCalled();
        b.unmount();
        expect(mockRemoveChannel).toHaveBeenCalledTimes(1);

        // Remounting shows the last numbers at once and refreshes behind them.
        const again = render(<Probe slot={2} />);
        expect(again.getByTestId('probe-2').props.children).toBe('2');
        expect(latest[2].loading).toBe(false);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(2));
        expect(mockChannel).toHaveBeenCalledTimes(2);
        expect(mockChannel.mock.calls[0][0]).not.toBe(mockChannel.mock.calls[1][0]);
    });

    it('a refresh during a fetch runs one trailing fetch, never two at once', async () => {
        const first = deferred<ReturnType<typeof ok>>();
        mockRpc.mockReturnValueOnce(first.promise);
        const { getByTestId } = render(<><Probe slot={0} /><Probe slot={1} /></>);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));

        // A burst while the first is still out: all coalesce into one more.
        let burst!: Promise<void>[];
        act(() => { burst = [latest[0].refresh(), latest[1].refresh(), latest[0].refresh()]; });
        expect(mockRpc).toHaveBeenCalledTimes(1);

        mockRpc.mockResolvedValueOnce(ok([friend(1), friend(2), friend(3)]));
        await act(async () => {
            first.resolve(ok([friend(1)]));
            await Promise.all(burst);
        });
        expect(mockRpc).toHaveBeenCalledTimes(2);
        expect(getByTestId('probe-0').props.children).toBe('3');
    });

    it('a failed load sets the error and empties the data, and a retry recovers', async () => {
        mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
        const { getByTestId } = render(<Probe slot={0} />);
        await waitFor(() => expect(latest[0].error).toBe('offline'));
        expect(latest[0].data.friends).toHaveLength(0);
        expect(latest[0].loading).toBe(false);

        await act(async () => { await latest[0].refresh(); });
        expect(latest[0].error).toBeNull();
        expect(getByTestId('probe-0').props.children).toBe('2');
    });

    it('never shows the previous user\'s friends to the next one', async () => {
        const { getByTestId, rerender } = render(<Probe slot={0} />);
        await waitFor(() => expect(getByTestId('probe-0').props.children).toBe('2'));

        const second = deferred<ReturnType<typeof ok>>();
        mockRpc.mockReturnValueOnce(second.promise);
        mockUserId = 'someone-else';
        rerender(<Probe slot={0} />);
        expect(getByTestId('probe-0').props.children).toBe('0');
        expect(latest[0].loading).toBe(true);

        await act(async () => { second.resolve(ok([friend(9)])); await second.promise; });
        expect(getByTestId('probe-0').props.children).toBe('1');
        expect(mockChannel).toHaveBeenCalledTimes(2);
        expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
    });

    it('a fetch in flight at the last unmount is abandoned: a remount fetches fresh', async () => {
        const old = deferred<ReturnType<typeof ok>>();
        mockRpc.mockReturnValueOnce(old.promise);
        const first = render(<Probe slot={0} />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
        first.unmount();

        const fresh = deferred<ReturnType<typeof ok>>();
        mockRpc.mockReturnValueOnce(fresh.promise);
        const again = render(<Probe slot={1} />);
        // A new RPC, not the abandoned one's promise.
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(2));

        // The old answer, with a request waiting, changes nothing.
        await act(async () => { old.resolve(ok([friend(1)], [friend(5)])); await old.promise; });
        expect(again.getByTestId('probe-1').props.children).toBe('0');
        expect(latest[1].data.incoming_pending).toHaveLength(0);
        expect(latest[1].loaded).toBe(false);

        await act(async () => { fresh.resolve(ok([friend(1), friend(2), friend(3)])); await fresh.promise; });
        expect(again.getByTestId('probe-1').props.children).toBe('3');
        expect(latest[1].data.incoming_pending).toHaveLength(0);
        expect(latest[1].loaded).toBe(true);
    });

    it('loaded is per user: false until that user has loaded, and kept through errors', async () => {
        const { rerender } = render(<Probe slot={0} />);
        expect(latest[0].loaded).toBe(false);
        await waitFor(() => expect(latest[0].loaded).toBe(true));

        mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'offline' } });
        await act(async () => { await latest[0].refresh(); });
        expect(latest[0].error).toBe('offline');
        expect(latest[0].loaded).toBe(true);

        const second = deferred<ReturnType<typeof ok>>();
        mockRpc.mockReturnValueOnce(second.promise);
        mockUserId = 'someone-else';
        rerender(<Probe slot={0} />);
        expect(latest[0].loaded).toBe(false);
        await act(async () => { second.resolve(ok([friend(9)])); await second.promise; });
        expect(latest[0].loaded).toBe(true);
    });

    it('a late realtime callback after the last unmount starts no fetch; a remount fetches once', async () => {
        const handlers: ((...a: unknown[]) => void)[] = [];
        let onSubscribed: ((status: string) => void) | null = null;
        mockChannel.mockImplementation(() => {
            const c: any = {
                on: (_t: string, _f: unknown, cb: (...a: unknown[]) => void) => { handlers.push(cb); return c; },
                subscribe: (cb: (status: string) => void) => { onSubscribed = cb; return c; },
            };
            return c;
        });
        const first = render(<Probe slot={0} />);
        await waitFor(() => expect(first.getByTestId('probe-0').props.children).toBe('2'));
        expect(mockRpc).toHaveBeenCalledTimes(1);
        const lateSubscribed = onSubscribed!;
        const lateChange = handlers[0];
        first.unmount();

        // Callbacks from the channel being removed arrive late: nothing starts.
        await act(async () => {
            lateSubscribed('SUBSCRIBED');
            lateChange({});
            handlers[1]({});
        });
        expect(mockRpc).toHaveBeenCalledTimes(1);

        const fresh = deferred<ReturnType<typeof ok>>();
        mockRpc.mockReturnValueOnce(fresh.promise);
        const again = render(<Probe slot={1} />);
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(2));
        // The old callbacks stay dead after the remount too.
        await act(async () => { lateSubscribed('SUBSCRIBED'); lateChange({}); });
        expect(mockRpc).toHaveBeenCalledTimes(2);

        await act(async () => { fresh.resolve(ok([friend(1), friend(2), friend(3)])); await fresh.promise; });
        expect(again.getByTestId('probe-1').props.children).toBe('3');
    });
});
