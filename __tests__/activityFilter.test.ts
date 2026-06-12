import {
    filterActivitiesByCategory,
    categoryOutflowTotal,
    type FilterableActivity,
} from '../lib/activityFilter';

describe('filterActivitiesByCategory', () => {
    const items: FilterableActivity[] = [
        { category: 'Groceries', amount: -23.47 },
        { category: 'Groceries', amount: -12.00 },
        { category: 'Transport', amount: -8.50 },
        { category: null, amount: -5.00 },
        { category: 'Income', amount: 3000 },
    ];

    it('returns input unchanged (same reference) when category is null', () => {
        const result = filterActivitiesByCategory(items, null);
        expect(result).toBe(items);
    });

    it('filters to exact category matches only', () => {
        const result = filterActivitiesByCategory(items, 'Groceries');
        expect(result).toHaveLength(2);
        expect(result.every(a => a.category === 'Groceries')).toBe(true);
    });

    it('excludes items with category: null when a named category is selected', () => {
        const result = filterActivitiesByCategory(items, 'Transport');
        expect(result).toHaveLength(1);
        expect(result[0].amount).toBe(-8.50);
        // null-category item must not appear
        expect(result.some(a => a.category === null)).toBe(false);
    });

    it("normalizes category: null to 'Other' (matches computeCategoryPie)", () => {
        const result = filterActivitiesByCategory(items, 'Other');
        expect(result).toHaveLength(1);
        expect(result[0].amount).toBe(-5.00);
    });

    it('returns an empty array when no items match the category', () => {
        const result = filterActivitiesByCategory(items, 'Dining');
        expect(result).toHaveLength(0);
    });

    it('is case-sensitive (Groceries !== groceries)', () => {
        const result = filterActivitiesByCategory(items, 'groceries');
        expect(result).toHaveLength(0);
    });

    it('works with an empty input array', () => {
        expect(filterActivitiesByCategory([], 'Groceries')).toEqual([]);
    });
});

describe('categoryOutflowTotal', () => {
    const items: FilterableActivity[] = [
        { category: 'Groceries', amount: -30.00 },
        { category: 'Groceries', amount: -20.00 },
        { category: 'Groceries', amount: 5.00 },   // positive — should be ignored
        { category: 'Transport', amount: -8.50 },
        { category: null, amount: -15.00 },
    ];

    it('sums Math.abs(amount) for negative items in the matching category', () => {
        expect(categoryOutflowTotal(items, 'Groceries')).toBeCloseTo(50.00);
    });

    it('ignores positive amounts in the same category', () => {
        // Only the two negative Groceries rows should contribute (30+20 = 50)
        const total = categoryOutflowTotal(items, 'Groceries');
        expect(total).toBeCloseTo(50.00);
    });

    it('returns 0 when category is null', () => {
        expect(categoryOutflowTotal(items, null)).toBe(0);
    });

    it("counts null-category outflows under 'Other'", () => {
        expect(categoryOutflowTotal(items, 'Other')).toBeCloseTo(15.00);
    });

    it('returns 0 when no items match the category', () => {
        expect(categoryOutflowTotal(items, 'Dining')).toBe(0);
    });

    it('returns 0 for a category that has only positive amounts', () => {
        const onlyIncome: FilterableActivity[] = [
            { category: 'Salary', amount: 3000 },
        ];
        expect(categoryOutflowTotal(onlyIncome, 'Salary')).toBe(0);
    });

    it('works with an empty input array', () => {
        expect(categoryOutflowTotal([], 'Groceries')).toBe(0);
    });
});
