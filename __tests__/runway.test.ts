// __tests__/runway.test.ts
//
// Runway is money math on a countdown, so these tests pin the things that would
// silently give a user the wrong number to spend:
//   - the day count (inclusive of both ends, LOCAL not UTC)
//   - top-ups (counted from the day they land, never folded into starting_amount)
//   - the start-of-day allowance draining through the day
//   - zero / negative days left (no division by zero, no negative allowance)
//   - overspend: honest negative remaining, the day it ran out, the biggest leak
//
// Every date here is built from local parts, so the suite is timezone-agnostic —
// which is exactly the property parseRunwayDate exists to guarantee.

import {
    addDays,
    availableAmount,
    biggestLeak,
    calendarDaysBetween,
    computeRunwayState,
    dailySafeToSpend,
    dailySpendStrip,
    dayMoneyRanOut,
    daysLeftInRunway,
    fillTemplate,
    findUnclaimedIncome,
    normalizeTopups,
    paceStatus,
    parseRunwayDate,
    quickChipEndDate,
    remainingAmount,
    resolveOutcome,
    runwayAiContextLine,
    runwayDayIndex,
    sumRunwaySpend,
    sumRunwaySpendToday,
    tighterPerDaySuggestion,
    toRunwayDate,
    totalRunwayDays,
    validateRunwayDraft,
    type RunwayRecord,
    type RunwayTxn,
} from '../lib/runway';

// ─── Fixtures ────────────────────────────────────────────────────────────────

/** 5 Jul → 15 Jul 2026 inclusive = 11 days, £120. */
function makeRunway(overrides: Partial<RunwayRecord> = {}): RunwayRecord {
    return {
        id: 'rw-1',
        user_id: 'u-1',
        starting_amount: 120,
        currency: 'GBP',
        start_date: '2026-07-05',
        end_date: '2026-07-15',
        reason: 'until student loan drops',
        status: 'active',
        outcome: null,
        topups: [],
        ...overrides,
    };
}

/** A local-time instant on the given local calendar day. */
function at(year: number, month1: number, day: number, hour = 12): Date {
    return new Date(year, month1 - 1, day, hour, 0, 0, 0);
}

function spend(day: Date, amount: number, category = 'Food', extra: Partial<RunwayTxn> = {}): RunwayTxn {
    return {
        id: `tx-${day.getTime()}-${amount}-${category}`,
        amount: -Math.abs(amount),
        category,
        created_at: day.toISOString(),
        ...extra,
    };
}

function income(day: Date, amount: number, extra: Partial<RunwayTxn> = {}): RunwayTxn {
    return {
        id: `in-${day.getTime()}-${amount}`,
        amount: Math.abs(amount),
        category: 'Income',
        created_at: day.toISOString(),
        ...extra,
    };
}

// ─── Dates: local, inclusive, DST-safe ───────────────────────────────────────

describe('date handling', () => {
    it('parses a date column to LOCAL midnight, not UTC midnight', () => {
        const d = parseRunwayDate('2026-07-15');
        expect(d).not.toBeNull();
        // The bug this guards: `new Date('2026-07-15')` is UTC midnight, which is
        // 14 Jul locally anywhere west of Greenwich.
        expect(d!.getFullYear()).toBe(2026);
        expect(d!.getMonth()).toBe(6);
        expect(d!.getDate()).toBe(15);
        expect(d!.getHours()).toBe(0);
    });

    it('takes the leading YYYY-MM-DD of a timestamp string', () => {
        const d = parseRunwayDate('2026-07-15T23:30:00.000Z');
        expect(d!.getDate()).toBe(15);
        expect(d!.getHours()).toBe(0);
    });

    it('round-trips through toRunwayDate in local time', () => {
        expect(toRunwayDate(at(2026, 7, 15, 23))).toBe('2026-07-15');
        expect(toRunwayDate(at(2026, 1, 1, 0))).toBe('2026-01-01');
        expect(toRunwayDate(parseRunwayDate('2026-12-31')!)).toBe('2026-12-31');
    });

    it('returns null for junk rather than NaN dates', () => {
        expect(parseRunwayDate('')).toBeNull();
        expect(parseRunwayDate(null)).toBeNull();
        expect(parseRunwayDate('not-a-date')).toBeNull();
    });

    it('counts whole calendar days across a month boundary', () => {
        expect(calendarDaysBetween(at(2026, 7, 5), at(2026, 7, 15))).toBe(10);
        expect(calendarDaysBetween(at(2026, 1, 28), at(2026, 2, 3))).toBe(6);
        // Snapping to local midnight first means the time of day never leaks in.
        expect(calendarDaysBetween(at(2026, 7, 5, 23), at(2026, 7, 6, 1))).toBe(1);
    });

    it('spans both ends: 5 Jul → 15 Jul is 11 days of spending', () => {
        expect(totalRunwayDays(makeRunway())).toBe(11);
    });
});

