/**
 * featureNudges round-trip tests.
 *
 * AsyncStorage is mocked with an in-memory Map so tests don't pollute the
 * real RN storage layer. Analytics is also mocked because the production
 * implementation requires the PostHog client.
 */

const mockMemoryStore = new Map<string, string>();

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

jest.mock('../lib/analytics', () => ({
    track: jest.fn(),
    Analytics: {},
}));

import { hasSeenNudge, markNudgeSeen, NUDGE_KEYS, resetAllNudges } from '../lib/featureNudges';
import { track } from '../lib/analytics';

beforeEach(() => {
    mockMemoryStore.clear();
    (track as jest.Mock).mockClear();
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
        expect(track).toHaveBeenCalledWith('feature_nudge_dismissed', { key: NUDGE_KEYS.siriQuickExpense });
    });

    it('persists an action and reports seen on next read', async () => {
        await markNudgeSeen('user-1', NUDGE_KEYS.shareGoalsWithFriends, 'acted');
        const seen = await hasSeenNudge('user-1', NUDGE_KEYS.shareGoalsWithFriends);
        expect(seen).toBe(true);
        expect(track).toHaveBeenCalledWith('feature_nudge_acted', { key: NUDGE_KEYS.shareGoalsWithFriends });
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
