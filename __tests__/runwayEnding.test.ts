// __tests__/runwayEnding.test.ts
//
// How a stretch ENDS must be honest (docs/plans/money-stretch-plan-2026-11-05.md
// section 3): made_it / ran_out only with complete evidence, otherwise 'unknown'.
// Evidence is complete when EITHER every day of the period is logged OR a balance
// check-in exists from the day before the end date through 3 days after it
// (stored as outcome NULL, because runways.outcome is CHECK made_it | ran_out).
// Assumed spend for unlogged days never decides it, and inactivity is not evidence.
//
// The runway here: 5 Jul -> 9 Jul 2026 inclusive = 5 days, GBP 100.

import { readFileSync } from 'fs';
import { join } from 'path';
import {
    CHECK_IN_ROW_MERCHANT,
    assessRunwayEvidence,
    canStillConfirmBalance,
    computeRunwayState,
    findUnclaimedIncome,
    formatRunwayDate,
    hasBalanceConfirmationNearEnd,
    isRefundOrTransferIncome,
    outcomeToStore,
    resolveEndResult,
    tighterPerDaySuggestion,
    topupTotal,
    unloggedDaysInPeriod,
    type RunwayRecord,
    type RunwayTxn,
} from '../lib/runway';
import { localDayNumber } from '../utils/calendarDays';

function makeRunway(overrides: Partial<RunwayRecord> = {}): RunwayRecord {
    return {
        id: 'rw-end',
        user_id: 'u-1',
        starting_amount: 100,
        currency: 'GBP',
        start_date: '2026-07-05',
        end_date: '2026-07-09',
        reason: null,
        status: 'active',
        outcome: null,
        topups: [],
        ...overrides,
    };
}

const at = (y: number, m1: number, d: number, h = 12) => new Date(y, m1 - 1, d, h, 0, 0, 0);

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

/** Spend on every day 5..9 Jul, summing to `perDay * 5`. */
function everyDay(perDay: number): RunwayTxn[] {
    return [5, 6, 7, 8, 9].map(d => spend(at(2026, 7, d), perDay));
}

const AFTER = at(2026, 7, 12); // three days past the end
const CHECK_IN_ON_END = at(2026, 7, 9, 20).toISOString();