// ─── Day counting ────────────────────────────────────────────────────────────

describe('daysLeftInRunway / runwayDayIndex', () => {
    const runway = makeRunway();

    it('includes today', () => {
        expect(daysLeftInRunway(runway, at(2026, 7, 5))).toBe(11);
        expect(daysLeftInRunway(runway, at(2026, 7, 10))).toBe(6);
        expect(daysLeftInRunway(runway, at(2026, 7, 15))).toBe(1);
    });

    it('is 0 — never negative — once the end date has passed', () => {
        expect(daysLeftInRunway(runway, at(2026, 7, 16))).toBe(0);
        expect(daysLeftInRunway(runway, at(2026, 9, 1))).toBe(0);
    });

    it('does not shrink for a runway that has not started yet', () => {
        expect(daysLeftInRunway(runway, at(2026, 7, 1))).toBe(11);
    });

    it('reports a 1-based day index clamped to the span', () => {
        expect(runwayDayIndex(runway, at(2026, 7, 5))).toBe(1);
        expect(runwayDayIndex(runway, at(2026, 7, 10))).toBe(6);
        expect(runwayDayIndex(runway, at(2026, 7, 15))).toBe(11);
        expect(runwayDayIndex(runway, at(2026, 7, 30))).toBe(11);
        expect(runwayDayIndex(runway, at(2026, 7, 1))).toBe(1);
    });

    it('is unaffected by the hour of day (late-night use is still "today")', () => {
        expect(daysLeftInRunway(runway, at(2026, 7, 10, 0))).toBe(6);
        expect(daysLeftInRunway(runway, at(2026, 7, 10, 23))).toBe(6);
    });
});

// ─── The leaf formula ────────────────────────────────────────────────────────

describe('dailySafeToSpend', () => {
    it('spreads what is left over the days left, rounded to the minor unit', () => {
        expect(dailySafeToSpend(120, 11, 'GBP')).toBeCloseTo(10.91, 2);
        expect(dailySafeToSpend(43, 5, 'GBP')).toBeCloseTo(8.6, 2);
    });

    it('returns 0 for zero days left instead of dividing by zero', () => {
        expect(dailySafeToSpend(43, 0, 'GBP')).toBe(0);
        expect(Number.isFinite(dailySafeToSpend(43, 0, 'GBP'))).toBe(true);
    });

    it('returns 0 for negative days left', () => {
        expect(dailySafeToSpend(43, -3, 'GBP')).toBe(0);
    });

    it('floors at 0 when the money is already gone', () => {
        expect(dailySafeToSpend(-20, 4, 'GBP')).toBe(0);
        expect(dailySafeToSpend(0, 4, 'GBP')).toBe(0);
    });

    it('respects a 3-decimal currency', () => {
        expect(dailySafeToSpend(10, 3, 'OMR')).toBeCloseTo(3.333, 3);
    });
});

// ─── Top-ups ─────────────────────────────────────────────────────────────────

