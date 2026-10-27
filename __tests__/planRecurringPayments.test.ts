import { planRecurringPayments } from '../lib/plan/planRecurringPayments';

const bill = { id: 'phone', name: 'Phone', amount: 10, next_due_date: '2026-09-07', frequency: 'weekly', currency_code: 'GBP' };

test('reserves every weekly occurrence through the plan end', () => {
    const payments = planRecurringPayments([bill], '2026-10-05', 'GBP');
    expect(payments.map(p => p.due)).toEqual(['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05']);
    expect(payments.reduce((sum, p) => sum + p.amount, 0)).toBe(50);
    expect(new Set(payments.map(p => p.id)).size).toBe(5);
});

test('monthly recurrence preserves the original billing day after February', () => {
    const payments = planRecurringPayments([{ ...bill, frequency: 'monthly', next_due_date: '2026-01-31' }], '2026-03-31', 'GBP');
    expect(payments.map(p => p.due)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
});

test.each([{ frequency: 'once' }, { frequency: undefined }, { is_bnpl: true }])('does not invent repeats for a finite or unknown schedule: %o', override => {
    expect(planRecurringPayments([{ ...bill, ...override }], '2026-10-05', 'GBP')).toHaveLength(1);
});

test.each([{ amount: NaN }, { next_due_date: '2026-02-31' }, { currency_code: 'USD' }])('cannot offer an estimate with an unquantified commitment: %o', override => {
    expect(() => planRecurringPayments([{ ...bill, ...override }], '2026-10-05', 'GBP')).toThrow();
});

test('a signed (negative) amount reserves the same bill', () => {
    const payments = planRecurringPayments([{ ...bill, amount: -10, frequency: 'once' }], '2026-10-05', 'GBP');
    expect(payments.map(p => p.amount)).toEqual([10]);
});

test('a foreign-currency bill is converted with a known rate instead of failing the plan', () => {
    const rates = new Map([['EUR', 0.85]]);
    const payments = planRecurringPayments([{ ...bill, currency_code: 'eur', amount: 9.99, frequency: 'once' }], '2026-10-05', 'GBP', rates);
    expect(payments.map(p => p.amount)).toEqual([8.49]);
});
