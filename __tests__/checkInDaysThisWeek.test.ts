/**
 * The plan card's reward line counts days this week (Mon–Sun, device time)
 * with a balance check-in (launch review 2026-09-27, 5.3).
 */
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { countCheckInDays } from '../lib/balanceCheckIn';

describe('countCheckInDays', () => {
    // Wednesday 1 Oct 2026, noon local: the week is Mon 29 Sep – Sun 5 Oct.
    const start = new Date(2026, 8, 29, 0, 0, 0, 0);
    const end = new Date(2026, 9, 6, 0, 0, 0, 0);
    const at = (day: number, hour: number) => new Date(2026, 8, day, hour, 15).toISOString();

    it('counts distinct local days, not rows', () => {
        expect(countCheckInDays([at(29, 9), at(29, 21), at(30, 8), new Date(2026, 9, 1, 7).toISOString()], { start, end })).toBe(3);
    });

    it('ignores check-ins outside the week, missing values and junk', () => {
        expect(countCheckInDays([at(28, 23), null, undefined, 'not a date', at(30, 10)], { start, end })).toBe(1);
    });

    it('is zero with nothing', () => {
        expect(countCheckInDays([], { start, end })).toBe(0);
    });
});

describe('fetchCheckInDaysThisWeek counts no-change check-ins from the device list', () => {
    // A "same as last time" check-in writes no row, so only this device knows.
    const store: Record<string, string> = {};
    beforeEach(() => {
        for (const k of Object.keys(store)) delete store[k];
        const AsyncStorage = jest.requireMock('@react-native-async-storage/async-storage');
        (AsyncStorage.getItem as jest.Mock).mockImplementation(async (k: string) => store[k] ?? null);
        (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => { store[k] = v; });
    });

    it('three check-ins this week with no rows still read as three days', async () => {
        const { rememberCheckIn, fetchCheckInDaysThisWeek } = jest.requireActual('../lib/balanceCheckIn') as typeof import('../lib/balanceCheckIn');
        const { supabase } = jest.requireMock('../lib/supabase') as { supabase: Record<string, unknown> };
        supabase.from = () => {
            const chain: Record<string, unknown> = {};
            for (const m of ['select', 'eq', 'gte']) chain[m] = () => chain;
            chain.limit = async () => ({ data: [], error: null });
            return chain;
        };
        const now = new Date(2026, 9, 1, 12, 0, 0); // Wed 1 Oct
        await rememberCheckIn('u1', new Date(2026, 8, 29, 9));
        await rememberCheckIn('u1', new Date(2026, 8, 30, 9));
        await rememberCheckIn('u1', new Date(2026, 9, 1, 9));
        expect(await fetchCheckInDaysThisWeek('u1', now)).toBe(3);
    });
});