describe('top-ups', () => {
    it('counts only top-ups that have already landed', () => {
        const runway = makeRunway({
            topups: [{ amount: 40, date: '2026-07-08', transaction_id: 'in-1' }],
        });
        expect(availableAmount(runway, at(2026, 7, 7))).toBe(120);
        expect(availableAmount(runway, at(2026, 7, 8))).toBe(160);
        expect(availableAmount(runway, at(2026, 7, 12))).toBe(160);
    });

    it('leaves starting_amount immutable so end-of-runway stats stay honest', () => {
        const runway = makeRunway({ topups: [{ amount: 40, date: '2026-07-08' }] });
        expect(Number(runway.starting_amount)).toBe(120);
        expect(availableAmount(runway)).toBe(160);
    });

    it('raises the daily number from the day the money lands', () => {
        const runway = makeRunway({
            topups: [{ amount: 40, date: '2026-07-08', transaction_id: 'in-1' }],
        });
        // Day 4 (8 Jul), nothing logged: the flat steady pace, now £160 ÷ 11 days
        // (it was £120 ÷ 11 = £10.91 before the top-up landed).
        const state = computeRunwayState({ runway, transactions: [], now: at(2026, 7, 8) });
        expect(state.available).toBe(160);
        expect(state.daysLeft).toBe(8);
        expect(state.dailyAllowance).toBe(14.55);
        const without = computeRunwayState({ runway: makeRunway(), transactions: [], now: at(2026, 7, 8) });
        expect(without.dailyAllowance).toBe(10.91);
        // Logged every day (£5 × 3), the money left is spread over the days left
        // instead: (£160 − £15) ÷ 8.
        const logged = computeRunwayState({ runway, transactions: dailySpend(5, 7, 5), now: at(2026, 7, 8) });
        expect(logged.dailyAllowance).toBe(18.13);
    });

    it('drops malformed rows from the jsonb column instead of producing NaN', () => {
        expect(normalizeTopups([
            { amount: 40, date: '2026-07-08' },
            { amount: 'abc', date: '2026-07-08' },
            { amount: -5, date: '2026-07-08' },
            { amount: 10, date: 'nope' },
            null,
            'garbage',
        ])).toEqual([{ amount: 40, date: '2026-07-08', transaction_id: null }]);
        expect(normalizeTopups(null)).toEqual([]);
        expect(normalizeTopups({ amount: 5 })).toEqual([]);
    });
});

// ─── Spend sourcing ──────────────────────────────────────────────────────────

describe('sumRunwaySpend', () => {
    const runway = makeRunway();

    it('sums countable expenses inside the window only', () => {
        const txns = [
            spend(at(2026, 7, 4), 15),   // before the runway started
            spend(at(2026, 7, 5), 10),
            spend(at(2026, 7, 8), 12.5),
            spend(at(2026, 7, 20), 30),  // after today
        ];
        expect(sumRunwaySpend(txns, runway, at(2026, 7, 10))).toBe(22.5);
    });

    it('excludes income, internal transfers and manual balance adjustments', () => {
        const txns = [
            spend(at(2026, 7, 6), 10),
            income(at(2026, 7, 6), 200),
            spend(at(2026, 7, 6), 50, 'Goal'),          // pot/goal transfer
            spend(at(2026, 7, 6), 50, 'Manual Stash'),  // pot transfer
            spend(at(2026, 7, 6), 99, 'Adjustment'),    // wallet reconciliation
        ];
        expect(sumRunwaySpend(txns, runway, at(2026, 7, 7))).toBe(10);
    });

    it('excludes foreign-currency LINKED rows (a €50 charge is not £50)', () => {
        const txns = [
            spend(at(2026, 7, 6), 50, 'Food', { bank_account_id: 'acc-1', currency_code: 'EUR' }),
            spend(at(2026, 7, 6), 20, 'Food', { bank_account_id: 'acc-2', currency_code: 'GBP' }),
            // Manual rows count regardless of their inherited currency_code.
            spend(at(2026, 7, 6), 5, 'Food', { currency_code: 'EUR' }),
        ];
        expect(sumRunwaySpend(txns, runway, at(2026, 7, 7))).toBe(25);
    });

    it('stops at the end date, so reopening the app later cannot bust a finished runway', () => {
        const txns = [
            spend(at(2026, 7, 10), 20),
            spend(at(2026, 7, 18), 500), // three days after the runway ended
        ];
        expect(sumRunwaySpend(txns, runway, at(2026, 7, 20))).toBe(20);
    });

    it('sums today separately, and reports 0 once the runway is over', () => {
        const txns = [spend(at(2026, 7, 10, 9), 4), spend(at(2026, 7, 10, 20), 6), spend(at(2026, 7, 9), 30)];
        expect(sumRunwaySpendToday(txns, runway, at(2026, 7, 10, 22))).toBe(10);
        expect(sumRunwaySpendToday(txns, runway, at(2026, 7, 16))).toBe(0);
    });
});

