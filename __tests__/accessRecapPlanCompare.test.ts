// The recap's one comparison with the person's own plan (lib/access/accessRecap.ts):
// what the plan allowed over the whole days since it was saved, against what they logged.

jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { planDaysGone, planUnderBy, summarisePlanSpend, type PlanSpendRow } from '../lib/access/accessRecap';

const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour);
const spendRow = (day: number, amount: number, extra: Partial<PlanSpendRow> = {}): PlanSpendRow => ({
    id: `t${day}-${amount}`, amount: -amount, created_at: at(10, day).toISOString(), category: 'Food', ...extra,
});

describe('summarisePlanSpend', () => {
    it('counts the wallet’s spending before today and today, and the days that had any', () => {
        const now = at(10, 29, 9);
        const rows = [spendRow(26, 10), spendRow(26, 5), spendRow(27, 20), { ...spendRow(29, 4), created_at: at(10, 29, 8).toISOString() }];
        expect(summarisePlanSpend(rows, new Set(), now)).toEqual({ before: 35, today: 4, count: 4, days: 3 });
    });

    it('leaves out what the plan had already set aside, bank rows, samples, income and transfers', () => {
        const now = at(10, 30);
        const rows: PlanSpendRow[] = [
            spendRow(26, 650, { id: 'rent', category: 'Rent' }),
            spendRow(26, 9.99, { description: 'Netflix (auto-billed subscription)' }),
            spendRow(27, 30, { bank_account_id: 'acc-1' }),
            spendRow(27, 12, { is_sample: true }),
            { ...spendRow(28, 100), amount: 100 },
            spendRow(28, 50, { category: 'Goal' }),
            spendRow(28, 7),
        ];
        expect(summarisePlanSpend(rows, new Set(['rent']), now)).toEqual({ before: 7, today: 0, count: 1, days: 1 });
    });
});

describe('planUnderBy', () => {
    const spend = (before: number, today = 0, count = 3) => ({ before, today, count, days: 3 });

    it('says how much less than the plan was spent over the whole days gone', () => {
        // £900 over 18 days (£50 a day). Eleven days later £512.64 logged, £387.36 left, 7 days to go.
        expect(planUnderBy({ left: 387.36, daysLeft: 7, spend: spend(512.64), daysGone: 11 })).toBeCloseTo(37.36, 2);
    });

    it('does not count today, which is still being spent', () => {
        // The same plan with £20 spent this morning: the wallet is £20 lower, the answer is the same.
        expect(planUnderBy({ left: 367.36, daysLeft: 7, spend: spend(512.64, 20), daysGone: 11 })).toBeCloseTo(37.36, 2);
    });

    it('never rounds up', () => {
        const under = planUnderBy({ left: 400, daysLeft: 9, spend: spend(100.005), daysGone: 3 })!;
        expect(Math.round(under * 100) / 100).toBe(under);
        expect(under).toBeLessThanOrEqual((400 + 100.005) / 12 * 3 - 100.005);
    });

    it('says nothing when it would not be honest or kind', () => {
        expect(planUnderBy({ left: 387.36, daysLeft: 7, spend: spend(700), daysGone: 11 })).toBeNull();
        expect(planUnderBy({ left: 800, daysLeft: 16, spend: spend(50), daysGone: 2 })).toBeNull();
        expect(planUnderBy({ left: 900, daysLeft: 18, spend: { before: 0, today: 0, count: 0, days: 0 }, daysGone: 5 })).toBeNull();
        expect(planUnderBy({ left: null, daysLeft: 7, spend: spend(100), daysGone: 5 })).toBeNull();
        expect(planUnderBy({ left: 387.36, daysLeft: 7, spend: null, daysGone: 11 })).toBeNull();
        // Under by less than a pound is not worth saying.
        expect(planUnderBy({ left: 300.5, daysLeft: 6, spend: spend(199.5), daysGone: 4 })).toBeNull();
    });
});

describe('planDaysGone', () => {
    it('counts whole local days since the save day', () => {
        expect(planDaysGone(at(10, 26, 21).toISOString(), at(11, 6, 8))).toBe(11);
        expect(planDaysGone(at(10, 26, 9).toISOString(), at(10, 26, 22))).toBe(0);
        expect(planDaysGone('', at(10, 26))).toBe(0);
    });
});
