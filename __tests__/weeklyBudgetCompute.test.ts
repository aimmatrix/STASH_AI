/**
 * __tests__/weeklyBudgetCompute.test.ts
 *
 * Pure weekly-budget aggregator — the shared source of truth for the
 * dashboard Weekly Budgets card, offline overlay week deltas, and push
 * budgeted-spend figures.
 */
import {
    applyWeekSpendBreakdownDelta,
    computeWeekSpendBreakdown,
    computeWeeklyBudget,
    isInCurrentWeek,
    type CategoryBudgetStatus,
    type WeeklyBudgetSummary,
} from '../lib/weeklyBudgetCompute';

const WED = new Date(2026, 5, 10, 15, 0, 0); // Wed 10 Jun 2026 — week Mon 8–Sun 14

function txn(over: {
    amount: number;
    category?: string | null;
    created_at?: string;
    bank_account_id?: string | null;
    currency_code?: string | null;
    merchant?: string | null;
    description?: string | null;
}) {
    return {
        category: 'Food',
        created_at: new Date(2026, 5, 9, 12, 0, 0).toISOString(), // Tue in week
        ...over,
    };
}

describe('isInCurrentWeek', () => {
    it('includes Tuesday of a Monday-based week', () => {
        expect(isInCurrentWeek(new Date(2026, 5, 9, 12).toISOString(), WED)).toBe(true);
    });
    it('excludes the previous Sunday', () => {
        expect(isInCurrentWeek(new Date(2026, 5, 7, 12).toISOString(), WED)).toBe(false);
    });
    it('excludes next Monday (exclusive end)', () => {
        expect(isInCurrentWeek(new Date(2026, 5, 15, 0, 0, 0).toISOString(), WED)).toBe(false);
    });
});

describe('computeWeekSpendBreakdown', () => {
    it('sums countable spend by canonical category for the week', () => {
        const { totalSpent, byCategory } = computeWeekSpendBreakdown(
            [
                txn({ amount: -20, category: 'Food' }),
                txn({ amount: -10, category: 'Food & Drink' }),
                txn({ amount: -5, category: 'Transport' }),
            ],
            { now: WED },
        );
        expect(totalSpent).toBeCloseTo(35);
        expect(byCategory.Food).toBeCloseTo(30);
        expect(byCategory.Transport).toBeCloseTo(5);
    });

    it('excludes Manual Stash, Goal, Adjustment, and income', () => {
        const { totalSpent } = computeWeekSpendBreakdown(
            [
                txn({ amount: -20, category: 'Food' }),
                txn({ amount: -50, category: 'Manual Stash' }),
                txn({ amount: -30, category: 'Goal' }),
                txn({ amount: -100, category: 'Adjustment' }),
                txn({ amount: 80, category: 'Income' }),
            ],
            { now: WED },
        );
        expect(totalSpent).toBeCloseTo(20);
    });

    it('excludes foreign linked-account spend when homeCurrency is set', () => {
        const { totalSpent } = computeWeekSpendBreakdown(
            [
                txn({
                    amount: -40,
                    category: 'Food',
                    bank_account_id: 'acc-eu',
                    currency_code: 'EUR',
                }),
                txn({ amount: -15, category: 'Food' }),
            ],
            { now: WED, homeCurrency: 'GBP' },
        );
        expect(totalSpent).toBeCloseTo(15);
    });

    it('excludes spend outside the Monday week window', () => {
        const { totalSpent } = computeWeekSpendBreakdown(
            [
                txn({ amount: -20, created_at: new Date(2026, 5, 7, 12).toISOString() }),
                txn({ amount: -8, created_at: new Date(2026, 5, 10, 9).toISOString() }),
            ],
            { now: WED },
        );
        expect(totalSpent).toBeCloseTo(8);
    });

    it('does not count a transaction at next Monday (exclusive end) — push/dashboard spend path', () => {
        // Mixed set that a lower-bound-only fetch would still return: in-week
        // Food plus a next-Monday row. Canonical computeWeeklyBudget.totalSpent
        // (what computeWeeklyPushSummary now returns as `spent`) must ignore
        // the next-Monday row.
        const nextMonday = new Date(2026, 5, 15, 0, 0, 0); // exclusive week.end
        const inWeek = txn({ amount: -25, category: 'Food' });
        const afterWeek = txn({
            amount: -999,
            category: 'Food',
            created_at: nextMonday.toISOString(),
        });

        const breakdown = computeWeekSpendBreakdown([inWeek, afterWeek], { now: WED });
        expect(breakdown.totalSpent).toBeCloseTo(25);
        expect(breakdown.byCategory.Food).toBeCloseTo(25);

        const budget = computeWeeklyBudget({
            transactions: [inWeek, afterWeek],
            categoryLimits: { Food: 400 },
            now: WED,
        });
        // Push spent === weeklyBudget.totalSpent; must match in-week only.
        expect(budget.weeklySpending).toBeCloseTo(25);
        expect(budget.weeklyBudget.totalSpent).toBeCloseTo(25);
        expect(budget.weeklyBudget.spent).toBeCloseTo(25);
    });
});