// ─── Composed state ──────────────────────────────────────────────────────────

/** One spend of `amount` on each local day from `from` to `to` inclusive (a user
 *  who logs every day, so no day is assumed — plain remaining ÷ days-left maths). */
function dailySpend(from: number, to: number, amount: number, month = 7): RunwayTxn[] {
    const out: RunwayTxn[] = [];
    for (let d = from; d <= to; d++) out.push(spend(at(2026, month, d, 9), amount));
    return out;
}

describe('computeRunwayState — days the user did not log (2026-09-29)', () => {
    const runway = makeRunway();      // 5 Jul → 15 Jul = 11 days, £120

    it('nothing logged: the flat steady pace £120 ÷ 11 = £10.91 every day, incl. the last (was the whole £120 on day 11)', () => {
        for (let d = 5; d <= 15; d++) {
            const state = computeRunwayState({ runway, transactions: [], now: at(2026, 7, d) });
            expect(state.dailyAllowance).toBe(10.91);
            expect(state.todaySafeToSpend).toBe(10.91);
            expect(state.remaining).toBe(120);                  // remaining stays the honest figure
            if (d < 15) expect(state.tomorrowAllowance).toBe(10.91);
            else expect(state.tomorrowAllowance).toBe(0);
        }
        // The old figure on the last day, for the record: remaining ÷ days left.
        expect(dailySafeToSpend(120, 1, 'GBP')).toBe(120);
        // Today's spend still drains the flat figure.
        const spent = computeRunwayState({ runway, transactions: [spend(at(2026, 7, 15, 9), 4)], now: at(2026, 7, 15, 12) });
        expect(spent.assumedUnloggedSpend).toBeCloseTo((120 / 11) * 10, 6);
        expect(spent.dailyAllowance).toBe(10.91);
        expect(spent.todaySafeToSpend).toBe(6.91);
    });

    it('first entry keeps continuity: the days before it are assumed at the steady pace', () => {
        const idle = computeRunwayState({ runway, transactions: [], now: at(2026, 7, 10, 12) });
        const logged = computeRunwayState({ runway, transactions: [spend(at(2026, 7, 10, 9), 3)], now: at(2026, 7, 10, 12) });
        expect(logged.dailyAllowance).toBe(idle.dailyAllowance);
        expect(logged.todaySafeToSpend).toBe(7.91);
    });

    it('logged once, then quiet for 3+ days: back to the steady pace (no balloon)', () => {
        // £5 on day 1 (5 Jul), nothing since. On 8 Jul the quiet days 6 and 7 Jul are
        // a run of two — not assumed yet…
        const txns = [spend(at(2026, 7, 5, 9), 5)];
        const d8 = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 8) });
        expect(d8.assumedUnloggedSpend).toBe(0);
        // …on 9 Jul the run reaches three and all three tip into the assumption.
        const d9 = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 9) });
        expect(d9.assumedUnloggedSpend).toBeCloseTo((120 / 11) * 3, 6);
        // Day 15 (last): the steady £10.91 plus only the £5.91 unspent on the one
        // logged day — £16.82, not the whole £115 left (the old figure).
        const last = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 15) });
        expect(last.dailyAllowance).toBe(16.82);
        expect(last.remaining).toBe(115);
    });

    it('a single zero-spend day between logged days is NOT assumed (genuine frugal days keep rollover)', () => {
        const txns = [...dailySpend(5, 6, 10), ...dailySpend(8, 9, 10)];   // 7 Jul is quiet
        const state = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 10) });
        expect(state.assumedUnloggedSpend).toBe(0);
        expect(state.dailyAllowance).toBe(dailySafeToSpend(120 - 40, 6, 'GBP'));
    });

    it('auto-billed rows are not logging', () => {
        const bill = spend(at(2026, 7, 6, 8), 20, 'Bills', { description: 'Netflix – auto-billed subscription' });
        const state = computeRunwayState({ runway, transactions: [bill], now: at(2026, 7, 12) });
        // £100 of runway after the bill, £100 ÷ 11 per day, six days gone.
        expect(state.dailyAllowance).toBe(9.09);
        expect(state.assumedUnloggedSpend).toBeCloseTo((100 / 11) * 7, 6);
    });
});

