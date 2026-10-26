/**
 * __tests__/planBills.test.ts
 *
 * The vNext bills model and plan outcome (lib/plan/planBills.ts), checked
 * against the brief's synthetic fixtures over a fixed ten-day horizon, plus
 * the date, recurrence, minor-unit and storage boundaries it promises.
 */

// Local calendar dates must not drift on the UK clock change (25 Oct 2026).
process.env.TZ = 'Europe/London';

import { addDaysIso, computePlan, daysBetweenIso } from '../lib/plan/planMath';
import {
    BILL_ESTIMATE_ROW_PREFIX,
    BILL_ROW_PREFIX,
    addMonthsClamped,
    billIdOfRow,
    billOccurrences,
    billPayments,
    billsPaymentsMode,
    billsState,
    emptyBill,
    isEstimatedBillRow,
    parseReserve,
    sanitizeBills,
    syncBillPayments,
    typicalBillAmount,
    vnextOutcome,
    vnextSaveProblem,
    type PlanBill,
} from '../lib/plan/planBills';
import { habitPaymentCount } from '../lib/plan/swipeV3';
import type { PlanDraft } from '../components/onboarding/plan/types';

const TODAY = '2026-10-23';
const END = addDaysIso(TODAY, 10); // ten spending days: 23 Oct … 1 Nov

const bill = (over: Partial<PlanBill> = {}): PlanBill => ({
    ...emptyBill('rent', over.id ?? 'bill-rent'),
    amount: 200, amountBasis: 'entered', due: '2026-10-28', dueBasis: 'entered',
    ...over,
});

type Fields = Pick<PlanDraft, 'balanceText' | 'currencyCode' | 'endDate' | 'reserveText' | 'bills' | 'billsAnswer'>;
const draft = (over: Partial<Fields> = {}): Fields => ({
    balanceText: '500', currencyCode: 'GBP', endDate: END, reserveText: '100',
    bills: [bill()], billsAnswer: 'listed', ...over,
});

describe('the fixed ten-day horizon', () => {
    it('is ten calendar days across the clock change', () => {
        expect(daysBetweenIso(TODAY, END)).toBe(10);
        expect(END).toBe('2026-11-02');
    });
});

describe('brief fixtures', () => {
    it('clear plan: £500, £100 kept outside, £200 counted bills → £200 left, £20/day', () => {
        const out = vnextOutcome(draft(), TODAY);
        expect(out).toMatchObject({ kind: 'positive', billsState: 'confirmed', balance: 500, reserve: 100, billsCounted: 200, left: 200, daily: 20, days: 10 });
    });

    it('estimated bill: same arithmetic, the estimate stays visible', () => {
        const out = vnextOutcome(draft({ bills: [bill({ amountBasis: 'estimate' })] }), TODAY);
        expect(out).toMatchObject({ kind: 'positive', billsState: 'estimated', left: 200, daily: 20, estimatedCount: 1 });
        expect(out.payments[0].id.startsWith(BILL_ESTIMATE_ROW_PREFIX)).toBe(true);
    });

    it('unknown extra bill: £20/day is BEFORE the unknown bill, never a complete allowance', () => {
        const out = vnextOutcome(draft({ bills: [bill(), emptyBill('bills', 'bill-unknown')] }), TODAY);
        expect(out).toMatchObject({ kind: 'positive', billsState: 'partial', daily: 20, unknownCount: 1, billsCounted: 200 });
        // The counted rows are still counted: partial knowledge is not "no bills".
        expect(out.paymentsMode).toBe('added');
    });

    it('shortfall: £100 balance, £150 counted bills → £50 short, caused by bills', () => {
        const out = vnextOutcome(draft({ balanceText: '100', reserveText: '', bills: [bill({ amount: 150 })] }), TODAY);
        expect(out).toMatchObject({ kind: 'shortfall', shortBy: 50, shortfallCause: 'bills', daily: null });
    });

    it('exactly zero is distinct from a shortfall and from missing data', () => {
        const out = vnextOutcome(draft({ balanceText: '100', reserveText: '', bills: [bill({ amount: 100 })] }), TODAY);
        expect(out).toMatchObject({ kind: 'zero', left: 0, shortBy: 0 });
        expect(vnextOutcome(draft({ balanceText: '' }), TODAY)).toMatchObject({ kind: 'missing', missing: 'balance', daily: null, left: null });
    });
});

describe('shortfall causes are never misattributed', () => {
    it('the reserve, not bills, can make the gap', () => {
        const out = vnextOutcome(draft({ balanceText: '500', reserveText: '400', bills: [bill({ amount: 200 })] }), TODAY);
        expect(out).toMatchObject({ kind: 'shortfall', shortBy: 100, shortfallCause: 'reserve' });
    });
    it('bills alone exceed the balance, and a reserve adds to it', () => {
        const out = vnextOutcome(draft({ balanceText: '300', reserveText: '50', bills: [bill({ amount: 400 })] }), TODAY);
        expect(out).toMatchObject({ kind: 'shortfall', shortBy: 150, shortfallCause: 'bills_and_reserve' });
    });
    it('an overdrawn balance is its own cause and is never clamped to zero', () => {
        const out = vnextOutcome(draft({ balanceText: '-50', reserveText: '', billsAnswer: 'none', bills: [] }), TODAY);
        expect(out).toMatchObject({ kind: 'shortfall', shortBy: 50, shortfallCause: 'overdrawn', balance: -50 });
    });
});