describe('the end-of-period result is three-valued', () => {
    it('fully logged + money left = made_it, with NO check-in needed', () => {
        const state = computeRunwayState({ runway: makeRunway(), transactions: everyDay(10), now: AFTER });
        expect(state.endEvidence).toEqual({ complete: true, unloggedDays: 0, balanceConfirmed: false });
        expect(state.remaining).toBe(50);
        expect(state.endRemaining).toBe(50);
        expect(state.pendingOutcome).toBe('made_it');
    });

    it('fully logged + overspent = ran_out', () => {
        const state = computeRunwayState({ runway: makeRunway(), transactions: everyDay(25), now: AFTER });
        expect(state.remaining).toBe(-25);
        expect(state.pendingOutcome).toBe('ran_out');
    });

    it('landing on exactly zero with complete evidence is still made_it', () => {
        const state = computeRunwayState({ runway: makeRunway(), transactions: everyDay(20), now: AFTER });
        expect(state.remaining).toBe(0);
        expect(state.pendingOutcome).toBe('made_it');
    });

    it('unlogged days and NO check-in = unknown, however the number looks', () => {
        // Nothing logged on 6, 7 and 8 Jul: a quiet run of 3 is unlogged.
        const txns = [spend(at(2026, 7, 5), 10), spend(at(2026, 7, 9), 10)];
        const runway = makeRunway();
        expect(unloggedDaysInPeriod(runway, txns)).toBe(3);
        const state = computeRunwayState({ runway, transactions: txns, now: AFTER });
        expect(state.endEvidence).toEqual({ complete: false, unloggedDays: 3, balanceConfirmed: false });
        expect(state.remaining).toBe(80); // looks like a clear made_it...
        expect(state.pendingOutcome).toBe('unknown'); // ...but is not claimed
    });

    it('unlogged days WITH a check-in near the end = resolved', () => {
        const txns = [spend(at(2026, 7, 5), 10), spend(at(2026, 7, 9), 10)];
        const state = computeRunwayState({ runway: makeRunway(), transactions: txns, now: AFTER, balanceCheckIns: [CHECK_IN_ON_END] });
        expect(state.endEvidence).toEqual({ complete: true, unloggedDays: 3, balanceConfirmed: true });
        expect(state.pendingOutcome).toBe('made_it');
    });

    it('nothing logged at all is unknown (inactivity is not success) until a check-in confirms', () => {
        const none = computeRunwayState({ runway: makeRunway(), transactions: [], now: AFTER });
        expect(none.endEvidence?.unloggedDays).toBe(5);
        expect(none.pendingOutcome).toBe('unknown');
        const confirmed = computeRunwayState({ runway: makeRunway(), transactions: [], now: AFTER, balanceCheckIns: [CHECK_IN_ON_END] });
        expect(confirmed.pendingOutcome).toBe('made_it');
    });

    it('a check-in made AFTER the end date (in response to the finale) can change the result', () => {
        const txns = [spend(at(2026, 7, 5), 10)];
        const before = computeRunwayState({ runway: makeRunway(), transactions: txns, now: AFTER });
        expect(before.pendingOutcome).toBe('unknown');
        const after = computeRunwayState({
            runway: makeRunway(), transactions: txns, now: AFTER, balanceCheckIns: [at(2026, 7, 12, 9).toISOString()],
        });
        expect(after.endEvidence?.balanceConfirmed).toBe(true);
        expect(after.pendingOutcome).toBe('made_it');
    });

    it('an unlogged-day assumption never decides the outcome', () => {
        const txns = [spend(at(2026, 7, 5), 5)];
        const running = computeRunwayState({ runway: makeRunway(), transactions: txns, now: at(2026, 7, 9) });
        expect(running.assumedUnloggedSpend).toBeGreaterThan(0);
        const ended = computeRunwayState({ runway: makeRunway(), transactions: txns, now: AFTER, balanceCheckIns: [CHECK_IN_ON_END] });
        expect(ended.assumedUnloggedSpend).toBe(0);
        expect(ended.remaining).toBe(95);
        expect(ended.endRemaining).toBe(95);
        expect(ended.pendingOutcome).toBe('made_it');
    });

    it('pendingOutcome, endEvidence and endRemaining stay null while the stretch is running', () => {
        const state = computeRunwayState({ runway: makeRunway(), transactions: everyDay(10), now: at(2026, 7, 8) });
        expect(state.isExpired).toBe(false);
        expect(state.pendingOutcome).toBeNull();
        expect(state.endEvidence).toBeNull();
        expect(state.endRemaining).toBeNull();
    });

    it('ignores spend logged after the end date', () => {
        const txns = [...everyDay(10), spend(at(2026, 7, 11), 400)];
        const state = computeRunwayState({ runway: makeRunway(), transactions: txns, now: AFTER });
        expect(state.remaining).toBe(50);
        expect(state.pendingOutcome).toBe('made_it');
    });

    it('auto-billed subscription rows are not the user logging', () => {
        const auto = [5, 6, 7, 8, 9].map(d =>
            spend(at(2026, 7, d), 3, 'Subscriptions', { description: 'Netflix – auto-billed subscription' }));
        expect(unloggedDaysInPeriod(makeRunway(), auto)).toBe(5);
    });
});

describe('balance confirmation window: day before the end through 3 days after', () => {
    const runway = makeRunway(); // ends 9 Jul

    it('counts the day before, the end date, and each of the 3 days after', () => {
        for (const d of [8, 9, 10, 11, 12]) {
            expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, d, 10)])).toBe(true);
        }
    });

    it('does not count 2 days before, 4 days after, or junk', () => {
        expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, 7, 12)])).toBe(false);
        expect(hasBalanceConfirmationNearEnd(runway, [at(2026, 7, 13, 9)])).toBe(false);
        expect(hasBalanceConfirmationNearEnd(runway, ['not a date', null, undefined])).toBe(false);
        expect(hasBalanceConfirmationNearEnd(runway, null)).toBe(false);
    });
});

