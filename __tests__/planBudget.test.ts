import { moneyKeptAside, parsePlanBudget } from '../lib/plan/planBudget';
import { computePlan } from '../lib/plan/planMath';
import type { PlanMathInput } from '../components/onboarding/plan/types';

const input: PlanMathInput = {
    today: '2026-09-12', endDate: '2026-09-26', dateMode: 'target',
    balance: 1000, protectedAmount: moneyKeptAside(1000, 400), paymentsMode: 'added',
    payments: [{ id: 'subscription', name: 'Subscription', amount: 30, due: '2026-10-03', kind: 'bill', source: 'manual' }],
};

test('£1000 wallet with a £400 budget over two weeks excludes the £30 subscription in week three', () => {
    expect(computePlan(input)).toMatchObject({ weekly: 200, left: 400, dueCounted: 0 });
});
test('counts a bill on the end date but excludes it one day later', () => {
    expect(computePlan({ ...input, payments: [{ ...input.payments[0], due: input.endDate }] }))
        .toMatchObject({ weekly: 185, left: 370, dueCounted: 30 });
    expect(computePlan({ ...input, payments: [{ ...input.payments[0], due: '2026-09-27' }] }).dueCounted).toBe(0);
});
test('extending to three weeks includes the same subscription', () => {
    expect(computePlan({ ...input, endDate: '2026-10-03' })).toMatchObject({ weekly: 123, left: 370, dueCounted: 30 });
});
test('shows a budget shortfall even when the wallet could cover the bills', () => {
    expect(computePlan({ ...input, payments: [{ ...input.payments[0], amount: 500, due: '2026-09-20' }] }))
        .toMatchObject({ kind: 'shortfall', shortBy: 100, weekly: null });
});
test('parses locale amounts and preserves pennies kept aside', () => {
    expect(parsePlanBudget('400,50', 1000)).toBe(400.5);
    expect(moneyKeptAside(1000.1, 400.2)).toBe(599.9);
});
test('full balance remains the default for legacy drafts and zero is valid', () => {
    expect(parsePlanBudget(undefined, 1000)).toBe(1000);
    expect(parsePlanBudget('0', 1000)).toBe(0);
});
test.each(['', 'abc', '-1', '1001'])('refuses an invalid chosen budget: %s', (raw) => {
    expect(parsePlanBudget(raw, 1000)).toBeNull();
});
