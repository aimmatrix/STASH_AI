import {
    addDaysIso,
    computePlan,
    daysBetweenIso,
    formatDayMonth,
    formatWeekdayDayMonth,
    periodLabel,
    targetEndDate,
    todayIso,
} from '../lib/plan/planMath';
import type { PlanMathInput, PlanPayment } from '../components/onboarding/plan/types';

const payment = (
    id: string,
    name: string,
    amount: number,
    due: string,
    kind: PlanPayment['kind'] = 'other',
): PlanPayment => ({ id, name, amount, due, kind, source: 'manual' });

const TODAY = '2026-09-07';
const END = '2026-10-05';

const PAYMENTS = [
    payment('1', 'Rent', 600, '2026-09-15', 'rent'),
    payment('2', 'Phone', 20, '2026-09-20', 'bill'),
    payment('3', 'Travel', 60, '2026-09-21'),
];

const base = (over: Partial<PlanMathInput> = {}): PlanMathInput => ({
    today: TODAY,
    balance: 1200,
    endDate: END,
    dateMode: 'date',
    payments: PAYMENTS,
    paymentsMode: 'added',
    ...over,
});

describe('computePlan', () => {
    it('matches the worked example', () => {
        const r = computePlan(base());
        expect(r.kind).toBe('estimate');
        expect(r.days).toBe(28);
        expect(r.weeks).toBe(4);
        expect(r.dueInPeriod).toBe(680);
        expect(r.dueCounted).toBe(680);
        expect(r.left).toBe(520);
        expect(r.weekly).toBe(130);
        expect(r.beforeBills).toBe(false);
        expect(r.shortBy).toBe(0);
        expect(r.nextPayment?.name).toBe('Rent');
        expect(r.paymentsInPeriod.map(p => p.id)).toEqual(['1', '2', '3']);
    });

    it('reports a shortfall when the payments exceed the balance', () => {
        const r = computePlan(base({ balance: 400 }));
        expect(r.kind).toBe('shortfall');
        expect(r.shortBy).toBe(280);
        expect(r.weekly).toBeNull();
        expect(r.left).toBe(-280);
    });

    it("subtracts nothing and flags beforeBills for 'later'", () => {
        const r = computePlan(base({ paymentsMode: 'later' }));
        expect(r.dueCounted).toBe(0);
        expect(r.dueInPeriod).toBe(680);
        expect(r.beforeBills).toBe(true);
        expect(r.weekly).toBe(300);
        expect(r.nextPayment).toBeNull();
    });

    it("subtracts nothing without the beforeBills label for 'none'", () => {
        const r = computePlan(base({ paymentsMode: 'none', payments: [] }));
        expect(r.dueCounted).toBe(0);
        expect(r.beforeBills).toBe(false);
        expect(r.weekly).toBe(300);
    });

    it('excludes payments due after the end date', () => {
        const r = computePlan(base({ payments: [...PAYMENTS, payment('4', 'Gym', 40, '2026-10-08')] }));
        expect(r.paymentsInPeriod).toHaveLength(3);
        expect(r.dueInPeriod).toBe(680);
        expect(r.weekly).toBe(130);
    });

    it('keeps unpaid overdue payments reserved', () => {
        const r = computePlan(base({ payments: [payment('5', 'Old', 100, '2026-09-01')] }));
        expect(r.paymentsInPeriod).toHaveLength(1);
        expect(r.dueCounted).toBe(100);
    });

    it('returns kind missing when the balance was not answered', () => {
        const r = computePlan(base({ balance: null }));
        expect(r.kind).toBe('missing');
        expect(r.left).toBeNull();
        expect(r.weekly).toBeNull();
    });

    it('clamps a same-day or past end date to one day', () => {
        const r = computePlan(base({ endDate: TODAY, payments: [], paymentsMode: 'none' }));
        expect(r.days).toBe(1);
        expect(Number.isFinite(r.weekly!)).toBe(true);
    });
});