describe('knowledge states', () => {
    it('nothing due, add later and unanswered are three different answers', () => {
        expect(billsState('none', [], TODAY, END, 'GBP')).toBe('none_due');
        expect(billsState('later', [], TODAY, END, 'GBP')).toBe('unknown');
        expect(billsState(null, [], TODAY, END, 'GBP')).toBeNull();
        expect(billsState('listed', [], TODAY, END, 'GBP')).toBeNull();
        expect(vnextOutcome(draft({ billsAnswer: null }), TODAY)).toMatchObject({ kind: 'missing', missing: 'bills' });
    });
    it('a listed bill with no amount is unknown, not a zero-cost bill', () => {
        const only = [emptyBill('subscriptions', 'b1')];
        expect(billsState('listed', only, TODAY, END, 'GBP')).toBe('unknown');
        expect(billPayments(only, TODAY, END)).toEqual([]);
        expect(billsPaymentsMode('listed', [])).toBe('later');
    });
    it('a confirmed amount with no date is an assumption, so the plan is estimated', () => {
        const out = vnextOutcome(draft({ bills: [bill({ due: null, dueBasis: null })] }), TODAY);
        expect(out.billsState).toBe('estimated');
        expect(out.lines[0]).toMatchObject({ assumedDate: true, count: 1, estimated: true });
        expect(isEstimatedBillRow(out.payments[0])).toBe(true);
        expect(out.payments[0].due).toBe(END);
    });
    it('provenance lives in the row id, not the translated name', () => {
        const rows = billPayments([bill({ id: 'bill-a' })], TODAY, END, () => 'Loyer');
        expect(rows[0]).toMatchObject({ name: 'Loyer', kind: 'rent', source: 'manual' });
        expect(rows[0].id.startsWith(BILL_ROW_PREFIX)).toBe(true);
        expect(billIdOfRow(rows[0])).toBe('bill-a');
        const statement = billPayments([bill({ id: 'bill-s', amountBasis: 'statement', dueBasis: 'statement' })], TODAY, END);
        expect(statement[0].source).toBe('statement');
    });
});

