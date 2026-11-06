/**
 * Catch-up "Nothing today" and the money (owner decision, 4 Nov 2026): a declared no-spend day stops the
 * app ASSUMING spending on that exact day. Nothing else about the figure may change.
 *
 *   1. Flag off (nothing declared) the figure is byte-for-byte what it was: omitted, undefined, null, [] agree.
 *   2. Flag on, a declaration removes ONLY that date's unlogged-day assumption: not its neighbours, not a
 *      quiet run's other days, not a leading gap's other days. A declaration is not a logged day.
 *   3. Undo (stop passing the day) restores the baseline; real spending on that day wins over a declaration.
 *   4. The shared figure loader (computeSafeToSpend) and the runway read the same declared days.
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));

import { unloggedDayNumbers } from '../lib/unloggedDays';
import { deriveSafeToSpend, type SafeToSpendInputs, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { computeRunwayState, type RunwayRecord, type RunwayTxn } from '../lib/runway';
import { computeSafeToSpend, type LoadedSafeToSpendInputs } from '../lib/safeToSpendInputs';
import { getCurrentDeclaredNoSpendDays, getDeclaredNoSpendDays, setDeclaredNoSpendDays } from '../lib/catchUpNoSpendDays';
import { localDayNumber } from '../utils/calendarDays';

const set = (...d: number[]) => new Set(d);

describe('lib/unloggedDays exemptDays', () => {
    it('no exempt days is the same answer as before, however it is spelled', () => {
        const cases: Array<[Set<number>, number, number]> = [
            [set(2, 4), 0, 10], [set(0, 3, 6), 0, 8], [set(0, 4), 0, 5], [set(), 5, 9], [set(9), 5, 9],
        ];
        for (const [loggedDays, startDay, viewDay] of cases) {
            const base = unloggedDayNumbers({ loggedDays, startDay, viewDay });
            expect(unloggedDayNumbers({ loggedDays, startDay, viewDay, exemptDays: undefined })).toEqual(base);
            expect(unloggedDayNumbers({ loggedDays, startDay, viewDay, exemptDays: null })).toEqual(base);
            expect(unloggedDayNumbers({ loggedDays, startDay, viewDay, exemptDays: [] })).toEqual(base);
        }
    });

    it('a quiet run: declaring the middle day exempts that day only (Tue and Thu keep their treatment)', () => {
        // Mon (0) logged, Tue-Thu (1,2,3) quiet, Fri (4) logged: all three would be assumed.
        const base = unloggedDayNumbers({ loggedDays: set(0, 4), startDay: 0, viewDay: 5 });
        expect(base).toEqual([1, 2, 3]);
        expect(unloggedDayNumbers({ loggedDays: set(0, 4), startDay: 0, viewDay: 5, exemptDays: [2] })).toEqual([1, 3]);
    });

    it('a declaration is not a logged day: it does not split a quiet run or mark neighbours known', () => {
        // If day 2 were "logged", the run 1..3 would break into two short runs and nothing would be assumed.
        expect(unloggedDayNumbers({ loggedDays: set(0, 2, 4), startDay: 0, viewDay: 5 })).toEqual([]);
        expect(unloggedDayNumbers({ loggedDays: set(0, 4), startDay: 0, viewDay: 5, exemptDays: [2] })).toEqual([1, 3]);
    });

    it('a leading gap: one declared date exempts only that date; several exempt only those', () => {
        // Window 5..8 with the first log on day 9: the whole lead-in is assumed.
        expect(unloggedDayNumbers({ loggedDays: set(9), startDay: 5, viewDay: 9 })).toEqual([5, 6, 7, 8]);
        expect(unloggedDayNumbers({ loggedDays: set(9), startDay: 5, viewDay: 9, exemptDays: [6] })).toEqual([5, 7, 8]);
        expect(unloggedDayNumbers({ loggedDays: set(9), startDay: 5, viewDay: 9, exemptDays: [5, 8] })).toEqual([6, 7]);
    });

    it('a declaration also lifts a forced (like-for-like) day, and a day outside the window changes nothing', () => {
        expect(unloggedDayNumbers({ loggedDays: set(0, 4), startDay: 0, viewDay: 5, forcedUnlogged: [2], exemptDays: [2] })).toEqual([1, 3]);
        expect(unloggedDayNumbers({ loggedDays: set(0, 4), startDay: 0, viewDay: 5, exemptDays: [-3, 4, 99] })).toEqual([1, 2, 3]);
    });

    it('real spending on the declared day wins: a logged day was never assumed, declared or not', () => {
        const withSpend = unloggedDayNumbers({ loggedDays: set(0, 2, 6), startDay: 0, viewDay: 7 });
        expect(unloggedDayNumbers({ loggedDays: set(0, 2, 6), startDay: 0, viewDay: 7, exemptDays: [2] })).toEqual(withSpend);
    });
});

// ─── The Home figure (lib/safeToSpend.ts) ───────────────────────────────────────

const profile: SafeToSpendProfile = {
    monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
};
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour, 0, 0);
const dayNum = (k: number) => localDayNumber(day(k));
const coffee = (k: number, amount = 4): SafeToSpendTxn => ({ amount: -amount, category: 'Food', merchant: 'Pret', created_at: day(k, 10) });

function inputsFor(now: Date, transactions: SafeToSpendTxn[], over: Partial<SafeToSpendInputs> = {}): SafeToSpendInputs {
    return { profile, transactions, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now, ...over };
}

describe('the Home figure with the flag off', () => {
    const scenarios: Array<[string, Date, SafeToSpendTxn[]]> = [
        ['nothing ever logged', day(5), []],
        ['one log then a quiet run', day(6), [coffee(0)]],
        ['logged most days', day(6), [coffee(0), coffee(1), coffee(2), coffee(4), coffee(5)]],
    ];
    it.each(scenarios)('%s: omitted, undefined, null and [] give the identical result', (_name, now, txns) => {
        const base = deriveSafeToSpend(inputsFor(now, txns));
        expect(deriveSafeToSpend(inputsFor(now, txns, { noSpendDays: undefined }))).toEqual(base);
        expect(deriveSafeToSpend(inputsFor(now, txns, { noSpendDays: null }))).toEqual(base);
        expect(deriveSafeToSpend(inputsFor(now, txns, { noSpendDays: [] }))).toEqual(base);
    });
});

describe('the Home figure with a declared "Nothing today"', () => {
    // One log on day 0, then quiet days 1..5; viewing day 6. Days 1-5 are an assumed run.
    const now = day(6);
    const txns = [coffee(0)];
    const base = deriveSafeToSpend(inputsFor(now, txns));

    it('sanity: the baseline assumes the quiet run', () => {
        expect(base.unloggedDayNumbers).toEqual([1, 2, 3, 4, 5].map(dayNum));
        expect(base.assumedUnloggedSpend).toBeGreaterThan(0);
    });

    it('removes exactly the declared date from the assumed days and nothing else', () => {
        const declared = deriveSafeToSpend(inputsFor(now, txns, { noSpendDays: [dayNum(3)] }));
        expect(declared.unloggedDayNumbers).toEqual([1, 2, 4, 5].map(dayNum));
        expect(declared.assumedUnloggedSpend).toBeLessThan(base.assumedUnloggedSpend);
        // The ledger side is untouched: no spending was added or removed, and no balance moved.
        expect(declared.todaySpending).toBe(base.todaySpending);
        expect(declared.cycleBudget).toBe(base.cycleBudget);
        expect(declared.payCycle).toEqual(base.payCycle);
    });

    it('a declaration that touches no assumed day is the identical figure', () => {
        const outside = deriveSafeToSpend(inputsFor(now, txns, { noSpendDays: [dayNum(0), dayNum(40), dayNum(-9)] }));
        expect(outside).toEqual(base);
    });

    it('undo restores the baseline exactly', () => {
        const declared = deriveSafeToSpend(inputsFor(now, txns, { noSpendDays: [dayNum(3)] }));
        const undone = deriveSafeToSpend(inputsFor(now, txns, { noSpendDays: [] }));
        expect(declared).not.toEqual(base);
        expect(undone).toEqual(base);
    });

    it('spending logged on the declared day cancels the declaration', () => {
        const spent = [coffee(0), coffee(3)];
        const without = deriveSafeToSpend(inputsFor(now, spent));
        const withDecl = deriveSafeToSpend(inputsFor(now, spent, { noSpendDays: [dayNum(3)] }));
        expect(withDecl).toEqual(without);
    });
});

// ─── The runway (lib/runway.ts) ─────────────────────────────────────────────────

const runway: RunwayRecord = {
    id: 'rw-1', user_id: 'u-1', starting_amount: 1000, currency: 'GBP', start_date: '2026-07-01', end_date: '2026-09-11',
    reason: null, status: 'active', outcome: null, topups: [],
};
const rAt = (m: number, d: number, h = 12) => new Date(2026, m - 1, d, h);
const rSpend = (when: Date, amount: number): RunwayTxn => ({
    id: `tx-${when.getTime()}`, amount: -amount, category: 'Food', created_at: when.toISOString(),
});
const rDay = (m: number, d: number) => localDayNumber(rAt(m, d));

describe('the runway', () => {
    const txns = [rSpend(rAt(7, 1), 20)];
    const now = rAt(7, 12);

    it('flag off: omitted, undefined, null and [] are the same state', () => {
        const base = computeRunwayState({ runway, transactions: txns, now });
        for (const noSpendDays of [undefined, null, []] as const) {
            expect(computeRunwayState({ runway, transactions: txns, now, noSpendDays })).toEqual(base);
        }
    });

    it('a declared past day lifts only that day from the assumption; spending and the pot are unchanged', () => {
        const base = computeRunwayState({ runway, transactions: txns, now });
        const declared = computeRunwayState({ runway, transactions: txns, now, noSpendDays: [rDay(7, 5)] });
        expect(base.assumedUnloggedSpend).toBeGreaterThan(0);
        expect(declared.assumedUnloggedSpend).toBeLessThan(base.assumedUnloggedSpend);
        expect(declared.spent).toBe(base.spent);
        expect(declared.spendableRemaining).toBe(base.spendableRemaining);
        expect(declared.totalDays).toBe(base.totalDays);
    });

    it('a declaration outside the assumed days is the identical state', () => {
        const base = computeRunwayState({ runway, transactions: txns, now });
        expect(computeRunwayState({ runway, transactions: txns, now, noSpendDays: [rDay(7, 1), rDay(12, 25)] })).toEqual(base);
    });

    it('"Nothing today" makes today a known day for the guide, and nothing else about the state moves', () => {
        const base = computeRunwayState({ runway, transactions: txns, now });
        const declared = computeRunwayState({ runway, transactions: txns, now, noSpendDays: [rDay(7, 12)] });
        expect(base.hasLoggedToday).toBe(false);
        expect(declared.hasLoggedToday).toBe(true);
        expect(declared.spent).toBe(base.spent);
        expect(declared.spendableRemaining).toBe(base.spendableRemaining);
        expect(declared.dailyAllowance).toBe(base.dailyAllowance);
    });

    it('declaring another day does not make today known', () => {
        expect(computeRunwayState({ runway, transactions: txns, now, noSpendDays: [rDay(7, 11)] }).hasLoggedToday).toBe(false);
    });
});

// ─── One declared set for every consumer ────────────────────────────────────────

describe('the shared figure loader and the store', () => {
    afterEach(() => { setDeclaredNoSpendDays(null, []); });

    const now = day(6);
    const loaded = inputsFor(now, [coffee(0)]) as unknown as LoadedSafeToSpendInputs;

    it('with nothing declared (flag off) computeSafeToSpend is the engine run on its inputs, unchanged', () => {
        expect(getCurrentDeclaredNoSpendDays()).toBeUndefined();
        expect(computeSafeToSpend(loaded, now)).toEqual(deriveSafeToSpend({ ...loaded, now }));
    });

    it('with days declared it reads the same set Home does', () => {
        const key = (k: number) => `2026-09-0${1 + k}`;
        expect(setDeclaredNoSpendDays('u-1', [key(3)])).toBe(true);
        expect(getCurrentDeclaredNoSpendDays()).toEqual([dayNum(3)]);
        expect(computeSafeToSpend(loaded, now)).toEqual(deriveSafeToSpend({ ...loaded, now, noSpendDays: [dayNum(3)] }));
    });

    it('is per account: another login reads none of it, and clearing leaves nothing behind', () => {
        setDeclaredNoSpendDays('u-1', ['2026-09-04']);
        expect(getDeclaredNoSpendDays('u-2')).toBeUndefined();
        expect(getDeclaredNoSpendDays('u-1')).toEqual([dayNum(3)]);
        setDeclaredNoSpendDays(null, []);
        expect(getCurrentDeclaredNoSpendDays()).toBeUndefined();
    });
});
