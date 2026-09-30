// A quiet run of the runway is assumed spent at min(steady pace, what was actually
// left per day when the run began) — never more than the pot held. Real user: a
// 73-day runway spent AHEAD of pace early, then went quiet; the assumed steady pace
// drained more than existed and the hero read 0 from day ~51 with 40% of the pool
// left. Also pins the hero's reason line for a runway that reads 0.

import { computeRunwayState, type RunwayRecord, type RunwayTxn } from '../lib/runway';
import { resolveHeroFigure, runwayZeroState } from '../lib/heroFigure';

const runway = (overrides: Partial<RunwayRecord> = {}): RunwayRecord => ({
    id: 'rw-1',
    user_id: 'u-1',
    starting_amount: 1000,
    currency: 'GBP',
    start_date: '2026-07-01',
    end_date: '2026-09-11', // 73 days inclusive
    reason: null,
    status: 'active',
    outcome: null,
    topups: [],
    ...overrides,
});
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const spend = (day: Date, amount: number, extra: Partial<RunwayTxn> = {}): RunwayTxn => ({
    id: `tx-${day.getTime()}-${amount}`,
    amount: -amount,
    category: 'Food',
    created_at: day.toISOString(),
    ...extra,
});

/** £120/day for the first five days (£600 of £1,000: far ahead of the £13.70/day pace). */
const earlyOverspend = () => [1, 2, 3, 4, 5].map(d => spend(at(2026, 7, d), 120));

describe('quiet run after early overspend', () => {
    it('sanity: 73 days, steady pace 13.70/day', () => {
        const s = computeRunwayState({ runway: runway(), transactions: earlyOverspend(), now: at(2026, 8, 20) });
        expect(s.totalDays).toBe(73);
    });

    it.each([
        [2026, 7, 20], [2026, 8, 1], [2026, 8, 10], [2026, 8, 20], [2026, 8, 25], [2026, 9, 5], [2026, 9, 10],
    ])('never 0 while money remains: %i-%i-%i', (y, m, d) => {
        const now = at(y, m, d);
        const s = computeRunwayState({ runway: runway(), transactions: earlyOverspend(), now });
        // £400 left, nothing logged since day 5.
        expect(s.spendableRemaining).toBe(400);
        expect(s.dailyAllowance).toBeGreaterThan(0);
        expect(s.todaySafeToSpend).toBeGreaterThan(0);
        // a quiet run is priced at what was actually left per day when it began
        // (400 over the 68 days left from day 6): the flat 5.88, never the 13.70 steady pace
        expect(s.dailyAllowance).toBeCloseTo(400 / 68, 2);
        expect(s.assumedUnloggedSpend).toBeLessThan(s.spendableRemaining);
    });

    it('day 51 (the reported shape): 40% of the pool left, hero is not 0 and has no zero reason', () => {
        const now = at(2026, 8, 20); // day 51
        const s = computeRunwayState({ runway: runway(), transactions: earlyOverspend(), now });
        expect(s.dayIndex).toBe(51);
        expect(s.todaySafeToSpend).toBeGreaterThan(5);
        expect(runwayZeroState(s)).toBeNull();
    });

    it('tomorrow is consistent with today for a user who stays quiet (flat, not a cliff)', () => {
        const s = computeRunwayState({ runway: runway(), transactions: earlyOverspend(), now: at(2026, 8, 20) });
        expect(s.tomorrowAllowance).toBeCloseTo(s.dailyAllowance, 1);
    });

    it('a user on or behind pace keeps the steady figure (nothing else moves)', () => {
        // £5/day for five days: £25 of £1,000 — left per day is higher than steady, so steady stands.
        const txns = [1, 2, 3, 4, 5].map(d => spend(at(2026, 7, d), 5));
        const s = computeRunwayState({ runway: runway(), transactions: txns, now: at(2026, 7, 20) });
        // days 6-19 are a 14-day quiet run: assumed at the steady 1000/73 — the cap (975/68 = 14.3) is higher
        expect(s.assumedUnloggedSpend).toBeCloseTo((1000 / 73) * 14, 6);
    });

    it('nothing logged at all is unchanged: flat pool / totalDays', () => {
        const s = computeRunwayState({ runway: runway(), transactions: [], now: at(2026, 8, 20) });
        expect(s.dailyAllowance).toBeCloseTo(1000 / 73, 1);
    });

    it('two quiet runs are each capped by what was left when THEY began', () => {
        // £500 on day 1, quiet 2-9 (run 1), £50 on day 10, quiet 11-30 (run 2).
        const txns = [spend(at(2026, 7, 1), 500), spend(at(2026, 7, 10), 50)];
        const s = computeRunwayState({ runway: runway(), transactions: txns, now: at(2026, 7, 31) });
        expect(s.spendableRemaining).toBe(450);
        expect(s.dailyAllowance).toBeGreaterThan(0);
        expect(s.assumedUnloggedSpend).toBeLessThan(450);
    });
});

describe('the hero says why a runway reads 0', () => {
    it('a spent-out runway (nothing left to spread) gets a reason with days to go', () => {
        const txns = [spend(at(2026, 7, 2), 1000)];
        const s = computeRunwayState({ runway: runway(), transactions: txns, now: at(2026, 7, 10) });
        expect(s.todaySafeToSpend).toBe(0);
        expect(runwayZeroState(s)).toEqual({ kind: 'runway_spent', daysLeft: s.daysLeft });
        expect(resolveHeroFigure({ runway: s, data: null }).safeToSpend).toBe(0);
    });

    it('a positive day, or a day merely spent out with allowance left, has no static zero reason', () => {
        const s = computeRunwayState({ runway: runway(), transactions: [], now: at(2026, 7, 10) });
        expect(runwayZeroState(s)).toBeNull();
        const spentOutToday = computeRunwayState({
            runway: runway(),
            transactions: [spend(at(2026, 7, 10), 200)],
            now: at(2026, 7, 10, 18),
        });
        expect(spentOutToday.todaySafeToSpend).toBe(0);
        expect(spentOutToday.dailyAllowance).toBeGreaterThan(0);
        expect(runwayZeroState(spentOutToday)).toBeNull();
    });

    it('an ended runway has no reason', () => {
        expect(runwayZeroState({ todaySafeToSpend: 0, dailyAllowance: 0, daysLeft: 0, currency: 'GBP' })).toBeNull();
        expect(runwayZeroState(null)).toBeNull();
    });
});