describe('dates and recurrence', () => {
    it('due today and due on the end date are both reserved; after the end date is kept but not counted', () => {
        expect(billOccurrences(bill({ due: TODAY }), TODAY, END).dates).toEqual([TODAY]);
        expect(billOccurrences(bill({ due: END }), TODAY, END).dates).toEqual([END]);
        const after = vnextOutcome(draft({ bills: [bill({ due: addDaysIso(END, 1) })] }), TODAY);
        expect(after.lines[0]).toMatchObject({ count: 0, afterEnd: true });
        expect(after.billsCounted).toBe(0);
    });
    it('monthly bills keep their day of the month, clamped for 29-31', () => {
        expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
        expect(addMonthsClamped('2028-01-31', 1)).toBe('2028-02-29');
        expect(addMonthsClamped('2026-01-31', 2)).toBe('2026-03-31');
        expect(addMonthsClamped('2026-12-15', 1)).toBe('2027-01-15');
        const monthly = bill({ due: '2026-01-31', repeat: 'monthly' });
        expect(billOccurrences(monthly, '2026-01-20', '2026-03-31').dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    });
    it('recurrence is only the explicit choice: a "rent" once is reserved once', () => {
        expect(billOccurrences(bill({ due: '2026-10-25', repeat: 'once' }), TODAY, '2026-12-20').dates).toEqual(['2026-10-25']);
    });
    it('an undated monthly bill is reserved the most times it could fall in the window', () => {
        const end = '2026-12-20';
        const out = billOccurrences(bill({ due: null, dueBasis: null, repeat: 'monthly' }), TODAY, end);
        expect(out.dates).toHaveLength(habitPaymentCount(TODAY, end));
        expect(out.assumedDate).toBe(true);
    });
});

describe('money', () => {
    it('a 3-decimal reserve is kept to the 2 decimals its column stores, rounded up within the balance', () => {
        expect(parseReserve('10.125', 50, 'OMR')).toEqual({ amount: 10.13, problem: null });
        expect(parseReserve('10.125', 10.125, 'OMR')).toEqual({ amount: 10.12, problem: null });
        expect(parseReserve('25.50', 50, 'GBP')).toEqual({ amount: 25.5, problem: null });
    });

    it('blank reserve is zero; a reserve above the balance or below zero is refused, not clamped', () => {
        expect(parseReserve('', 500, 'GBP')).toEqual({ amount: 0, problem: null });
        expect(parseReserve('600', 500, 'GBP').problem).toBe('over_balance');
        expect(parseReserve('-5', 500, 'GBP').problem).toBe('negative');
        expect(parseReserve('abc', 500, 'GBP').problem).toBe('unreadable');
        expect(vnextOutcome(draft({ reserveText: '600' }), TODAY)).toMatchObject({ kind: 'missing', missing: 'reserve' });
    });
    it('the daily figure is floored, never rounded up past the money', () => {
        const out = vnextOutcome(draft({ balanceText: '100', reserveText: '', bills: [bill({ amount: 0.01 })] }), TODAY);
        // 99.99 / 10 = 9.999 → 9.99
        expect(out.daily).toBe(9.99);
        expect(out.daily! * out.days).toBeLessThanOrEqual(out.left!);
    });
    it('a 3-decimal currency keeps its minor unit (OMR baisa)', () => {
        const out = vnextOutcome(draft({ currencyCode: 'OMR', balanceText: '10.005', reserveText: '', bills: [bill({ amount: 0.001 })] }), TODAY);
        expect(out.left).toBeCloseTo(10.004, 6);
        expect(out.daily).toBeCloseTo(1, 6);
        // Without a currency, computePlan is unchanged (pennies).
        expect(computePlan({ today: TODAY, balance: 10.005, endDate: END, dateMode: 'date', payments: [], paymentsMode: 'none' }).left).toBe(10.01);
    });
    it('a tiny positive remainder is "thin", not a misleading 0.00 a day', () => {
        const out = vnextOutcome(draft({ balanceText: '200.05', reserveText: '', bills: [bill({ amount: 200 })] }), TODAY);
        expect(out).toMatchObject({ kind: 'thin', daily: null });
        expect(out.left).toBeCloseTo(0.05, 6);
    });
    it('typical amounts are offered only in GBP', () => {
        expect(typicalBillAmount('rent', 'GBP')).toBe(529);
        expect(typicalBillAmount('rent', 'EUR')).toBeNull();
        expect(typicalBillAmount('other', 'GBP')).toBeNull();
    });
});

describe('storage', () => {
    it('drops malformed bills one by one and never promotes an unreadable origin to "entered"', () => {
        const kept = sanitizeBills([
            null, 'x', { id: '', kind: 'rent' }, { id: 'b1', kind: 'mystery' },
            { id: 'b2', kind: 'rent', amount: 120, amountBasis: 'magic', due: '2026-02-30', repeat: 'weekly' },
            { id: 'b2', kind: 'bills', amount: 5 },
            { id: 'b3', kind: 'other', amount: -4, name: 42 },
        ]);
        expect(kept).toEqual([
            { id: 'b2', kind: 'rent', name: '', amount: 120, amountBasis: 'estimate', due: null, dueBasis: null, repeat: 'once' },
            { id: 'b3', kind: 'other', name: '', amount: null, amountBasis: null, due: null, dueBasis: null, repeat: 'once' },
        ]);
    });
    it('sync keeps payments and paymentsMode in the old enum meanings', () => {
        expect(syncBillPayments({ bills: [bill()], billsAnswer: 'listed', endDate: END }, TODAY).paymentsMode).toBe('added');
        expect(syncBillPayments({ bills: [], billsAnswer: 'none', endDate: END }, TODAY)).toEqual({ payments: [], paymentsMode: 'none' });
        expect(syncBillPayments({ bills: [], billsAnswer: 'later', endDate: END }, TODAY)).toEqual({ payments: [], paymentsMode: 'later' });
        expect(syncBillPayments({ bills: [], billsAnswer: null, endDate: END }, TODAY).paymentsMode).toBeNull();
    });
    it('names what blocks a save', () => {
        expect(vnextSaveProblem(draft(), TODAY)).toBeNull();
        expect(vnextSaveProblem(draft({ balanceText: 'x' }), TODAY)).toBe('balance');
        expect(vnextSaveProblem(draft({ endDate: TODAY }), TODAY)).toBe('date');
        expect(vnextSaveProblem(draft({ endDate: addDaysIso(TODAY, 183) }), TODAY)).toBe('date');
        expect(vnextSaveProblem(draft({ billsAnswer: null }), TODAY)).toBe('bills');
        expect(vnextSaveProblem(draft({ bills: [], billsAnswer: 'listed' }), TODAY)).toBe('bills');
        // A shortfall or partial plan is still savable: hard finances never block a save.
        expect(vnextSaveProblem(draft({ balanceText: '10', reserveText: '' }), TODAY)).toBeNull();
        expect(vnextSaveProblem(draft({ bills: [emptyBill('bills', 'u')] }), TODAY)).toBeNull();
    });
});

describe('the date question', () => {
    it('a pre-seeded end date nobody chose is not an answer', () => {
        expect(vnextOutcome({ ...draft(), dateAnswered: false }, TODAY)).toMatchObject({ kind: 'missing', missing: 'date' });
        expect(vnextSaveProblem({ ...draft(), dateAnswered: false }, TODAY)).toBe('date');
        expect(vnextOutcome({ ...draft(), dateAnswered: true }, TODAY).kind).toBe('positive');
    });
});
