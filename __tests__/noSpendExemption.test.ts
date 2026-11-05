// 2026-11-04 owner decision (logging-habit plan sections 11 and 12C): a day the
// person explicitly declared "Nothing today" no longer has spending ASSUMED by the
// unlogged-day rule. Exact date only; a correction, not a reward. The baseline is
// computed from REAL spending first, THEN the declared dates are removed, so a
// declaration never splits a quiet run, never anchors the leading run and never
// reprices its neighbours. Absent input = the behaviour before the decision.

process.env.TZ = 'Europe/London';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { unloggedDayNumbers } from '../lib/unloggedDays';
import {
    deriveSafeToSpend,
    type SafeToSpendInputs,
    type SafeToSpendProfile,
    type SafeToSpendTxn,
} from '../lib/safeToSpend';
import { deriveYesterday, deriveYesterdayAllowance } from '../lib/safeToSpendTrend';
import { computeRunwayState, type RunwayRecord, type RunwayTxn } from '../lib/runway';
import { dayNumberFromKey, localDayNumber } from '../utils/calendarDays';

const set = (...d: number[]) => new Set(d);
const key = (k: string) => dayNumberFromKey(k) as number;

describe('unloggedDayNumbers — declaredNoSpendDays', () => {
    // window [0,10): Monday=day 1 logged; 2..4 (Tue-Thu) quiet, 5 logged, 6..9 quiet.
    const base = { startDay: 0, viewDay: 10 };

    it('Mon logged, Tue-Thu quiet: declaring Wed exempts Wed only', () => {
        const loggedDays = set(1, 5);
        const baseline = unloggedDayNumbers({ loggedDays, startDay: 1, viewDay: 5 });
        expect(baseline).toEqual([2, 3, 4]);
        expect(unloggedDayNumbers({ loggedDays, startDay: 1, viewDay: 5, declaredNoSpendDays: set(3) }))
            .toEqual([2, 4]);
    });

    it('a declaration is not a logged day: it does not split a run below the threshold', () => {
        // quiet 6..9 (4 days). Declaring 7 must leave 6, 8, 9 assumed: had 7 counted as
        // a logged day the leftovers (1 + 2 days) would fall under the 3-day threshold.
        const loggedDays = set(1, 5);
        expect(unloggedDayNumbers({ loggedDays, ...base })).toEqual([0, 2, 3, 4, 6, 7, 8, 9]);
        expect(unloggedDayNumbers({ loggedDays, ...base, declaredNoSpendDays: set(7) }))
            .toEqual([0, 2, 3, 4, 6, 8, 9]);
    });

    it('a single declaration in a leading gap exempts only that date', () => {
        const loggedDays = set(4);
        expect(unloggedDayNumbers({ loggedDays, startDay: 0, viewDay: 4 })).toEqual([0, 1, 2, 3]);
        expect(unloggedDayNumbers({ loggedDays, startDay: 0, viewDay: 4, declaredNoSpendDays: set(1) }))
            .toEqual([0, 2, 3]);
    });

    it('the first declared day is not a first-spend anchor', () => {
        // nothing logged at all: the whole window is the leading run. Declaring day 2 does not end it.
        expect(unloggedDayNumbers({ loggedDays: set(), startDay: 0, viewDay: 5, declaredNoSpendDays: set(2) }))
            .toEqual([0, 1, 3, 4]);
    });

    it('several declarations exempt exactly those dates', () => {
        const loggedDays = set(1, 5);
        expect(unloggedDayNumbers({ loggedDays, ...base, declaredNoSpendDays: set(2, 4, 8) }))
            .toEqual([0, 3, 6, 7, 9]);
    });

    it('undo: the result is a pure function of the declared set', () => {
        const loggedDays = set(1, 5);
        const baseline = unloggedDayNumbers({ loggedDays, ...base });
        const declared = unloggedDayNumbers({ loggedDays, ...base, declaredNoSpendDays: set(7) });
        expect(declared).not.toEqual(baseline);
        expect(unloggedDayNumbers({ loggedDays, ...base, declaredNoSpendDays: set() })).toEqual(baseline);
        expect(unloggedDayNumbers({ loggedDays, ...base, declaredNoSpendDays: null })).toEqual(baseline);
        expect(unloggedDayNumbers({ loggedDays, ...base, declaredNoSpendDays: undefined })).toEqual(baseline);
    });

    it('a declared date with real logged spend: real spending wins (it is simply a logged day)', () => {
        const loggedDays = set(1, 5, 7);
        const without = unloggedDayNumbers({ loggedDays, ...base });
        expect(without).toEqual([0, 2, 3, 4]); // the real log on 7 splits 6 / 8-9 below the threshold
        expect(unloggedDayNumbers({ loggedDays, ...base, declaredNoSpendDays: set(7) })).toEqual(without);
    });

    it('today and future declarations change nothing in the window [startDay, viewDay)', () => {
        const loggedDays = set(1);
        const baseline = unloggedDayNumbers({ loggedDays, startDay: 0, viewDay: 6 });
        expect(unloggedDayNumbers({ loggedDays, startDay: 0, viewDay: 6, declaredNoSpendDays: set(6, 7, 99) }))
            .toEqual(baseline);
        // dates before the window are ignored too
        expect(unloggedDayNumbers({ loggedDays, startDay: 2, viewDay: 6, declaredNoSpendDays: set(0, 1) }))
            .toEqual(unloggedDayNumbers({ loggedDays, startDay: 2, viewDay: 6 }));
    });

    it('declarations also exempt forced-unlogged days (like-for-like trend path)', () => {
        expect(unloggedDayNumbers({
            loggedDays: set(0, 1, 4), startDay: 0, viewDay: 5, forcedUnlogged: [2, 3], declaredNoSpendDays: set(3),
        })).toEqual([2]);
    });

    it('crosses the 25 Oct 2026 clock change (GMT returns): keys map to consecutive day numbers', () => {
        const d24 = key('2026-10-24');
        const days = ['2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27'].map(key);
        expect(days).toEqual([d24, d24 + 1, d24 + 2, d24 + 3]);
        // local noon on the 26th is the same day number whichever side of the change it sits
        expect(localDayNumber(new Date(2026, 9, 26, 12))).toBe(days[2]);
        expect(localDayNumber(new Date(2026, 9, 25, 0, 30))).toBe(days[1]);
        // log on the 24th; 25..27 quiet; declare the 26th (the day after the change)
        const out = unloggedDayNumbers({
            loggedDays: set(d24), startDay: d24, viewDay: d24 + 4, declaredNoSpendDays: set(days[2]),
        });
        expect(out).toEqual([days[1], days[3]]);
    });
});