describe('computeRunwayState', () => {
    const runway = makeRunway();

    it('holds the allowance steady through the day while the headline drains', () => {
        // Day 6 (10 Jul). £50 spent across the earlier days (£10 a day), £4 today.
        const txns = [...dailySpend(5, 9, 10), spend(at(2026, 7, 10, 9), 4)];
        const state = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 10, 12) });

        expect(state.dayIndex).toBe(6);
        expect(state.daysLeft).toBe(6);
        expect(state.spent).toBe(54);
        expect(state.spentToday).toBe(4);
        expect(state.remaining).toBe(66);
        // Start-of-day remaining £70 over 6 days.
        expect(state.dailyAllowance).toBeCloseTo(11.67, 2);
        expect(state.todaySafeToSpend).toBeCloseTo(7.67, 2);
        expect(state.hasLoggedToday).toBe(true);
    });

    it('projects tomorrow from what is actually left, over one fewer day', () => {
        const txns = [...dailySpend(5, 9, 10), spend(at(2026, 7, 10), 16)];
        const state = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 10, 20) });
        expect(state.remaining).toBe(54);
        expect(state.daysLeft).toBe(6);
        // Overspent today, so tomorrow's number is lower: £54 over 5 days.
        expect(state.tomorrowAllowance).toBeCloseTo(10.8, 2);
        expect(state.tomorrowAllowance).toBeLessThan(state.dailyAllowance);
    });

    it('gives 0 — not NaN or Infinity — on the day after the end date', () => {
        const txns = [spend(at(2026, 7, 6), 50)];
        const state = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 16) });
        expect(state.daysLeft).toBe(0);
        expect(state.dailyAllowance).toBe(0);
        expect(state.todaySafeToSpend).toBe(0);
        expect(state.tomorrowAllowance).toBe(0);
        expect(state.isExpired).toBe(true);
        // One logged day out of eleven and no balance check-in: nothing here
        // establishes how it went, so it is NOT 'made_it' (see runwayEnding.test.ts).
        expect(state.pendingOutcome).toBe('unknown');
    });

    it('handles the last day (1 day left) without dividing by zero', () => {
        const txns = dailySpend(5, 14, 10);           // £100 over ten days, every day
        const state = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 15) });
        expect(state.daysLeft).toBe(1);
        expect(state.dailyAllowance).toBe(20);
        expect(state.tomorrowAllowance).toBe(0); // no tomorrow
        expect(state.isExpired).toBe(false);
    });

    it('keeps remaining honest (negative) when spend went past the pot', () => {
        const txns = [spend(at(2026, 7, 6), 140)];
        const state = computeRunwayState({ runway, transactions: txns, now: at(2026, 7, 10) });
        expect(state.remaining).toBe(-20);
        expect(state.isBust).toBe(true);
        // But it never offers negative money to spend.
        expect(state.todaySafeToSpend).toBe(0);
        expect(state.dailyAllowance).toBe(0);
    });

    it('distinguishes "spent nothing" from "logged nothing"', () => {
        const state = computeRunwayState({
            runway,
            transactions: [spend(at(2026, 7, 6), 20)],
            now: at(2026, 7, 10),
        });
        expect(state.spentToday).toBe(0);
        // Nothing logged TODAY — the UI must nudge to log, not claim they're ahead.
        expect(state.hasLoggedToday).toBe(false);
    });

    it('folds top-ups into the live numbers', () => {
        const withTopup = makeRunway({
            topups: [{ amount: 40, date: '2026-07-08', transaction_id: 'in-1' }],
        });
        const txns = dailySpend(5, 9, 12);            // £60 across five days, every day
        const state = computeRunwayState({ runway: withTopup, transactions: txns, now: at(2026, 7, 10) });
        expect(state.available).toBe(160);
        expect(state.remaining).toBe(100);
        expect(state.dailyAllowance).toBeCloseTo(16.67, 2);
    });
});