describe('a check-in drop is part of the figure the outcome uses', () => {
    // A check-in that finds the balance LOWER than tracked writes an 'Adjustment' row
    // (excluded from spend totals until labelled). The outcome must still reflect it.
    const drop = (day: number, amount: number, extra: Partial<RunwayTxn> = {}): RunwayTxn => ({
        id: `ci-${day}-${amount}`, amount: -amount, category: 'Adjustment', type: 'transfer',
        merchant: CHECK_IN_ROW_MERCHANT, created_at: at(2026, 7, day, 20).toISOString(), ...extra,
    });

    it('the row marker matches the real check-in merchant', () => {
        const src = readFileSync(join(__dirname, '..', 'lib/balanceCheckIn.ts'), 'utf8');
        expect(src).toContain(`export const CHECK_IN_MERCHANT = '${CHECK_IN_ROW_MERCHANT}';`);
    });

    it('an unlabelled drop turns an apparent made_it into ran_out', () => {
        // Only day 5 logged (£10); the check-in on the 12th found £95 missing.
        const txns = [spend(at(2026, 7, 5), 10), drop(12, 95)];
        const state = computeRunwayState({ runway: makeRunway(), transactions: txns, now: AFTER, balanceCheckIns: [at(2026, 7, 12, 20).toISOString()] });
        expect(state.remaining).toBe(90); // logged spend alone says 90 left...
        expect(state.endRemaining).toBe(-5); // ...the check-in says otherwise
        expect(state.pendingOutcome).toBe('ran_out');
        expect(tighterPerDaySuggestion(state)).toBe(1); // £5 over 5 days
    });

    it('a small drop leaves made_it, with the drop taken off the left-over', () => {
        const txns = [spend(at(2026, 7, 5), 10), drop(9, 30)];
        const state = computeRunwayState({ runway: makeRunway(), transactions: txns, now: AFTER, balanceCheckIns: [at(2026, 7, 9, 20).toISOString()] });
        expect(state.endRemaining).toBe(60);
        expect(state.pendingOutcome).toBe('made_it');
    });

    it('a labelled drop is ordinary spend and is not counted twice', () => {
        const labelled = spend(at(2026, 7, 9), 30, 'Food', { merchant: CHECK_IN_ROW_MERCHANT });
        const state = computeRunwayState({ runway: makeRunway(), transactions: [spend(at(2026, 7, 5), 10), labelled], now: AFTER, balanceCheckIns: [at(2026, 7, 9, 20).toISOString()] });
        expect(state.remaining).toBe(60);
        expect(state.endRemaining).toBe(60);
    });

    it('a rise (unlogged income) is ignored', () => {
        const rise = drop(9, 40, { amount: 40 });
        const state = computeRunwayState({ runway: makeRunway(), transactions: [spend(at(2026, 7, 5), 10), rise], now: AFTER, balanceCheckIns: [at(2026, 7, 9, 20).toISOString()] });
        expect(state.endRemaining).toBe(90);
    });

    it('when fully logged, only drops up to the end date count (a later drop is post-stretch)', () => {
        const late = drop(11, 500);
        const onTime = drop(9, 20);
        const txns = [...everyDay(10), late, onTime];
        const state = computeRunwayState({ runway: makeRunway(), transactions: txns, now: AFTER });
        expect(state.endEvidence?.unloggedDays).toBe(0);
        expect(state.endRemaining).toBe(30); // 100 - 50 logged - 20 on-time drop
        expect(state.pendingOutcome).toBe('made_it');
    });

    it('with no check-in carrying the evidence, drops are not applied (outcome is unknown anyway)', () => {
        const txns = [spend(at(2026, 7, 5), 10), drop(20, 95)]; // dropped long after the window
        const state = computeRunwayState({ runway: makeRunway(), transactions: txns, now: at(2026, 7, 25) });
        expect(state.endEvidence?.complete).toBe(false);
        expect(state.endRemaining).toBe(90);
        expect(state.pendingOutcome).toBe('unknown');
    });
});

describe('resolveEndResult / outcomeToStore', () => {
    const complete = { complete: true, unloggedDays: 0, balanceConfirmed: true };
    const incomplete = { complete: false, unloggedDays: 2, balanceConfirmed: true };

    it('is unknown without complete evidence, whatever the number', () => {
        expect(resolveEndResult(500, incomplete)).toBe('unknown');
        expect(resolveEndResult(-500, incomplete)).toBe('unknown');
        expect(resolveEndResult(500, null)).toBe('unknown');
    });

    it('judges the number only when the evidence is complete', () => {
        expect(resolveEndResult(0, complete)).toBe('made_it');
        expect(resolveEndResult(-0.01, complete)).toBe('ran_out');
    });

    it('never stores a value the DB CHECK would reject: unknown is NULL', () => {
        expect(outcomeToStore('unknown')).toBeNull();
        expect(outcomeToStore('made_it')).toBe('made_it');
        expect(outcomeToStore('ran_out')).toBe('ran_out');
    });

    it('the migration still allows exactly made_it | ran_out (and NULL) for outcome', () => {
        const sql = readFileSync(join(__dirname, '..', 'supabase/migrations/20260728140000_runways.sql'), 'utf8');
        expect(sql).toMatch(/outcome\s+text check \(outcome in \('made_it', 'ran_out'\)\)/);
        expect(sql).not.toMatch(/'unknown'/);
    });
});

