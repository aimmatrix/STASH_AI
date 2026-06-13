/**
 * Feature-tour orchestration tests (lib/featureTour.ts).
 *
 * featureNudges is mocked directly (its own round-trip behaviour is covered by
 * featureNudges.test.ts) and AsyncStorage uses an in-memory map, so the suite
 * never pulls in supabase / native modules.
 */

const mockMemoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockMemoryStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockMemoryStore.delete(k); }),
    },
}));

const mockHasSeenNudge = jest.fn<Promise<boolean>, [string, string]>();
const mockMarkNudgeSeen = jest.fn<Promise<void>, [string, string, string]>();

jest.mock('../lib/featureNudges', () => ({
    NUDGE_KEYS: { featureTourV1: 'featureTourV1' },
    hasSeenNudge: (...args: [string, string]) => mockHasSeenNudge(...args),
    markNudgeSeen: (...args: [string, string, string]) => mockMarkNudgeSeen(...args),
}));

import { markTourSeen, markWelcomeTourPending, resolvePendingTour } from '../lib/featureTour';

const USER = 'user-1';

beforeEach(() => {
    mockMemoryStore.clear();
    mockHasSeenNudge.mockReset();
    mockMarkNudgeSeen.mockReset();
    mockMarkNudgeSeen.mockResolvedValue(undefined);
});

describe('resolvePendingTour', () => {
    it('returns null without a userId (never queries the nudge table)', async () => {
        expect(await resolvePendingTour(undefined)).toBeNull();
        expect(await resolvePendingTour(null)).toBeNull();
        expect(mockHasSeenNudge).not.toHaveBeenCalled();
    });

    it('returns null when the tour version was already seen', async () => {
        mockHasSeenNudge.mockResolvedValue(true);
        expect(await resolvePendingTour(USER)).toBeNull();
        expect(mockHasSeenNudge).toHaveBeenCalledWith(USER, 'featureTourV1');
    });

    it('returns "welcome" when onboarding armed the welcome flag', async () => {
        mockHasSeenNudge.mockResolvedValue(false);
        await markWelcomeTourPending();
        expect(await resolvePendingTour(USER)).toBe('welcome');
    });

    it('returns "whatsnew" for an unseen user with no welcome flag (existing user)', async () => {
        mockHasSeenNudge.mockResolvedValue(false);
        expect(await resolvePendingTour(USER)).toBe('whatsnew');
    });
});

describe('markTourSeen', () => {
    it('persists via the nudge table and clears the welcome flag', async () => {
        await markWelcomeTourPending();
        await markTourSeen(USER, 'acted');
        expect(mockMarkNudgeSeen).toHaveBeenCalledWith(USER, 'featureTourV1', 'acted');
        expect(mockMemoryStore.has('feature_tour_welcome_pending')).toBe(false);

        // A later resolve must not resurrect the tour even if hasSeenNudge
        // were to momentarily report unseen — the mode falls back to whatsnew.
        mockHasSeenNudge.mockResolvedValue(true);
        expect(await resolvePendingTour(USER)).toBeNull();
    });

    it('no-ops without a userId', async () => {
        await markTourSeen(undefined, 'dismissed');
        expect(mockMarkNudgeSeen).not.toHaveBeenCalled();
    });

    it('passes the dismissal reason through', async () => {
        await markTourSeen(USER, 'dismissed');
        expect(mockMarkNudgeSeen).toHaveBeenCalledWith(USER, 'featureTourV1', 'dismissed');
    });
});