// ─────────────────────────────── safe to spend ───────────────────────────────

const profile: SafeToSpendProfile = {
    monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1,
    next_payday: '2026-10-01', working_days_only: false,
};
/** Local time on 1 Sep 2026 + k days. */
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour, 0, 0);
const dayNo = (k: number) => localDayNumber(day(k));
const coffee = (k: number, amount: number, hour = 10): SafeToSpendTxn => ({
    amount: -amount, category: 'Food', merchant: 'Pret', created_at: day(k, hour),
});
const inputsAt = (k: number, over: Partial<SafeToSpendInputs> = {}, hour = 12): SafeToSpendInputs => ({
    profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: day(k, hour), ...over,
});

describe('safe to spend — declaredNoSpendDays', () => {
    // £30 logged on 3 Sep (k=2): 1 Sep + 2 leading days; run 4..6 Sep quiet from k=3.
    const txns = [coffee(2, 30)];

    it('absent input is byte-identical to today (undefined, null and empty set)', () => {
        const plain = deriveSafeToSpend(inputsAt(6, { transactions: txns }));
        for (const declaredNoSpendDays of [undefined, null, new Set<number>()]) {
            expect(deriveSafeToSpend(inputsAt(6, { transactions: txns, declaredNoSpendDays }))).toEqual(plain);
        }
        expect(plain.assumedUnloggedSpend).toBeCloseTo(5 * 30, 8);
    });

    it('declaring one quiet day removes exactly that day and raises the figure by one assumed day', () => {
        const plain = deriveSafeToSpend(inputsAt(6, { transactions: txns }));
        const declared = deriveSafeToSpend(inputsAt(6, { transactions: txns, declaredNoSpendDays: set(dayNo(4)) }));
        expect(plain.unloggedDayNumbers).toEqual([0, 1, 3, 4, 5].map(dayNo));
        expect(declared.unloggedDayNumbers).toEqual([0, 1, 3, 5].map(dayNo));
        expect(declared.assumedUnloggedSpend).toBeCloseTo(4 * 30, 8);
        // (900 - 30 spent - 120 assumed) over the 24 days left
        expect(declared.dailyAllowance).toBeCloseTo((900 - 30 - 120) / 24, 8);
        expect(declared.dailyAllowance).toBeGreaterThan(plain.dailyAllowance);
    });

    it('undo restores the baseline', () => {
        const plain = deriveSafeToSpend(inputsAt(6, { transactions: txns }));
        const again = deriveSafeToSpend(inputsAt(6, { transactions: txns, declaredNoSpendDays: set() }));
        expect(again).toEqual(plain);
    });

    it('a declaration does not change pacingMode (it is not logging)', () => {
        const none = deriveSafeToSpend(inputsAt(6));
        const declared = deriveSafeToSpend(inputsAt(6, { declaredNoSpendDays: set(dayNo(3)) }));
        expect(none.pacingMode).toBe('no_logging');
        expect(declared.pacingMode).toBe('no_logging');
        expect(declared.unloggedDayNumbers).toEqual([0, 1, 2, 4, 5].map(dayNo));
    });

    it('declared date with real spend: identical to no declaration', () => {
        const plain = deriveSafeToSpend(inputsAt(6, { transactions: txns }));
        const withReal = deriveSafeToSpend(inputsAt(6, { transactions: txns, declaredNoSpendDays: set(dayNo(2)) }));
        expect(withReal).toEqual(plain);
    });

    it('today declared: today\'s assumption is unchanged; only tomorrow\'s projection stops assuming today', () => {
        const plain = deriveSafeToSpend(inputsAt(6, { transactions: txns }));
        const declared = deriveSafeToSpend(inputsAt(6, { transactions: txns, declaredNoSpendDays: set(dayNo(6)) }));
        expect(declared.unloggedDayNumbers).toEqual(plain.unloggedDayNumbers);
        expect(declared.assumedUnloggedSpend).toBe(plain.assumedUnloggedSpend);
        expect(declared.dailyAllowance).toBe(plain.dailyAllowance);
    });

    it('tomorrow: today (declared) is no longer a past day assumed spent', () => {
        // nothing logged: tomorrow's view assumes today (leading run) unless declared.
        const plain = deriveSafeToSpend(inputsAt(2));
        const declared = deriveSafeToSpend(inputsAt(2, { declaredNoSpendDays: set(dayNo(2)) }));
        expect(declared.dailyAllowance).toBe(plain.dailyAllowance);
        expect(declared.projectedTomorrowAllowance as number).toBeGreaterThan(plain.projectedTomorrowAllowance as number);
    });

    describe('trend path', () => {
        const now = day(6, 20);
        const trendInputs = (declared?: ReadonlySet<number>) =>
            inputsAt(6, { transactions: txns, now, declaredNoSpendDays: declared }, 20);

        it('both sides use the same declared set: no assumption for the exempt day, no jump from it', () => {
            const inputs = trendInputs(set(dayNo(4)));
            const today = deriveSafeToSpend(inputs);
            const yesterday = deriveYesterday(inputs, today, now)!;
            expect(yesterday.unloggedDayNumbers).not.toContain(dayNo(4));
            expect(today.unloggedDayNumbers).not.toContain(dayNo(4));
            // Like-for-like: the same days are assumed on both sides, so the only difference
            // left is the ordinary one-day drift (31.20 → 31.25), never a whole assumed day
            // (the £30 the exemption removed) showing up as an "earned" rise.
            const y = deriveYesterdayAllowance(inputs, today, now) as number;
            expect(Math.abs(today.dailyAllowance - y)).toBeLessThan(0.1);
            expect(today.dailyAllowance).toBeCloseTo((900 - 30 - 120) / 24, 8);
            expect(y).toBeCloseTo((900 - 30 - 90) / 25, 8);
        });

        it('a forced day that is declared never comes back', () => {
            const inputs = trendInputs(set(dayNo(4)));
            const today = deriveSafeToSpend(inputs);
            const yesterday = deriveYesterday(
                { ...inputs, forceUnloggedDays: [dayNo(4)] }, today, now)!;
            expect(yesterday.unloggedDayNumbers).not.toContain(dayNo(4));
        });

        it('absent set: trend unchanged from the baseline', () => {
            const inputs = trendInputs();
            const today = deriveSafeToSpend(inputs);
            expect(deriveYesterdayAllowance(inputs, today, now))
                .toBe(deriveYesterdayAllowance(trendInputs(set()), deriveSafeToSpend(trendInputs(set())), now));
        });

        it('declaring yesterday: its day leaves today\'s list; the rise is exactly the un-assumed day', () => {
            const inputs = trendInputs(set(dayNo(5)));
            const today = deriveSafeToSpend(inputs);
            expect(today.unloggedDayNumbers).not.toContain(dayNo(5));
            expect(today.assumedUnloggedSpend).toBeCloseTo(4 * 30, 8);
            // Yesterday's own derivation never assumed its own day, so the declared day shows
            // as the ordinary rollover of a day with nothing spent (identical to a frugal
            // logged day): 31.25 against 30.00, the same figure the engine reads for today.
            const y = deriveYesterdayAllowance(inputs, today, now) as number;
            expect(y).toBeCloseTo((900 - 30 - 120) / 25, 8);
            expect(today.dailyAllowance).toBeCloseTo((900 - 30 - 120) / 24, 8);
        });
    });
});