describe('the starting amount stays separate from top-ups', () => {
    it('keeps starting_amount and top-ups distinct in the record the finale reads', () => {
        const runway = makeRunway({ topups: [{ amount: 40, date: '2026-07-07' }] });
        const state = computeRunwayState({ runway, transactions: everyDay(10), now: AFTER });
        expect(Number(state.runway.starting_amount)).toBe(100);
        expect(topupTotal(state.runway)).toBe(40);
        expect(state.available).toBe(140);
        expect(state.pendingOutcome).toBe('made_it');
    });
});

describe('what is offered as a top-up', () => {
    const runway = makeRunway();
    const now = at(2026, 7, 8);

    it('offers ordinary income', () => {
        expect(findUnclaimedIncome([income(at(2026, 7, 7), 40)], runway, new Set(), now)).toHaveLength(1);
    });

    it('does not offer a refund', () => {
        const refund = income(at(2026, 7, 7), 25, { category: 'Shopping', merchant: 'ASOS', description: 'Refund for order 123' });
        expect(isRefundOrTransferIncome(refund)).toBe(true);
        expect(findUnclaimedIncome([refund], runway, new Set(), now)).toHaveLength(0);
        const reversal = income(at(2026, 7, 7), 9, { category: 'Food', merchant: 'Tesco', description: 'Card payment reversal' });
        expect(findUnclaimedIncome([reversal], runway, new Set(), now)).toHaveLength(0);
    });

    it('does not offer a transfer between the user\'s own accounts', () => {
        const typed = income(at(2026, 7, 7), 300, { type: 'transfer' });
        const worded = income(at(2026, 7, 7), 300, { description: 'Transfer from my savings account' });
        const pot = income(at(2026, 7, 7), 300, { category: 'Goal' });
        const repayment = income(at(2026, 7, 7), 300, { bank_account_id: 'acct-1', description: 'Credit card repayment' });
        for (const row of [typed, worded, pot, repayment]) {
            expect(findUnclaimedIncome([row], runway, new Set(), now)).toHaveLength(0);
        }
    });

    it('does not offer a balance-check-in adjustment', () => {
        const adj = income(at(2026, 7, 7), 50, { category: 'Adjustment', type: 'transfer', merchant: 'Balance check-in' });
        expect(findUnclaimedIncome([adj], runway, new Set(), now)).toHaveLength(0);
    });

    it('does not offer a duplicate (same payee, amount, day) or one already added', () => {
        const a = income(at(2026, 7, 7, 9), 40, { id: 'a', merchant: 'Student Loans Co' });
        const b = income(at(2026, 7, 7, 15), 40, { id: 'b', merchant: 'Student Loans Co' });
        expect(findUnclaimedIncome([a, b], runway, new Set(), now).map(t => t.id)).toEqual(['a']);

        const earlier = income(at(2026, 7, 7, 8), 40, { id: 'earlier', merchant: 'Student Loans Co' });
        const withTopup = makeRunway({ topups: [{ amount: 40, date: '2026-07-07', transaction_id: 'earlier' }] });
        expect(findUnclaimedIncome([earlier, a], withTopup, new Set(['earlier']), now)).toHaveLength(0);
    });

    it('still offers the same amount from a different payee on a day a top-up landed', () => {
        const first = income(at(2026, 7, 7, 8), 50, { id: 'first', merchant: 'Client A' });
        const second = income(at(2026, 7, 7, 15), 50, { id: 'second', merchant: 'Client B' });
        const withTopup = makeRunway({ topups: [{ amount: 50, date: '2026-07-07', transaction_id: 'first' }] });
        expect(findUnclaimedIncome([first, second], withTopup, new Set(['first']), now).map(t => t.id)).toEqual(['second']);
    });

    it('does not ask again about the posted twin of a row the person declined', () => {
        const pending = income(at(2026, 7, 7, 8), 40, { id: 'pending', merchant: 'Student Loans Co' });
        const posted = income(at(2026, 7, 7, 15), 40, { id: 'posted', merchant: 'Student Loans Co' });
        expect(findUnclaimedIncome([pending, posted], runway, new Set(['pending']), now)).toHaveLength(0);
    });

    it('treats a top-up with no transaction behind it as covering that amount and day', () => {
        const row = income(at(2026, 7, 7, 15), 40, { id: 'row', merchant: 'Student Loans Co' });
        const manual = makeRunway({ topups: [{ amount: 40, date: '2026-07-07' }] });
        expect(findUnclaimedIncome([row], manual, new Set(), now)).toHaveLength(0);
    });

    it('keeps a bank transfer FROM a person (not own-account wording) as income', () => {
        const mum = income(at(2026, 7, 7), 50, { description: 'Bank transfer from Mum' });
        expect(isRefundOrTransferIncome(mum)).toBe(false);
        expect(findUnclaimedIncome([mum], runway, new Set(), now)).toHaveLength(1);
    });
});

