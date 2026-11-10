import { renderHook, waitFor } from '@testing-library/react-native';
import { useChatPreviews } from '../hooks/useChatPreviews';

const mockSetCachedTile = jest.fn();
const mockPeekCachedTile = jest.fn();
const REJECT = 'reject';
const mockResponses: Record<string, any> = {};

jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('../context/AuthContext', () => {
    const user = { id: 'user-1' };
    return { useAuth: () => ({ user }) };
});
jest.mock('../lib/tileCache', () => ({
    peekCachedTile: (...args: unknown[]) => mockPeekCachedTile(...args),
    setCachedTile: (...args: unknown[]) => mockSetCachedTile(...args),
}));
jest.mock('../lib/supabase', () => {
    const builder = (table: string) => {
        const chain: any = {
            select: () => chain,
            eq: () => chain,
            in: () => chain,
            order: () => chain,
            then: (resolve: (v: unknown) => void, reject: (e: unknown) => void) =>
                (mockResponses[table] === REJECT
                    ? Promise.reject(new Error('Network request failed'))
                    : Promise.resolve(mockResponses[table])
                ).then(resolve, reject),
        };
        return chain;
    };
    const channel: any = { on: () => channel, subscribe: () => channel };
    return { supabase: { from: builder, channel: () => channel, removeChannel: jest.fn() } };
});


const SEED = {
    assistants: {
        atlas: { status: 'new_message', lastActivityAt: '2026-11-01T10:00:00Z' },
        solon: { status: 'read', lastActivityAt: '2026-11-01T09:00:00Z' },
    },
    groups: { g1: { goalId: 'g1', status: 'received', lastActivityAt: '2026-11-01T08:00:00Z', unreadCount: 0 } },
};
const GOALS = ['g1'];

beforeEach(() => {
    jest.clearAllMocks();
    mockPeekCachedTile.mockReturnValue({ data: SEED, ageMs: 1 });
    mockResponses.conversations = { data: [], error: null };
    mockResponses.goal_chat_messages = { data: [], error: null };
    mockResponses.goal_chat_views = { data: [], error: null };
});

describe('useChatPreviews failed reads', () => {
    test.each(['conversations', 'goal_chat_messages', 'goal_chat_views'])(
        'an error from %s keeps the seeded state, clears loading and does not write the tile',
        async (table) => {
            mockResponses[table] = { data: null, error: { message: 'Network request failed' } };
            const { result } = renderHook(() => useChatPreviews(GOALS));
            await waitFor(() => expect(result.current.loading).toBe(false));
            expect(result.current.assistants).toEqual(SEED.assistants);
            expect(result.current.groups).toEqual(SEED.groups);
            expect(mockSetCachedTile).not.toHaveBeenCalled();
        },
    );

    test('a rejected request behaves the same', async () => {
        mockResponses.conversations = REJECT;
        const { result } = renderHook(() => useChatPreviews(GOALS));
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.assistants).toEqual(SEED.assistants);
        expect(mockSetCachedTile).not.toHaveBeenCalled();
    });

    test('a good read still updates the state and writes the tile', async () => {
        mockResponses.conversations = {
            data: [{ persona: 'atlas', updated_at: '2026-11-02T10:00:00Z', last_opened_at: '2026-11-02T10:00:00Z' }],
            error: null,
        };
        const { result } = renderHook(() => useChatPreviews(GOALS));
        await waitFor(() => expect(mockSetCachedTile).toHaveBeenCalledTimes(1));
        expect(result.current.assistants.atlas.status).toBe('read');
        expect(result.current.groups.g1.status).toBe('new_chat');
        expect(result.current.loading).toBe(false);
    });
});
