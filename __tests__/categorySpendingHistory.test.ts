import {
    buildCategorySpendingHistory,
    categoryWindowStart,
} from '../lib/categorySpendingHistory';

// Anchor everything to a fixed local "now" so the trailing-3-month window is
// deterministic: June 23 2026 → window start = 1 April 2026 (Apr/May/Jun).
const NOW = new Date(2026, 5, 23, 12, 0, 0); // month index 5 = June

// Local datetime strings (no trailing Z) parse as LOCAL time, keeping the
// calendar month/day stable regardless of the test machine's timezone.
const tx = (created_at: string, amount: number, category: string | null) => ({
    created_at,
    amount,
    category,
});

describe('categoryWindowStart', () => {
    it('returns the first day of the (months-1) calendar month before now', () => {
        const start = categoryWindowStart(NOW, 3);
        expect(start.getFullYear()).toBe(2026);
        expect(start.getMonth()).toBe(3); // April
        expect(start.getDate()).toBe(1);
    });

    it('handles a 1-month window (current month only)', () => {
        const start = categoryWindowStart(NOW, 1);
        expect(start.getMonth()).toBe(5); // June
        expect(start.getDate()).toBe(1);
    });
});

describe('buildCategorySpendingHistory', () => {
    it('returns an empty, zeroed shape for no transactions', () => {
        const h = buildCategorySpendingHistory([], NOW, 3);
        expect(h.total).toBe(0);
        expect(h.by_category).toEqual([]);
        expect(h.by_month).toEqual([]);
        expect(h.months).toBe(3);
        expect(h.months_covered).toBe(1);
        expect(h.latest_month_partial).toBe(false);
    });

    it('aggregates real spend by category across the 3-month window', () => {
        const rows = [
            tx('2026-04-10T12:00:00', -100, 'Food'),
            tx('2026-04-10T12:00:00', -50, 'Transport'),
            tx('2026-05-15T12:00:00', -200, 'Food'),
            tx('2026-05-15T12:00:00', -80, 'Shopping'),
            tx('2026-06-05T12:00:00', -50, 'Food'),
            tx('2026-06-05T12:00:00', -25, 'Transport'),
        ];
        const h = buildCategorySpendingHistory(rows, NOW, 3);

        expect(h.total).toBe(505);
        expect(h.months_covered).toBe(3);

        // Sorted descending by total: Food(350) > Shopping(80) > Transport(75)
        expect(h.by_category.map(c => c.category)).toEqual(['Food', 'Shopping', 'Transport']);
        const food = h.by_category.find(c => c.category === 'Food')!;
        expect(food.total).toBe(350);
        expect(food.monthly_average).toBe(116.67); // 350 / 3
        expect(food.share_pct).toBe(69); // round(350/505*100)
    });

    it('excludes internal transfers, adjustments, income and out-of-window rows', () => {
        const rows = [
            tx('2026-05-15T12:00:00', -200, 'Food'), // counted
            tx('2026-05-15T12:00:00', -500, 'Manual Stash'), // pot move — excluded
            tx('2026-05-15T12:00:00', -300, 'Goal'), // goal save — excluded
            tx('2026-05-15T12:00:00', -1000, 'Adjustment'), // balance fix — excluded
            tx('2026-05-15T12:00:00', 2000, 'Salary'), // income — excluded
            tx('2026-03-20T12:00:00', -999, 'Food'), // before window — excluded
            tx('2026-07-01T12:00:00', -123, 'Food'), // future — excluded
        ];
        const h = buildCategorySpendingHistory(rows, NOW, 3);
        expect(h.total).toBe(200);
        expect(h.by_category).toHaveLength(1);
        expect(h.by_category[0].category).toBe('Food');
    });

    it('builds chronological month buckets with top-category breakdowns', () => {
        const rows = [
            tx('2026-06-05T12:00:00', -50, 'Food'),
            tx('2026-04-10T12:00:00', -100, 'Food'),
            tx('2026-05-15T12:00:00', -200, 'Food'),
            tx('2026-05-15T12:00:00', -80, 'Shopping'),
        ];
        const h = buildCategorySpendingHistory(rows, NOW, 3);
        expect(h.by_month.map(m => m.month)).toEqual(['2026-04', '2026-05', '2026-06']);
        expect(h.by_month[0].label).toBe('April 2026');
        expect(h.by_month[1].total).toBe(280);
        expect(h.by_month[1].by_category).toEqual({ Food: 200, Shopping: 80 });
        expect(h.latest_month_partial).toBe(true); // June bucket present, now is June
    });

    it('averages over the FULL window, not just months that had data', () => {
        // Food spent in April and June only (May empty) → months_covered = 2,
        // but the monthly average must divide by the 3-month window, not 2.
        const rows = [
            tx('2026-04-10T12:00:00', -300, 'Food'),
            tx('2026-06-05T12:00:00', -60, 'Food'),
        ];
        const h = buildCategorySpendingHistory(rows, NOW, 3);
        expect(h.months_covered).toBe(2);
        expect(h.by_category[0].total).toBe(360);
        expect(h.by_category[0].monthly_average).toBe(120); // 360 / 3, NOT 360 / 2
    });

    it('does not surface a single partial month as a full monthly run-rate', () => {
        // A brand-new user whose only data is ~3 weeks of the current month.
        // monthly_average must spread it across the 3-month window (450/3),
        // never report the partial total (450) as a settled monthly figure.
        const rows = [tx('2026-06-05T12:00:00', -450, 'Food')];
        const h = buildCategorySpendingHistory(rows, NOW, 3);
        expect(h.months_covered).toBe(1);
        expect(h.latest_month_partial).toBe(true);
        expect(h.by_category[0].total).toBe(450);
        expect(h.by_category[0].monthly_average).toBe(150); // 450 / 3, NOT 450
    });

    it('labels missing categories as Other', () => {
        const rows = [tx('2026-05-15T12:00:00', -40, null)];
        const h = buildCategorySpendingHistory(rows, NOW, 3);
        expect(h.by_category[0].category).toBe('Other');
        expect(h.by_category[0].total).toBe(40);
    });

    it('OMR (3dp / baisa): totals and monthly_average preserve the 3rd decimal', () => {
        const rows = [
            tx('2026-05-15T12:00:00', -12.3456, 'Food'),
        ];
        const h = buildCategorySpendingHistory(rows, NOW, 3, 'OMR');
        expect(h.total).toBe(12.346); // rounds to 3dp, not truncated to 2dp
        expect(h.by_category[0].total).toBe(12.346);
        expect(h.by_category[0].monthly_average).toBe(4.115); // 12.346/3 rounded to 3dp... see below
    });

    it('defaults to GBP 2dp when no currency passed (unchanged behavior)', () => {
        const rows = [tx('2026-05-15T12:00:00', -12.3456, 'Food')];
        const h = buildCategorySpendingHistory(rows, NOW, 3);
        expect(h.total).toBe(12.35);
    });
});
