/**
 * featureNudges round-trip tests.
 *
 * AsyncStorage is mocked with an in-memory Map so tests don't pollute the
 * real RN storage layer. Supabase is mocked in-memory so Jest never pulls in
 * expo-secure-store / native modules.
 */

const mockMemoryStore = new Map<string, string>();

type MockNudgeSelectChain = {
    eq: jest.Mock;
    maybeSingle: jest.Mock;
};

jest.mock('../lib/supabase', () => {
    const mockFeatureNudgeRows = new Set<string>();
    (globalThis as unknown as { __TEST_FEATURE_NUDGE_ROWS__: Set<string> }).__TEST_FEATURE_NUDGE_ROWS__ =
        mockFeatureNudgeRows;

    return {
        supabase: {
            from: jest.fn(() => ({
                select: jest.fn(() => {
                    let userId = '';
                    let nudgeKey = '';
                    const chain = {} as MockNudgeSelectChain;
                    chain.eq = jest.fn((_col: string, val: string) => {
                        if (_col === 'user_id') userId = val;
                        if (_col === 'nudge_key') nudgeKey = val;
                        return chain;
                    });
                    chain.maybeSingle = jest.fn(async () => {
                        const rowKey = `${userId}:${nudgeKey}`;
                        const has = mockFeatureNudgeRows.has(rowKey);
                        return { data: has ? { user_id: userId } : null, error: null };
                    });
                    return chain;
                }),
                upsert: jest.fn(async (row: { user_id: string; nudge_key: string }) => {
                    mockFeatureNudgeRows.add(`${row.user_id}:${row.nudge_key}`);
                }),
                delete: jest.fn(() => ({
                    eq: jest.fn((_col: string, userId: string) => ({
                        in: jest.fn(async (_nudgeCol: string, keys: string[]) => {
                            for (const k of keys) {
                                mockFeatureNudgeRows.delete(`${userId}:${k}`);
                            }
                        }),
                    })),
                })),
            })),
        },
    };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => {
            mockMemoryStore.set(k, v);
        }),
        removeItem: jest.fn(async (k: string) => {
            mockMemoryStore.delete(k);
        }),
    },
}));

import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS, resetAllNudges } from '../lib/featureNudges';

beforeEach(() => {
    mockMemoryStore.clear();
    (globalThis as unknown as { __TEST_FEATURE_NUDGE_ROWS__?: Set<string> }).__TEST_FEATURE_NUDGE_ROWS__?.clear();
});

describe('featureNudges', () => {
    it('returns false for an unseen nudge', async () => {
        const seen = await hasSeenNudge('user-1', NUDGE_KEYS.siriQuickExpense);
        expect(seen).toBe(false);
    });

    it('persists a dismissal and reports seen on next read', async () => {
        await markNudgeSeen('user-1', NUDGE_KEYS.siriQuickExpense, 'dismissed');
        const seen = await hasSeenNudge('user-1', NUDGE_KEYS.siriQuickExpense);
        expect(seen).toBe(true);
    });

    it('persists an action and reports seen on next read', async () => {
        await markNudgeSeen('user-1', NUDGE_KEYS.shareGoalsWithFriends, 'acted');
        const seen = await hasSeenNudge('user-1', NUDGE_KEYS.shareGoalsWithFriends);
        expect(seen).toBe(true);
    });

    it('keeps state isolated per user', async () => {
        await markNudgeSeen('user-A', NUDGE_KEYS.importSubsToFindThem, 'dismissed');
        const seenForA = await hasSeenNudge('user-A', NUDGE_KEYS.importSubsToFindThem);
        const seenForB = await hasSeenNudge('user-B', NUDGE_KEYS.importSubsToFindThem);
        expect(seenForA).toBe(true);
        expect(seenForB).toBe(false);
    });

    it('returns true (i.e. fail-safe hide) when no userId is provided', async () => {
        const seen = await hasSeenNudge('', NUDGE_KEYS.siriQuickExpense);
        expect(seen).toBe(true);
    });

    it('resetAllNudges clears every key for the user', async () => {
        await markNudgeSeen('user-1', NUDGE_KEYS.siriQuickExpense, 'dismissed');
        await markNudgeSeen('user-1', NUDGE_KEYS.shareGoalsWithFriends, 'dismissed');
        await markNudgeSeen('user-1', NUDGE_KEYS.importSubsToFindThem, 'dismissed');

        await resetAllNudges('user-1');

        expect(await hasSeenNudge('user-1', NUDGE_KEYS.siriQuickExpense)).toBe(false);
        expect(await hasSeenNudge('user-1', NUDGE_KEYS.shareGoalsWithFriends)).toBe(false);
        expect(await hasSeenNudge('user-1', NUDGE_KEYS.importSubsToFindThem)).toBe(false);
    });
});
