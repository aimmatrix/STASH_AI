/* eslint-disable import/first */
/**
 * firstWins logic tests — the first-run "First Wins" checklist state
 * (lib/firstWins.ts). Covers the action-gated first-read detection (local flag
 * first, Atlas chat_history back-fill second, fail-closed on error) and the
 * retire/seen delegation to the nudge layer.
 *
 * jest.mock factories may only reference `mock`-prefixed outer variables.
 */

const mockMem = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMem.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockMem.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockMem.delete(k); }),
    },
}));

let mockConversationsResult: { data: unknown; error: unknown } = { data: [], error: null };
let mockChatHistoryResult: { data: unknown; error: unknown } = { data: null, error: null };
type MockBuilder = {
    select: jest.Mock;
    eq: jest.Mock;
    in: jest.Mock;
    limit: jest.Mock;
    maybeSingle: jest.Mock;
    then: Promise<{ data: unknown; error: unknown }>['then'];
};
const mockFrom = jest.fn((table: string) => {
    const resultForTable = () => (table === 'chat_history' ? mockChatHistoryResult : mockConversationsResult);
    const builder: MockBuilder = {
        select: jest.fn(() => builder),
        eq: jest.fn(() => builder),
        in: jest.fn(() => builder),
        limit: jest.fn(() => builder),
        maybeSingle: jest.fn(async () => resultForTable()),
        then: (onFulfilled, onRejected) => Promise.resolve(resultForTable()).then(onFulfilled, onRejected),
    };
    return builder;
});
jest.mock('../lib/supabase', () => ({ supabase: { from: (table: string) => mockFrom(table) } }));

const mockHasSeenNudge = jest.fn(async (_userId?: string, _key?: string) => false);
const mockMarkNudgeSeen = jest.fn(async (_userId?: string, _key?: string, _reason?: string) => undefined);
jest.mock('../lib/featureNudges', () => ({
    NUDGE_KEYS: { firstWinsV1: 'firstWinsV1' },
    hasSeenNudge: (userId: string, key: string) => mockHasSeenNudge(userId, key),
    markNudgeSeen: (userId: string, key: string, reason: string) => mockMarkNudgeSeen(userId, key, reason),
}));

import {
    markFirstReadDone,
    detectFirstReadDone,
    hasRetiredFirstWins,
    markFirstWinsRetired,
} from '../lib/firstWins';

beforeEach(() => {
    mockMem.clear();
    jest.clearAllMocks();
    mockConversationsResult = { data: [], error: null };
    mockChatHistoryResult = { data: null, error: null };
    mockHasSeenNudge.mockImplementation(async () => false);
});

describe('markFirstReadDone', () => {
    it('persists a per-user flag', async () => {
        await markFirstReadDone('u1');
        expect(mockMem.get('stash_first_read_done_u1')).toBe('1');
    });

    it('no-ops without a userId', async () => {
        await markFirstReadDone(null);
        expect(mockMem.size).toBe(0);
    });
});

describe('detectFirstReadDone', () => {
    it('returns true from the local flag without querying the DB', async () => {
        await markFirstReadDone('u1');
        const res = await detectFirstReadDone('u1');
        expect(res).toBe(true);
        expect(mockFrom).not.toHaveBeenCalled();
    });

    it('falls back to a user Atlas message and back-fills the flag', async () => {
        mockConversationsResult = { data: [{ id: 'c1' }], error: null };
        mockChatHistoryResult = { data: { id: 'm1' }, error: null };
        const res = await detectFirstReadDone('u2');
        expect(res).toBe(true);
        expect(mockFrom).toHaveBeenCalledWith('conversations');
        expect(mockFrom).toHaveBeenCalledWith('chat_history');
        expect(mockMem.get('stash_first_read_done_u2')).toBe('1');
    });

    it('returns false when no flag and no conversation exist', async () => {
        mockConversationsResult = { data: [], error: null };
        const res = await detectFirstReadDone('u3');
        expect(res).toBe(false);
    });

    it('fails closed (false) on a DB error so the read row stays actionable', async () => {
        mockConversationsResult = { data: [{ id: 'c1' }], error: { message: 'boom' } };
        const res = await detectFirstReadDone('u4');
        expect(res).toBe(false);
        expect(mockMem.get('stash_first_read_done_u4')).toBeUndefined();
    });

    it('returns false without a userId', async () => {
        const res = await detectFirstReadDone(undefined);
        expect(res).toBe(false);
        expect(mockFrom).not.toHaveBeenCalled();
    });
});

describe('retire state', () => {
    it('hasRetiredFirstWins delegates to the firstWinsV1 nudge', async () => {
        mockHasSeenNudge.mockImplementation(async () => true);
        const res = await hasRetiredFirstWins('u1');
        expect(res).toBe(true);
        expect(mockHasSeenNudge).toHaveBeenCalledWith('u1', 'firstWinsV1');
    });

    it('hasRetiredFirstWins fails closed (true/hidden) without a userId', async () => {
        const res = await hasRetiredFirstWins(null);
        expect(res).toBe(true);
        expect(mockHasSeenNudge).not.toHaveBeenCalled();
    });

    it('markFirstWinsRetired records the nudge as acted', async () => {
        await markFirstWinsRetired('u1');
        expect(mockMarkNudgeSeen).toHaveBeenCalledWith('u1', 'firstWinsV1', 'acted');
    });

    it('markFirstWinsRetired no-ops without a userId', async () => {
        await markFirstWinsRetired(undefined);
        expect(mockMarkNudgeSeen).not.toHaveBeenCalled();
    });
});
