import {
    computeBudgetBarGeometry,
    computeUnbudgetedSpend,
    sortCategoryBudgets,
    usagePercent,
} from '../lib/weeklyBudgetPresentation';

describe('usagePercent', () => {
    it('returns 0 for zero limit and zero spend', () => {
        expect(usagePercent(0, 0)).toBe(0);
    });

    it('returns 100 when limit is zero but spend is positive', () => {
        expect(usagePercent(50, 0)).toBe(100);
    });

    it('computes ratio for normal limits', () => {
        expect(usagePercent(50, 100)).toBe(50);
        expect(usagePercent(150, 100)).toBe(150);
    });
});

describe('sortCategoryBudgets', () => {
    const rows = [
        { category: 'Food', limit: 100, spent: 40 },
        { category: 'Bills', limit: 100, spent: 120 },
        { category: 'Transport', limit: 100, spent: 80 },
    ];

    it('puts overspent categories first', () => {
        const sorted = sortCategoryBudgets(rows);
        expect(sorted[0].category).toBe('Bills');
    });

    it('then sorts by highest usage %', () => {
        const sorted = sortCategoryBudgets(rows);
        expect(sorted[1].category).toBe('Transport');
        expect(sorted[2].category).toBe('Food');
    });

    it('breaks ties alphabetically by category name', () => {
        const tied = [
            { category: 'Shopping', limit: 100, spent: 50 },
            { category: 'Food', limit: 100, spent: 50 },
        ];
        const sorted = sortCategoryBudgets(tied);
        expect(sorted.map((r) => r.category)).toEqual(['Food', 'Shopping']);
    });
});

describe('computeBudgetBarGeometry', () => {
    it('caps fill at usage when under budget', () => {
        const g = computeBudgetBarGeometry(40, 100, 0.5);
        expect(g.fillPct).toBe(40);
        expect(g.overflowPct).toBe(0);
        expect(g.isOver).toBe(false);
        expect(g.pace).toBe('under');
    });

    it('keeps fill plus in-track accent within 100% when over budget', () => {
        const g = computeBudgetBarGeometry(150, 100, 0.5);
        expect(g.overflowPct).toBeGreaterThan(0);
        expect(g.overflowPct).toBeLessThanOrEqual(36);
        expect(g.fillPct).toBe(100 - g.overflowPct);
        expect(g.overflowLeftPct).toBe(g.fillPct);
        expect(g.fillPct + g.overflowPct).toBe(100);
        expect(g.isOver).toBe(true);
        expect(g.usagePctRounded).toBe(150);
        expect(g.pace).toBe('over');
    });
});

describe('computeUnbudgetedSpend', () => {
    it('returns the delta when total exceeds budgeted', () => {
        expect(computeUnbudgetedSpend(120, 90)).toBeCloseTo(30);
    });

    it('returns 0 when totals match or budgeted is higher', () => {
        expect(computeUnbudgetedSpend(90, 90)).toBe(0);
        expect(computeUnbudgetedSpend(80, 90)).toBe(0);
    });
});