describe('assessRunwayEvidence on the wire shape', () => {
    it('accepts Date or ISO check-ins and an empty transaction set', () => {
        const runway = makeRunway();
        expect(assessRunwayEvidence({ runway })).toEqual({ complete: false, unloggedDays: 5, balanceConfirmed: false });
        expect(assessRunwayEvidence({ runway, balanceCheckIns: [new Date(2026, 6, 10, 9)] }))
            .toEqual({ complete: true, unloggedDays: 5, balanceConfirmed: true });
    });
});

describe('a declared "nothing spent" day is a known day, not an unlogged one', () => {
    const dayNums = (...days: Date[]) => days.map((d) => localDayNumber(d));
    const allFive = dayNums(at(2026, 7, 5), at(2026, 7, 6), at(2026, 7, 7), at(2026, 7, 8), at(2026, 7, 9));

    it('takes only the declared days out of the unlogged count', () => {
        expect(unloggedDaysInPeriod(makeRunway(), [])).toBe(5);
        expect(unloggedDaysInPeriod(makeRunway(), [], allFive.slice(0, 2))).toBe(3);
    });

    it('makes the evidence complete once every quiet day was declared, with no check-in', () => {
        expect(assessRunwayEvidence({ runway: makeRunway(), noSpendDays: allFive }))
            .toEqual({ complete: true, unloggedDays: 0, balanceConfirmed: false });
    });

    it('reaches the end result through computeRunwayState', () => {
        const now = at(2026, 7, 10);
        expect(computeRunwayState({ runway: makeRunway(), transactions: [], now }).pendingOutcome).toBe('unknown');
        expect(computeRunwayState({ runway: makeRunway(), transactions: [], now, noSpendDays: allFive }).pendingOutcome).toBe('made_it');
    });

    it('stays unknown while any quiet day is undeclared', () => {
        const now = at(2026, 7, 10);
        expect(computeRunwayState({ runway: makeRunway(), transactions: [], now, noSpendDays: allFive.slice(0, 4) }).pendingOutcome).toBe('unknown');
    });
});

describe('a short quiet start does not hide the result', () => {
    const logged = (...days: number[]) => days.map(d => spend(at(2026, 7, d), 10));

    it('does not count one quiet first day against someone who logged the rest', () => {
        expect(unloggedDaysInPeriod(makeRunway(), logged(6, 7, 8, 9))).toBe(0);
        const state = computeRunwayState({ runway: makeRunway(), transactions: logged(6, 7, 8, 9), now: at(2026, 7, 10) });
        expect(state.pendingOutcome).toBe('made_it');
    });

    it('still counts a quiet start of three days or more', () => {
        expect(unloggedDaysInPeriod(makeRunway(), logged(8, 9))).toBe(3);
    });
});

describe('when a balance check can still settle an ended stretch', () => {
    it('is the end date through 3 days after it', () => {
        expect(canStillConfirmBalance(makeRunway(), at(2026, 7, 12, 23))).toBe(true);
        expect(canStillConfirmBalance(makeRunway(), at(2026, 7, 13, 0))).toBe(false);
    });
});

describe('formatRunwayDate', () => {
    it('reads day then month for English', () => {
        expect(formatRunwayDate('2026-11-12', 'en')).toBe('12 Nov');
    });
});