// ─────────────────────────────────── runway ──────────────────────────────────

const runway = (o: Partial<RunwayRecord> = {}): RunwayRecord => ({
    id: 'rw-1', user_id: 'u-1', starting_amount: 1000, currency: 'GBP',
    start_date: '2026-10-20', end_date: '2026-11-18', // 30 days
    reason: null, status: 'active', outcome: null, topups: [], ...o,
});
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const spend = (when: Date, amount: number): RunwayTxn => ({
    id: `tx-${when.getTime()}-${amount}`, amount: -amount, category: 'Food', created_at: when.toISOString(),
});

describe('runway — declaredNoSpendDays', () => {
    const steady = 1000 / 30;
    // £5 on 20 Oct, then quiet 21..27 Oct (7 days, across the 25 Oct clock change); now 28 Oct.
    const txns = [spend(at(2026, 10, 20), 5)];
    const now = at(2026, 10, 28);
    const compute = (declaredNoSpendDays?: ReadonlySet<number> | null, t = txns, n = now) =>
        computeRunwayState({ runway: runway(), transactions: t, now: n, declaredNoSpendDays });

    it('absent / null / empty input is identical to today', () => {
        const plain = compute();
        expect(plain.assumedUnloggedSpend).toBeCloseTo(steady * 7, 8);
        expect(compute(null)).toEqual(plain);
        expect(compute(new Set())).toEqual(plain);
        expect(plain.declaredNoSpendToday).toBe(false);
    });

    it('declaring 26 Oct (day after the clock change) removes exactly that day', () => {
        const plain = compute();
        const declared = compute(set(key('2026-10-26')));
        expect(declared.assumedUnloggedSpend).toBeCloseTo(steady * 6, 8);
        expect(declared.dailyAllowance).toBeGreaterThan(plain.dailyAllowance);
        // (995 spendable − 6 days assumed) over the 22 days left
        expect(declared.dailyAllowance).toBeCloseTo((995 - steady * 6) / 22, 2);
    });

    it('declaring the 25 Oct itself (the 25-hour day) also works', () => {
        const declared = compute(set(key('2026-10-25')));
        expect(declared.assumedUnloggedSpend).toBeCloseTo(steady * 6, 8);
    });

    it('multiple declarations; undo restores the baseline', () => {
        const plain = compute();
        const two = compute(set(key('2026-10-22'), key('2026-10-26')));
        expect(two.assumedUnloggedSpend).toBeCloseTo(steady * 5, 8);
        expect(compute(set())).toEqual(plain);
    });

    it('a declaration does not split the run: neighbours keep their price (cap binding)', () => {
        // 73-day runway, £600 spent in the first 5 days, then quiet (the quiet-run cap fixture):
        // the run is priced at 400/68 per day. Exempting 1 Aug removes exactly one such day.
        const rw = runway({ start_date: '2026-07-01', end_date: '2026-09-11' });
        const early = [1, 2, 3, 4, 5].map(d => spend(at(2026, 7, d), 120));
        const n = at(2026, 8, 20);
        const plain = computeRunwayState({ runway: rw, transactions: early, now: n });
        const declared = computeRunwayState({
            runway: rw, transactions: early, now: n, declaredNoSpendDays: set(key('2026-08-01')),
        });
        expect(plain.assumedUnloggedSpend).toBeCloseTo(45 * (400 / 68), 6);
        expect(declared.assumedUnloggedSpend).toBeCloseTo(44 * (400 / 68), 6);
    });

    it('declared date with real spend: identical to no declaration', () => {
        const t = [...txns, spend(at(2026, 10, 24), 3)];
        expect(compute(set(key('2026-10-24')), t)).toEqual(compute(undefined, t));
    });

    it('today declared: assumption unchanged, declaredNoSpendToday true, hasLoggedToday untouched', () => {
        const plain = compute();
        const declared = compute(set(key('2026-10-28')));
        expect(declared.assumedUnloggedSpend).toBe(plain.assumedUnloggedSpend);
        expect(declared.dailyAllowance).toBe(plain.dailyAllowance);
        expect(declared.todaySafeToSpend).toBe(plain.todaySafeToSpend);
        expect(declared.hasLoggedToday).toBe(false);
        expect(declared.declaredNoSpendToday).toBe(true);
        // today is a past day for tomorrow's projection: declared, so not assumed
        expect(declared.tomorrowAllowance).toBeGreaterThan(plain.tomorrowAllowance);
    });

    it('declaredNoSpendToday is false when spend is logged today', () => {
        const t = [...txns, spend(at(2026, 10, 28, 9), 4)];
        const s = compute(set(key('2026-10-28')), t);
        expect(s.hasLoggedToday).toBe(true);
        expect(s.declaredNoSpendToday).toBe(false);
    });

    it('leading gap: one declaration exempts only that date', () => {
        // nothing logged, 20..27 Oct all leading (8 days)
        const plain = compute(undefined, []);
        const declared = compute(set(key('2026-10-23')), []);
        expect(plain.assumedUnloggedSpend).toBeCloseTo(steady * 8, 8);
        expect(declared.assumedUnloggedSpend).toBeCloseTo(steady * 7, 8);
    });
});
