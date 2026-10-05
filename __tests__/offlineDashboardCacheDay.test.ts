/**
 * Audit B8c (2026-09-29): the offline dashboard cache is good for 4 hours, so a
 * snapshot written at 23:30 is still served at 01:00 — but its "left today" is
 * YESTERDAY's. It may still fill the wallet, activity and budgets; the hero must
 * not present its figure as today's. getCachedDashboardData flags it.
 */
import { cacheDashboardData, getCachedDashboardData } from '../lib/offlineQueue';
import { localDayKey, isSameLocalDay, msUntilNextLocalMidnight } from '../lib/localDay';

jest.mock('@react-native-async-storage/async-storage', () => {
    const store = new Map<string, string>();
    return {
        getItem: jest.fn(async (k: string) => store.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { store.delete(k); }),
        multiRemove: jest.fn(async (ks: string[]) => { ks.forEach(k => store.delete(k)); }),
    };
});
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));

afterEach(() => jest.useRealTimers());

describe('getCachedDashboardData across local midnight', () => {
    it('same day: served as-is, no flag', async () => {
        jest.useFakeTimers({ now: new Date(2026, 8, 9, 20, 0, 0) });
        await cacheDashboardData({ safeToSpend: 12, walletBalance: 100 }, 'u1');
        jest.setSystemTime(new Date(2026, 8, 9, 22, 30, 0));
        const cached = await getCachedDashboardData('u1');
        expect(cached).toEqual({ safeToSpend: 12, walletBalance: 100 });
        expect(cached.heroStale).toBeUndefined();
    });

    it('written yesterday, still inside the 4h window: served WITH heroStale so the hero says unavailable', async () => {
        jest.useFakeTimers({ now: new Date(2026, 8, 9, 23, 30, 0) });
        await cacheDashboardData({ safeToSpend: 12, walletBalance: 100 }, 'u1');
        jest.setSystemTime(new Date(2026, 8, 10, 1, 0, 0));
        const cached = await getCachedDashboardData('u1');
        expect(cached).toMatchObject({ safeToSpend: 12, walletBalance: 100, heroStale: true });
    });

    it('older than 4 hours is still dropped outright', async () => {
        jest.useFakeTimers({ now: new Date(2026, 8, 9, 12, 0, 0) });
        await cacheDashboardData({ safeToSpend: 12 }, 'u1');
        jest.setSystemTime(new Date(2026, 8, 9, 17, 0, 0));
        expect(await getCachedDashboardData('u1')).toBeNull();
    });
});

describe('lib/localDay', () => {
    it('keys the LOCAL calendar day, not the UTC one', () => {
        expect(localDayKey(new Date(2026, 8, 9, 23, 59, 59))).toBe('2026-09-09');
        expect(localDayKey(new Date(2026, 8, 10, 0, 0, 0))).toBe('2026-09-10');
        expect(isSameLocalDay(new Date(2026, 8, 9, 0, 0, 1), new Date(2026, 8, 9, 23, 59, 59))).toBe(true);
        expect(isSameLocalDay(new Date(2026, 8, 9, 23, 59, 59), new Date(2026, 8, 10, 0, 0, 0))).toBe(false);
    });
    it('counts down to the next local midnight, DST-safe, always positive', () => {
        expect(msUntilNextLocalMidnight(new Date(2026, 8, 9, 23, 0, 0))).toBe(3600_000);
        expect(msUntilNextLocalMidnight(new Date(2026, 8, 9, 0, 0, 0))).toBe(24 * 3600_000);
        expect(msUntilNextLocalMidnight(new Date(2026, 8, 9, 23, 59, 59, 999))).toBe(1);
    });
});

describe('the hero withholds a stale-day snapshot', () => {
    it('app/(tabs)/index.tsx maps heroStale to the unavailable state and the resolver to zero', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8') as string;
        expect(src).toContain('!!data?.heroStale && !activeRunwayState');
    });
});