// ─── Pace ────────────────────────────────────────────────────────────────────

describe('paceStatus', () => {
    it('reads ahead when spend is under the straight line', () => {
        const r = paceStatus({ available: 120, spent: 40, dayIndex: 6, totalDays: 11, currency: 'GBP' });
        expect(r.status).toBe('ahead');
        expect(r.expected).toBeCloseTo(65.45, 2);
        expect(r.delta).toBeCloseTo(25.45, 2);
    });

    it('reads behind when spend is over the straight line', () => {
        const r = paceStatus({ available: 120, spent: 90, dayIndex: 6, totalDays: 11, currency: 'GBP' });
        expect(r.status).toBe('behind');
        expect(r.delta).toBeLessThan(0);
    });

    it('has a dead band so a rounding-sized difference is not "behind"', () => {
        // Expected 65.45; one day's linear share is ~10.91, tolerance ~1.64.
        expect(paceStatus({ available: 120, spent: 66, dayIndex: 6, totalDays: 11, currency: 'GBP' }).status)
            .toBe('on_track');
        expect(paceStatus({ available: 120, spent: 68, dayIndex: 6, totalDays: 11, currency: 'GBP' }).status)
            .toBe('behind');
    });

    it('scales the dead band with the size of the runway', () => {
        // £30 over 10 days: one day = £3, tolerance £0.45. £2 over IS behind.
        expect(paceStatus({ available: 30, spent: 17, dayIndex: 5, totalDays: 10, currency: 'GBP' }).status)
            .toBe('behind');
        // £3000 over 10 days: one day = £300, tolerance £45. £2 over is noise.
        expect(paceStatus({ available: 3000, spent: 1502, dayIndex: 5, totalDays: 10, currency: 'GBP' }).status)
            .toBe('on_track');
    });

    it('degrades to on_track for a malformed span rather than dividing by zero', () => {
        const r = paceStatus({ available: 120, spent: 0, dayIndex: 0, totalDays: 0, currency: 'GBP' });
        expect(r.status).toBe('on_track');
        expect(r.delta).toBe(0);
    });
});

// ─── Outcome, leaks, coaching ────────────────────────────────────────────────

describe('outcome + finale stats', () => {
    it('treats landing on exactly zero as making it', () => {
        expect(resolveOutcome(0)).toBe('made_it');
        expect(resolveOutcome(14)).toBe('made_it');
        expect(resolveOutcome(-0.01)).toBe('ran_out');
    });

    it('finds the day the money ran out', () => {
        const runway = makeRunway();
        // £40/day from 5 Jul: cumulative passes £120 on day 4 (8 Jul).
        const txns = [
            spend(at(2026, 7, 5), 40),
            spend(at(2026, 7, 6), 40),
            spend(at(2026, 7, 7), 40),
            spend(at(2026, 7, 8), 40),
        ];
        expect(dayMoneyRanOut(runway, txns)).toBe(4);
    });

    it('counts a top-up as extending the runway from the day it landed', () => {
        const runway = makeRunway({ topups: [{ amount: 100, date: '2026-07-08' }] });
        const txns = [
            spend(at(2026, 7, 5), 40),
            spend(at(2026, 7, 6), 40),
            spend(at(2026, 7, 7), 40),
            spend(at(2026, 7, 8), 40), // £160 spent vs £220 available by then
        ];
        expect(dayMoneyRanOut(runway, txns)).toBeNull();
    });

    it('returns null when the money never ran out', () => {
        expect(dayMoneyRanOut(makeRunway(), [spend(at(2026, 7, 6), 10)])).toBeNull();
    });

    it('names the biggest leak', () => {
        const txns = [
            spend(at(2026, 7, 6), 31, 'Takeaway'),
            spend(at(2026, 7, 7), 12, 'Food'),
            spend(at(2026, 7, 8), 9, 'Food'),
            spend(at(2026, 7, 9), 5, 'Transport'),
        ];
        expect(biggestLeak(makeRunway(), txns, at(2026, 7, 16))).toEqual({ category: 'Takeaway', amount: 31 });
    });

    it('has no leak to report when nothing was spent', () => {
        expect(biggestLeak(makeRunway(), [], at(2026, 7, 16))).toBeNull();
    });

    it('suggests how much tighter per day would have made it', () => {
        const state = computeRunwayState({
            runway: makeRunway(),
            transactions: [spend(at(2026, 7, 6), 142)],
            now: at(2026, 7, 16),
        });
        expect(state.remaining).toBe(-22);
        expect(tighterPerDaySuggestion(state)).toBeCloseTo(2, 2); // £22 / 11 days
    });

    it('suggests nothing when they made it', () => {
        const state = computeRunwayState({
            runway: makeRunway(),
            transactions: [spend(at(2026, 7, 6), 100)],
            now: at(2026, 7, 16),
        });
        expect(tighterPerDaySuggestion(state)).toBe(0);
    });
});

