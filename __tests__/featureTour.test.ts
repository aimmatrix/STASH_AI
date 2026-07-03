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

jest.mock('expo-application', () => ({
    __esModule: true,
    nativeApplicationVersion: '2.0.8',
}));
jest.mock('expo-constants', () => ({
    __esModule: true,
    default: { expoConfig: { version: '2.0.8' } },
}));

const mockHasSeenNudge = jest.fn<Promise<boolean>, [string, string]>();
const mockMarkNudgeSeen = jest.fn<Promise<void>, [string, string, string]>();

jest.mock('../lib/featureNudges', () => ({
    NUDGE_KEYS: { featureTourV1: 'featureTourV1', featureTourV2: 'featureTourV2' },
    hasSeenNudge: (...args: [string, string]) => mockHasSeenNudge(...args),
    markNudgeSeen: (...args: [string, string, string]) => mockMarkNudgeSeen(...args),
}));

import { markTourSeen, markWelcomeTourPending, resolvePendingTour } from '../lib/featureTour';
import { isWhatsNewDue, markWhatsNewSeen } from '../lib/whatsNew';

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
        expect(mockHasSeenNudge).toHaveBeenCalledWith(USER, 'featureTourV2');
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

    it('shows whatsnew once for a user who saw V1 but not V2, then never again', async () => {
        mockHasSeenNudge.mockResolvedValue(false);
        expect(await resolvePendingTour(USER)).toBe('whatsnew');

        await markTourSeen(USER, 'acted');
        expect(mockMarkNudgeSeen).toHaveBeenCalledWith(USER, 'featureTourV2', 'acted');

        mockHasSeenNudge.mockResolvedValue(true);
        expect(await resolvePendingTour(USER)).toBeNull();
    });

    it('fresh user gets welcome mode until the tour is marked seen, not whatsnew', async () => {
        mockHasSeenNudge.mockResolvedValue(false);
        await markWelcomeTourPending();
        expect(await resolvePendingTour(USER)).toBe('welcome');

        await markTourSeen(USER, 'acted');
        mockHasSeenNudge.mockResolvedValue(true);
        expect(await resolvePendingTour(USER)).toBeNull();
    });
});

describe('markTourSeen', () => {
    it('persists via the nudge table and clears the welcome flag', async () => {
        await markWelcomeTourPending();
        await markTourSeen(USER, 'acted');
        expect(mockMarkNudgeSeen).toHaveBeenCalledWith(USER, 'featureTourV2', 'acted');
        expect(mockMemoryStore.has('feature_tour_welcome_pending')).toBe(false);

        mockHasSeenNudge.mockResolvedValue(true);
        expect(await resolvePendingTour(USER)).toBeNull();
    });

    it('no-ops without a userId', async () => {
        await markTourSeen(undefined, 'dismissed');
        expect(mockMarkNudgeSeen).not.toHaveBeenCalled();
    });

    it('passes the dismissal reason through', async () => {
        await markTourSeen(USER, 'dismissed');
        expect(mockMarkNudgeSeen).toHaveBeenCalledWith(USER, 'featureTourV2', 'dismissed');
    });
});

describe('fresh install vs existing-user what\'s-new gating', () => {
    it('fresh user after onboarding + tour seen does not also get the version carousel', async () => {
        await markWelcomeTourPending();
        await markWhatsNewSeen();
        await markTourSeen(USER, 'acted');

        mockHasSeenNudge.mockResolvedValue(true);
        expect(await resolvePendingTour(USER)).toBeNull();
        await expect(isWhatsNewDue()).resolves.toBe(false);
    });
});
