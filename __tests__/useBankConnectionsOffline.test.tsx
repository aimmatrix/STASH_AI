/**
 * Your accounts said nothing when it couldn't load (audit 2026-09-28). Offline
 * was the main case: the hook asked supabase.auth.getUser() who the user is,
 * which is a network call that answers "no user" on any fetch failure, so the
 * screen reset to empty with no error. Identity now comes from the stored
 * session, and the failing queries report the error.
 */
import { renderHook, waitFor } from '@testing-library/react-native';
import { useBankConnections } from '../hooks/useBankConnections';

jest.mock('../lib/banking/trueLayer', () => ({}));

const mockGetUser = jest.fn(async () => ({ data: { user: null }, error: new Error('Network request failed') }));
let mockQueryError: { message: string } | null = null;
jest.mock('../lib/supabase', () => {
    const query = (): object => {
        const chain: object = new Proxy({}, {
            get: (_target, prop) => prop === 'then'
                ? (resolve: (r: unknown) => unknown) => Promise.resolve({ data: mockQueryError ? null : [], error: mockQueryError }).then(resolve)
                : () => chain,
        });
        return chain;
    };
    const channel = { on: () => channel, subscribe: () => channel };
    return {
        supabase: {
            auth: {
                getSession: jest.fn(async () => ({ data: { session: { user: { id: 'user-1' } } } })),
                getUser: (...args: unknown[]) => mockGetUser(...(args as [])),
            },
            from: () => ({ select: () => query() }),
            channel: () => channel,
            removeChannel: jest.fn(),
        },
    };
});

beforeEach(() => {
    mockQueryError = null;
    mockGetUser.mockClear();
});

it('reports the failed load offline instead of showing no accounts', async () => {
    mockQueryError = { message: 'Network request failed' };
    const { result } = renderHook(() => useBankConnections());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Network request failed');
    expect(mockGetUser).not.toHaveBeenCalled();
});

it('loads normally with no error when online', async () => {
    const { result } = renderHook(() => useBankConnections());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.accountsFailed).toBe(false);
});