// ─── Mid-runway income ───────────────────────────────────────────────────────

describe('findUnclaimedIncome', () => {
    const runway = makeRunway();

    it('surfaces income that landed during the stretch', () => {
        const txns = [income(at(2026, 7, 8), 40), spend(at(2026, 7, 8), 10)];
        const found = findUnclaimedIncome(txns, runway, new Set(), at(2026, 7, 10));
        expect(found).toHaveLength(1);
        expect(Number(found[0].amount)).toBe(40);
    });

    it('ignores income from before the runway, and after today', () => {
        const txns = [income(at(2026, 7, 1), 500), income(at(2026, 7, 14), 60)];
        expect(findUnclaimedIncome(txns, runway, new Set(), at(2026, 7, 10))).toHaveLength(0);
    });

    it('never re-offers a row that was accepted or declined', () => {
        const row = income(at(2026, 7, 8), 40);
        expect(findUnclaimedIncome([row], runway, new Set([row.id!]), at(2026, 7, 10))).toHaveLength(0);
    });

    it('ignores internal transfers back from a pot', () => {
        const txns = [income(at(2026, 7, 8), 40, { category: 'Manual Stash' })];
        expect(findUnclaimedIncome(txns, runway, new Set(), at(2026, 7, 10))).toHaveLength(0);
    });
});

// ─── Setup helpers ───────────────────────────────────────────────────────────

describe('setup', () => {
    it('maps the quick chips to end dates strictly after today', () => {
        const today = at(2026, 7, 10);
        expect(toRunwayDate(quickChipEndDate('one_week', today))).toBe('2026-07-17');
        expect(toRunwayDate(quickChipEndDate('two_weeks', today))).toBe('2026-07-24');
        expect(toRunwayDate(quickChipEndDate('end_of_month', today))).toBe('2026-07-31');
    });

    it('rolls "end of month" forward when today IS the last day', () => {
        // Otherwise end_date === start_date and the DB CHECK rejects the insert.
        const end = quickChipEndDate('end_of_month', at(2026, 7, 31));
        expect(toRunwayDate(end)).toBe('2026-08-31');
        expect(end.getTime()).toBeGreaterThan(at(2026, 7, 31, 0).getTime());
    });

    it('rejects a non-positive amount and a same-day end date', () => {
        const today = at(2026, 7, 10);
        expect(validateRunwayDraft({ amount: 120, endDate: addDays(today, 5), startDate: today }))
            .toEqual({ ok: true });
        expect(validateRunwayDraft({ amount: 0, endDate: addDays(today, 5), startDate: today }))
            .toEqual({ ok: false, error: 'amount' });
        expect(validateRunwayDraft({ amount: 120, endDate: today, startDate: today }))
            .toEqual({ ok: false, error: 'end_date' });
        expect(validateRunwayDraft({ amount: 120, endDate: addDays(today, -1), startDate: today }))
            .toEqual({ ok: false, error: 'end_date' });
    });
});

