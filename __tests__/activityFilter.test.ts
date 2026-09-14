import {
    filterActivitiesByCategory,
    categoryOutflowTotal,
    orderByRecordedAt,
    orderByTransactionDate,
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

describe('orderByRecordedAt', () => {
    it('puts the most recently recorded row first', () => {
        const items = [
            { id: 'income', created_at: '2026-08-17T12:00:00.000Z' },
            { id: 'expense', created_at: '2026-08-17T14:30:00.000Z' },
        ];
        expect(orderByRecordedAt(items).map((i) => i.id)).toEqual(['expense', 'income']);
    });

    it('uses server-recorded order when the activity dates are the same', () => {
        const items = [
            {
                id: 'added-money',
                created_at: '2026-08-17',
                recorded_at: '2026-08-17T12:00:00.000001Z',
            },
            {
                id: 'logged-expense',
                created_at: '2026-08-17',
                recorded_at: '2026-08-17T12:01:00.000001Z',
            },
        ];
        expect(orderByRecordedAt(items).map((i) => i.id)).toEqual(['logged-expense', 'added-money']);
    });

    it('preserves the existing database order for exact legacy ties', () => {
        const items = [
            { id: 'first-from-database', created_at: '2026-08-17' },
            { id: 'second-from-database', created_at: '2026-08-17' },
        ];
        expect(orderByRecordedAt(items).map((i) => i.id)).toEqual([
            'first-from-database',
            'second-from-database',
        ]);
    });

    it('does not mutate the input array', () => {
        const items = [
            { id: 'a', created_at: '2026-08-17T10:00:00.000Z' },
            { id: 'b', created_at: '2026-08-17T11:00:00.000Z' },
        ];
        const copy = [...items];
        orderByRecordedAt(items);
        expect(items).toEqual(copy);
    });

    it('works with an empty input array', () => {
        expect(orderByRecordedAt([])).toEqual([]);
    });
});

it('recent purchases outrank old purchases imported today; same dates use recording time', () => {
    const rows = [
        { id: 'import', created_at: '2026-08-01', recorded_at: '2026-09-14T15:00:00Z' },
        { id: 'purchase', created_at: '2026-09-13', recorded_at: '2026-09-13T15:00:00Z' },
        { id: 'later', created_at: '2026-09-13', recorded_at: '2026-09-13T16:00:00Z' },
    ];
    expect(orderByTransactionDate(rows).map(row => row.id)).toEqual(['later', 'purchase', 'import']);
    expect(rows[0].id).toBe('import');
});