describe('computeWeeklyBudget', () => {
    const limits = { Food: 400, Transport: 200, Savings: 800, Shopping: 0 };

    it('builds weekly chips excluding Savings and zero limits', () => {
        const result = computeWeeklyBudget({
            transactions: [
                txn({ amount: -25, category: 'Food' }),
                txn({ amount: -10, category: 'Transport' }),
                txn({ amount: -50, category: 'Shopping' }), // no chip (limit 0) but counts in totalSpent
            ],
            categoryLimits: limits,
            now: WED,
        });

        expect(result.categoryBudgets.map((c) => c.category)).toEqual(['Food', 'Transport']);
        expect(result.categoryBudgets.find((c) => c.category === 'Food')?.limit).toBe(100); // 400/4
        expect(result.categoryBudgets.find((c) => c.category === 'Food')?.spent).toBeCloseTo(25);
        expect(result.categoryBudgets.find((c) => c.category === 'Transport')?.spent).toBeCloseTo(10);

        // Budgeted spent vs all countable spent made explicit
        expect(result.weeklyBudget.spent).toBeCloseTo(35);
        expect(result.weeklyBudget.totalSpent).toBeCloseTo(85);
        expect(result.weeklySpending).toBe(result.weeklyBudget.totalSpent);
        expect(result.weeklyBudget.limit).toBeCloseTo(150); // 100 + 50
        expect(result.weeklyBudget.daysLeft).toBe(4); // Wed → 4 days left
    });

    it('does not put Savings spend on a chip even if a Savings txn exists', () => {
        const result = computeWeeklyBudget({
            transactions: [txn({ amount: -99, category: 'Savings' })],
            categoryLimits: { Food: 100, Savings: 500 },
            now: WED,
        });
        expect(result.categoryBudgets.every((c) => c.category !== 'Savings')).toBe(true);
        expect(result.weeklyBudget.totalSpent).toBeCloseTo(99);
        expect(result.weeklyBudget.spent).toBe(0);
    });
});

describe('applyWeekSpendBreakdownDelta', () => {
    const baseBudgets: CategoryBudgetStatus[] = [
        { category: 'Food', limit: 100, spent: 20, emoji: '🍔', monthlyLimit: 400 },
        { category: 'Transport', limit: 50, spent: 5, emoji: '🚆', monthlyLimit: 200 },
    ];
    const baseSummary: WeeklyBudgetSummary = {
        limit: 150,
        spent: 25,
        totalSpent: 40,
        weekStartISO: 'x',
        weekEndISO: 'y',
        daysLeft: 4,
        dayFraction: 3 / 7,
    };

    it('increments weeklySpending, chip spent, and both weeklyBudget spent fields', () => {
        const next = applyWeekSpendBreakdownDelta(
            {
                weeklySpending: 40,
                categoryBudgets: baseBudgets,
                weeklyBudget: baseSummary,
            },
            { totalSpent: 18, byCategory: { Food: 12, Shopping: 6 } },
        );

        expect(next.weeklySpending).toBeCloseTo(58);
        expect(next.categoryBudgets?.find((c) => c.category === 'Food')?.spent).toBeCloseTo(32);
        expect(next.categoryBudgets?.find((c) => c.category === 'Transport')?.spent).toBeCloseTo(5);
        // Shopping has no chip → budgeted spent only rises by Food delta
        expect(next.weeklyBudget?.spent).toBeCloseTo(37);
        expect(next.weeklyBudget?.totalSpent).toBeCloseTo(58);
        // Limits / pace metadata untouched
        expect(next.weeklyBudget?.limit).toBe(150);
        expect(next.weeklyBudget?.daysLeft).toBe(4);
    });

    it('is a no-op for an empty breakdown', () => {
        const input = {
            weeklySpending: 40,
            categoryBudgets: baseBudgets,
            weeklyBudget: baseSummary,
        };
        expect(applyWeekSpendBreakdownDelta(input, { totalSpent: 0, byCategory: {} })).toBe(input);
    });
});