// ─── Day-by-day strip ────────────────────────────────────────────────────────

describe('dailySpendStrip', () => {
    it('emits one bar per day of the stretch, flagging over-days and the future', () => {
        const runway = makeRunway();
        const txns = [spend(at(2026, 7, 5), 5), spend(at(2026, 7, 6), 40)];
        const strip = dailySpendStrip(runway, txns, at(2026, 7, 7));

        expect(strip).toHaveLength(11);
        expect(strip[0]).toMatchObject({ dayIndex: 1, date: '2026-07-05', spent: 5, over: false });
        // £120/11 ≈ £10.91 linear share, so £40 on day 2 is over.
        expect(strip[1]).toMatchObject({ dayIndex: 2, spent: 40, over: true });
        expect(strip[2].isToday).toBe(true);
        expect(strip[3].isFuture).toBe(true);
        expect(strip.filter(b => b.isToday)).toHaveLength(1);
    });

    it('lifts the reference line from the day a top-up lands', () => {
        const runway = makeRunway({ topups: [{ amount: 110, date: '2026-07-08' }] });
        const strip = dailySpendStrip(runway, [], at(2026, 7, 15));
        // £120/11 ≈ 10.91 before, £230/11 ≈ 20.91 from the 8th.
        expect(strip[0].linearDaily).toBeCloseTo(10.91, 2);
        expect(strip[3].linearDaily).toBeCloseTo(20.91, 2);
    });

    it('returns nothing for a malformed runway rather than throwing', () => {
        expect(dailySpendStrip(makeRunway({ start_date: 'nope' }), [])).toEqual([]);
    });
});

// ─── Copy interpolation ──────────────────────────────────────────────────────

describe('fillTemplate', () => {
    it('fills known slots and leaves unknown ones visible', () => {
        expect(fillTemplate('Day {day} of {total}', { day: 6, total: 11 })).toBe('Day 6 of 11');
        expect(fillTemplate('Day {day} of {total}', { day: 6 })).toBe('Day 6 of {total}');
        expect(fillTemplate('no slots', { day: 1 })).toBe('no slots');
    });
});

// ─── AI context ──────────────────────────────────────────────────────────────

describe('runwayAiContextLine', () => {
    it('describes the stretch in the terms Solon should reason in', () => {
        const state = computeRunwayState({
            runway: makeRunway(),
            transactions: [spend(at(2026, 7, 6), 77)],
            now: at(2026, 7, 10),
        });
        const line = runwayAiContextLine(state)!;
        expect(line).toContain('day 6/11');
        expect(line).toContain('43.00');
        expect(line).toContain('until student loan drops');
    });

    it('says nothing for a finished or missing runway', () => {
        expect(runwayAiContextLine(null)).toBeNull();
        const done = computeRunwayState({
            runway: makeRunway({ status: 'completed' }),
            transactions: [],
            now: at(2026, 7, 10),
        });
        expect(runwayAiContextLine(done)).toBeNull();
    });
});

// ─── remainingAmount directly ────────────────────────────────────────────────

describe('remainingAmount', () => {
    it('is available minus spend, as of a point in time', () => {
        const runway = makeRunway({ topups: [{ amount: 40, date: '2026-07-08' }] });
        expect(remainingAmount(runway, 30, at(2026, 7, 7))).toBe(90);
        expect(remainingAmount(runway, 30, at(2026, 7, 9))).toBe(130);
    });

    it('survives float noise without a trailing 0.00000001', () => {
        const runway = makeRunway({ starting_amount: 0.3 });
        expect(remainingAmount(runway, 0.1)).toBe(0.2);
    });
});

it('does not let an excluded transaction zero the stretch allowance', () => {
    const now = at(2026, 7, 5);
    const result = computeRunwayState({ runway: makeRunway(), now, transactions: [
        spend(now, 500, 'Other', { exclude_from_budget: true }),
    ] });
    expect(result.spent).toBe(0);
    expect(result.todaySafeToSpend).toBeGreaterThan(0);
});
