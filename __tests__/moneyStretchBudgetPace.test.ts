import { assessBudgetPace, type CategoryBudgetInput } from '../lib/moneyStretch';

const wed = new Date(2026, 10, 4, 12); // Wed 4 Nov 2026, Monday-based week day 3 of 7
const weekly = (category: string, limit: number, spent: number): CategoryBudgetInput =>
    ({ category, weeklyLimit: limit, weeklySpent: spent });

describe('assessBudgetPace', () => {
    it('£40 of £50 weekly on Wednesday flags with £10 left', () => {
        const r = assessBudgetPace([weekly('Food', 50, 40)], wed, { currencyCode: 'GBP' });
        expect(r.top).toMatchObject({ category: 'Food', kind: 'ahead_of_pace', period: 'week', left: 10, daysLeft: 4 });
        expect(r.flags).toHaveLength(1);
    });

    it('does not flag below 80% used, or when on pace', () => {
        expect(assessBudgetPace([weekly('Food', 50, 30)], wed).top).toBeNull();
        // Friday: 5/7 = 71% elapsed, 80% used is only 9 points ahead
        expect(assessBudgetPace([weekly('Food', 50, 40)], new Date(2026, 10, 6, 12)).top).toBeNull();
    });

    it('needs 2+ days left in the week', () => {
        expect(assessBudgetPace([weekly('Food', 50, 45)], new Date(2026, 10, 7, 12)).top).toBeNull(); // Sat: 1 left
        expect(assessBudgetPace([weekly('Food', 50, 45)], new Date(2026, 10, 6, 12)).top?.kind).toBe('ahead_of_pace'); // Fri: 2 left
    });

    it('a monthly budget at 80% on day 18 of 30 flags; on day 28 it does not', () => {
        const b: CategoryBudgetInput = { category: 'Entertainment', period: 'month', monthlyLimit: 100, monthlySpent: 80 };
        const d18 = assessBudgetPace([b], new Date(2026, 10, 18, 12));
        expect(d18.top).toMatchObject({ kind: 'ahead_of_pace', period: 'month', daysLeft: 12, left: 20 });
        expect(assessBudgetPace([b], new Date(2026, 10, 28, 12)).top).toBeNull();
    });

    it('bill-like categories never flag: rent paid on the 1st, bills at 80% on day 18', () => {
        const rent: CategoryBudgetInput = { category: 'Housing', period: 'month', monthlyLimit: 600, monthlySpent: 600 };
        const bills: CategoryBudgetInput = { category: 'Bills', period: 'month', monthlyLimit: 100, monthlySpent: 80 };
        const subs: CategoryBudgetInput = { category: 'Subscriptions', weeklyLimit: 10, weeklySpent: 10 };
        expect(assessBudgetPace([rent], new Date(2026, 10, 2, 12)).flags).toEqual([]);
        expect(assessBudgetPace([bills], new Date(2026, 10, 18, 12)).flags).toEqual([]);
        expect(assessBudgetPace([subs], wed).flags).toEqual([]);
    });

    it('at or over 100% with time left is a factual over flag; none on the last day', () => {
        const over = assessBudgetPace([weekly('Shopping', 50, 55)], wed, { currencyCode: 'GBP' });
        expect(over.top).toMatchObject({ kind: 'over', overBy: 5, left: 0 });
        expect(assessBudgetPace([weekly('Shopping', 50, 50)], wed).top?.kind).toBe('over');
        expect(assessBudgetPace([weekly('Shopping', 50, 55)], new Date(2026, 10, 7, 12)).top?.kind).toBe('over'); // Sat, 1 left
        expect(assessBudgetPace([weekly('Shopping', 50, 55)], new Date(2026, 10, 8, 12)).top).toBeNull(); // Sun, 0 left
    });

    it('returns the single most urgent plus the full list; over outranks pace; Savings skipped', () => {
        const r = assessBudgetPace(
            [weekly('Food', 50, 40), weekly('Shopping', 20, 25), weekly('Savings', 10, 10), weekly('Health', 50, 10)],
            wed,
        );
        expect(r.flags.map((f) => f.category)).toEqual(['Shopping', 'Food']);
        expect(r.top?.category).toBe('Shopping');
    });

    it('ignores zero limits and junk', () => {
        expect(assessBudgetPace([weekly('Food', 0, 10), { category: 'Food' }], wed).flags).toEqual([]);
        expect(assessBudgetPace(null, wed).top).toBeNull();
    });
});