describe('date helpers', () => {
    it('targets 28 days out', () => {
        expect(targetEndDate(TODAY)).toBe('2026-10-05');
        expect(daysBetweenIso(TODAY, targetEndDate(TODAY))).toBe(28);
    });

    it('adds days across month boundaries', () => {
        expect(addDaysIso('2026-01-31', 1)).toBe('2026-02-01');
        expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
    });

    it('formats day and month', () => {
        expect(formatDayMonth('2026-10-05')).toBe('5 October');
    });

    it('formats weekday, day and month, in the plan language', () => {
        expect(formatWeekdayDayMonth('2026-10-30')).toBe('Friday 30 October');
        expect(formatWeekdayDayMonth('2026-10-30', 'en')).toBe('Friday 30 October');
        expect(formatWeekdayDayMonth('2026-10-30', 'fr')).toBe('vendredi 30 octobre');
        expect(formatWeekdayDayMonth('not-a-date')).toBe('not-a-date');
    });

    it('reads today from the local calendar, not UTC', () => {
        expect(todayIso(new Date(2026, 8, 7, 23, 30))).toBe('2026-09-07');
    });
});

describe('periodLabel', () => {
    it('says weeks for whole weeks', () => {
        expect(periodLabel(computePlan(base()))).toBe('4 weeks');
    });

    it('says days otherwise', () => {
        expect(periodLabel(computePlan(base({ endDate: '2026-10-03' })))).toBe('26 days');
    });
});

test('decimal pennies do not produce a false shortfall', () => {
    const r = computePlan(base({ balance: 0.3, payments: [
        payment('p1', 'One', 0.1, TODAY), payment('p2', 'Two', 0.2, TODAY),
    ] }));
    expect(r.kind).toBe('estimate');
    expect(r.left).toBe(0);
    expect(r.weekly).toBe(0);
});

describe('daily number', () => {
    it('floors left / days to the penny', () => {
        const r = computePlan(base({ balance: 100, endDate: addDaysIso(TODAY, 3), payments: [], paymentsMode: 'none' }));
        expect(r.kind).toBe('estimate');
        expect(r.days).toBe(3);
        expect(r.daily).toBe(33.33);
    });

    it('matches the worked example over the same days as weekly', () => {
        // 520 left over 28 days = 18.571… → 18.57, never rounded up to 18.58.
        expect(computePlan(base()).daily).toBe(18.57);
    });

    it('never rounds a penny up, even with decimal inputs', () => {
        const r = computePlan(base({ balance: 10.01, endDate: addDaysIso(TODAY, 2), payments: [], paymentsMode: 'none' }));
        expect(r.daily).toBe(5);
        const exact = computePlan(base({ balance: 0.3, endDate: addDaysIso(TODAY, 1), payments: [], paymentsMode: 'none' }));
        expect(exact.daily).toBe(0.3);
    });

    it('is zero when nothing is left, and null for shortfall and missing', () => {
        expect(computePlan(base({ balance: 680 })).daily).toBe(0);
        expect(computePlan(base({ balance: 400 })).daily).toBeNull();
        expect(computePlan(base({ balance: null })).daily).toBeNull();
    });

    it('uses the one-day floor for a same-day end date', () => {
        const r = computePlan(base({ balance: 12.34, endDate: TODAY, payments: [], paymentsMode: 'none' }));
        expect(r.daily).toBe(12.34);
    });

    it('leaves money kept aside out of the daily number', () => {
        const r = computePlan(base({ balance: 1000, protectedAmount: 700, endDate: addDaysIso(TODAY, 10), payments: [], paymentsMode: 'none' }));
        expect(r.daily).toBe(30);
    });
});


test.each([1, 2, 6, 7])('with %i days left the headline never exceeds available cash', days => {
    const result = computePlan(base({ balance: 100, endDate: addDaysIso(TODAY, days), payments: [], paymentsMode: 'none' }));
    expect(result.weekly).toBe(100);
});

test('weekly allowance conserves the whole plan after bills and reserves', () => {
    for (let days = 1; days <= 365; days++) {
        const result = computePlan(base({ balance: 1000.29, protectedAmount: 200.13,
            endDate: addDaysIso(TODAY, days), payments: [payment('bill', 'Phone', 100.01, TODAY)] }));
        expect(result.left).toBe(700.15);
        expect(result.weekly).toBeGreaterThanOrEqual(0);
        expect(result.weekly! * Math.max(1, days / 7)).toBeLessThanOrEqual(result.left!);
    }
});

test.each([
    { endDate: '2026-02-31' }, { endDate: 'bad date' }, { protectedAmount: NaN },
    { protectedAmount: -1 }, { payments: [payment('bad', 'Bill', -100, TODAY)] },
    { payments: [payment('bad', 'Bill', Infinity, TODAY)] },
])('invalid plan inputs never produce a spendable estimate: %o', invalid => {
    const result = computePlan(base(invalid));
    expect(result.kind).toBe('missing');
    expect(result.weekly).toBeNull();
});
