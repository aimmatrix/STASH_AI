/* eslint-disable import/first */
/**
 * useFriends applies only the newest overview response. Refreshes overlap
 * (mount, realtime, app resume, after a mutation), and an older response that
 * lands last must not bring back a request that was since withdrawn.
 */
import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockRpc = jest.fn();

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...args: unknown[]) => mockRpc(...args),
        channel: () => { const c: any = { on: () => c, subscribe: () => c }; return c; },
        removeChannel: jest.fn(),
    },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));

import { useFriends } from '../hooks/useFriends';

type Overview = { friends: unknown[]; incoming_pending: unknown[]; outgoing_pending: unknown[] };
const waitingRow = {
    request_id: 'r1', user_id: 'u1', username: 'sam', full_name: 'Sam', nickname: null,
    avatar_url: null, created_at: '2026-10-03T10:00:00Z',
};

function deferred() {
    let resolve!: (v: { data: Overview | null; error: { message: string } | null }) => void;
    const promise = new Promise<{ data: Overview | null; error: { message: string } | null }>((r) => { resolve = r; });
    return { promise, resolve };
}

beforeEach(() => {
    jest.clearAllMocks();
});

describe('useFriends latest response', () => {
    it('ignores an older response that resolves last', async () => {
        const first = deferred();
        const second = deferred();
        mockRpc.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

        const { result } = renderHook(() => useFriends());
        // Mount fetch is the first call; a second refresh starts before it ends.
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
        let refreshed!: Promise<void>;
        act(() => { refreshed = result.current.refresh(); });
        expect(mockRpc).toHaveBeenCalledTimes(2);

        // The newer one resolves first, with no request pending.
        await act(async () => {
            second.resolve({ data: { friends: [], incoming_pending: [], outgoing_pending: [] }, error: null });
            await refreshed;
        });
        expect(result.current.data.incoming_pending).toHaveLength(0);
        expect(result.current.loading).toBe(false);

        // The older one lands last, still showing the withdrawn request.
        await act(async () => {
            first.resolve({ data: { friends: [], incoming_pending: [waitingRow], outgoing_pending: [] }, error: null });
            await first.promise;
        });
        expect(result.current.data.incoming_pending).toHaveLength(0);
        expect(result.current.error).toBeNull();
        expect(result.current.loading).toBe(false);
    });

    it('ignores an older failure that lands after a newer success', async () => {
        const first = deferred();
        const second = deferred();
        mockRpc.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

        const { result } = renderHook(() => useFriends());
        await waitFor(() => expect(mockRpc).toHaveBeenCalledTimes(1));
        let refreshed!: Promise<void>;
        act(() => { refreshed = result.current.refresh(); });

        await act(async () => {
            second.resolve({ data: { friends: [], incoming_pending: [waitingRow], outgoing_pending: [] }, error: null });
            await refreshed;
        });
        await act(async () => {
            first.resolve({ data: null, error: { message: 'offline' } });
            await first.promise;
        });
        expect(result.current.error).toBeNull();
        expect(result.current.data.incoming_pending).toHaveLength(1);
    });
});
