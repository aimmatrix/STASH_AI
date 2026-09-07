/**
 * __tests__/planHome.test.ts
 *
 * The Home marker and the Pro-card snooze. Both are best-effort AsyncStorage
 * helpers: a corrupt or half-written value must read as "no marker" / "not
 * snoozed" rather than throw into a dashboard that cannot recover.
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
        multiRemove: jest.fn(async (keys: string[]) => {
            keys.forEach((k) => mockMemoryStore.delete(k));
        }),
    },
}));

import {
    PLAN_HOME_KEY,
    clearPlanHome,
    isProCardSnoozed,
    markPlanHome,
    readPlanHome,
    snoozeProCard,
} from '../lib/plan/planHome';

const MARKER = { userId: 'user-1', endDate: '2026-10-05', dateMode: 'date' as const, savedAt: '2026-09-07T10:00:00.000Z' };

beforeEach(() => mockMemoryStore.clear());

describe('planHome marker', () => {
    it('round-trips through storage', async () => {
        await markPlanHome(MARKER);
        expect(mockMemoryStore.has(PLAN_HOME_KEY)).toBe(true);
        await expect(readPlanHome()).resolves.toEqual(MARKER);
    });

    it('reads as null when nothing was written', async () => {
        await expect(readPlanHome()).resolves.toBeNull();
    });

    it('reads a corrupt blob as no marker rather than throwing', async () => {
        mockMemoryStore.set(PLAN_HOME_KEY, '{not json');
        await expect(readPlanHome()).resolves.toBeNull();
    });

    it('rejects a marker missing the fields the card dereferences', async () => {
        mockMemoryStore.set(PLAN_HOME_KEY, JSON.stringify({ dateMode: 'date' }));
        await expect(readPlanHome()).resolves.toBeNull();

        mockMemoryStore.set(PLAN_HOME_KEY, JSON.stringify({ endDate: '2026-10-05', dateMode: 'weird' }));
        await expect(readPlanHome()).resolves.toBeNull();
    });

    it('reads a marker written before userId existed as an empty owner', async () => {
        mockMemoryStore.set(PLAN_HOME_KEY, JSON.stringify({ endDate: '2026-10-05', dateMode: 'date', savedAt: '' }));
        await expect(readPlanHome()).resolves.toMatchObject({ userId: '' });
    });

    it('tolerates a marker with no savedAt', async () => {
        mockMemoryStore.set(PLAN_HOME_KEY, JSON.stringify({ endDate: '2026-10-05', dateMode: 'target' }));
        await expect(readPlanHome()).resolves.toEqual({
            userId: '',
            endDate: '2026-10-05',
            dateMode: 'target',
            savedAt: '',
        });
    });

    it('clearing removes the marker and the snooze together', async () => {
        await markPlanHome(MARKER);
        await snoozeProCard(new Date('2026-09-07T10:00:00Z'));
        await clearPlanHome();
        await expect(readPlanHome()).resolves.toBeNull();
        await expect(isProCardSnoozed(new Date('2026-09-08T10:00:00Z'))).resolves.toBe(false);
    });
});

describe('pro card snooze', () => {
    const NOW = new Date('2026-09-07T10:00:00Z');

    it('is not snoozed by default', async () => {
        await expect(isProCardSnoozed(NOW)).resolves.toBe(false);
    });

    it('hides the card for seven days, then shows it again', async () => {
        await snoozeProCard(NOW);
        await expect(isProCardSnoozed(new Date('2026-09-13T10:00:00Z'))).resolves.toBe(true);
        await expect(isProCardSnoozed(new Date('2026-09-14T10:00:01Z'))).resolves.toBe(false);
    });

    it('treats a non-numeric stored value as not snoozed', async () => {
        await snoozeProCard(NOW);
        const key = [...mockMemoryStore.keys()].find((k) => k !== PLAN_HOME_KEY);
        mockMemoryStore.set(key as string, 'soon');
        await expect(isProCardSnoozed(NOW)).resolves.toBe(false);
    });
});
