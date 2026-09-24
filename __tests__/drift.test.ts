import {
    currentMonthSpendByCategory,
    currentMonthTxnCountByCategory,
    detectDrift,
    driftPeriodKey,
    monthDaysRemaining,
    monthElapsedFraction,
    type DriftInput,
} from '../supabase/functions/_shared/drift';
import type { CategoryBaseline, RawTxn } from '../supabase/functions/_shared/personality';

const NOW = '2026-06-22T12:00:00Z'; // June, day 22 of 30 → ~0.733 elapsed

it('compares only eligible recurring purchases made by now with the learned baseline', () => {
    const rows: RawTxn[] = [
        { amount: -30, category: 'Food', created_at: '2026-06-10' },
        { amount: -900, category: 'Food', created_at: '2026-06-11', exclude_from_budget: true },
        { amount: -900, category: 'Food', created_at: '2026-06-11', type: 'transfer' },
        { amount: -900, category: 'Food', created_at: '2026-06-11', is_one_off: true },
        { amount: -900, category: 'Food', created_at: '2026-06-25' },
        { amount: -900, category: 'Bills', created_at: '2026-06-11', bank_account_id: 'bank', merchant: 'Credit card repayment' },
    ];
    expect(currentMonthSpendByCategory(rows, NOW)).toEqual({ Food: 30 });
    expect(currentMonthTxnCountByCategory(rows, NOW)).toEqual({ Food: 1 });
});

function baseline(category: string, mean: number, stddev = 0): CategoryBaseline {
    return {
        category,
        mean_monthly: mean,
        stddev_monthly: stddev,
        last_month_amount: mean,
        sample_count: 3,
        trend: 'flat',
        trend_pct: 0,
    };
}

function input(over: Partial<DriftInput>): DriftInput {
    return {
        baselines: [baseline('Food', 600, 50)],
        currentByCategory: {},
        periodFraction: 0.5,
        currencySymbol: '£',
        ...over,
    };
}

describe('detectDrift', () => {
    it('returns nothing too early in the month', () => {
        const f = detectDrift(input({ currentByCategory: { Food: 450 }, periodFraction: 0.2 }));
        expect(f).toEqual([]);
    });

    it('flags an upward drift beyond normal volatility', () => {
        // 450 at 0.5 elapsed → projected 900 vs baseline 600 = +50%.
        const f = detectDrift(input({ currentByCategory: { Food: 450 } }));
        expect(f).toHaveLength(1);
        expect(f[0].category).toBe('Food');
        expect(f[0].direction).toBe('up');
        expect(f[0].projected_monthly).toBeCloseTo(900, 0);
        expect(f[0].pct_change).toBeCloseTo(0.5, 1);
        expect(f[0].severity).toBe('watch');
        expect(f[0].message).toContain('£');
        // The human % must be the real percentage (50%), not the raw fraction.
        expect(f[0].message).toContain('50%');
    });

    it('escalates severity to high on a large overspend', () => {
        // 500 at 0.5 → projected 1000 vs 600 = +66.7%.
        const f = detectDrift(input({ currentByCategory: { Food: 500 } }));
        expect(f[0].severity).toBe('high');
    });

    it('does not flag movement within the category\'s own volatility', () => {
        // Transport projected +30% but the delta is smaller than its stddev.
        const f = detectDrift(
            input({
                baselines: [baseline('Transport', 200, 80)],
                currentByCategory: { Transport: 130 }, // projected 260, delta 60 < stddev 80
            }),
        );
        expect(f).toEqual([]);
    });

    it('does not flag immaterial absolute changes on tiny categories', () => {
        // Coffee projected +47% but only ~£14 a month — below the material floor.
        const f = detectDrift(
            input({
                baselines: [baseline('Coffee', 30, 0)],
                currentByCategory: { Coffee: 22 }, // projected 44, delta 14 < minAbsolute 20
            }),
        );
        expect(f).toEqual([]);
    });

    it('reports easing-off as positive (never high) drift', () => {
        // 150 at 0.5 → projected 300 vs 600 = -50%.
        const f = detectDrift(input({ currentByCategory: { Food: 150 } }));
        expect(f).toHaveLength(1);
        expect(f[0].direction).toBe('down');
        expect(f[0].severity).not.toBe('high');
        expect(f[0].message.toLowerCase()).toContain('quieter');
    });

    it('sorts the most severe drift first', () => {
        const f = detectDrift(
            input({
                baselines: [baseline('Food', 600, 50), baseline('Shopping', 300, 30)],
                currentByCategory: { Food: 450, Shopping: 300 }, // Food +50% (watch), Shopping +100% (high)
            }),
        );
        expect(f[0].category).toBe('Shopping');
        expect(f[0].severity).toBe('high');
    });

    it('does not flag a category with only one month of baseline', () => {
        const f = detectDrift(
            input({
                baselines: [{ ...baseline('Food', 600, 50), sample_count: 1 }],
                currentByCategory: { Food: 450 },
            }),
        );
        expect(f).toEqual([]);
    });

    it('does not flag an UP drift from a single spend event', () => {
        const f = detectDrift(
            input({
                currentByCategory: { Food: 450 },
                currentCountByCategory: { Food: 1 },
            }),
        );
        expect(f).toEqual([]);
    });

    it('flags an UP drift once it is a pattern (3+ spends)', () => {
        const f = detectDrift(
            input({
                currentByCategory: { Food: 450 },
                currentCountByCategory: { Food: 3 },
                daysRemaining: 8,
            }),
        );
        expect(f).toHaveLength(1);
        expect(f[0].direction).toBe('up');
        expect(f[0].message).toContain('8 days left');
    });

    it('prefers student-relevant categories when severity ties', () => {
        const f = detectDrift(
            input({
                baselines: [baseline('Other', 300, 20), baseline('Food', 300, 20)],
                currentByCategory: { Other: 225, Food: 225 }, // both +50% watch
            }),
        );
        expect(f[0].category).toBe('Food');
        expect(f[1].category).toBe('Other');
    });
});

describe('currentMonthSpendByCategory', () => {
    const txns: RawTxn[] = [
        { amount: -100, category: 'Food', created_at: '2026-06-03T10:00:00Z' },
        { amount: -50, category: 'Food', created_at: '2026-06-10T10:00:00Z' },
        { amount: -200, category: 'Shopping', created_at: '2026-06-15T10:00:00Z' },
        { amount: -999, category: 'Food', created_at: '2026-05-20T10:00:00Z' }, // last month — excluded
        { amount: -40, category: 'Manual Stash', created_at: '2026-06-05T10:00:00Z' }, // transfer — excluded
        { amount: 3000, category: 'Income', created_at: '2026-06-01T10:00:00Z' }, // income — excluded
    ];

    it('sums only current-month countable spend, by category', () => {
        const m = currentMonthSpendByCategory(txns, NOW);
        expect(m.Food).toBe(150);
        expect(m.Shopping).toBe(200);
        expect(m['Manual Stash']).toBeUndefined();
        expect(m.Income).toBeUndefined();
    });

    it('counts current-month spend events per category', () => {
        const counts = currentMonthTxnCountByCategory(txns, NOW);
        expect(counts.Food).toBe(2);
        expect(counts.Shopping).toBe(1);
        expect(counts['Manual Stash']).toBeUndefined();
    });
});

describe('helpers', () => {
    it('computes the elapsed fraction of the month', () => {
        expect(monthElapsedFraction(NOW)).toBeCloseTo(22 / 30, 4);
    });

    it('builds a stable per-month key', () => {
        expect(driftPeriodKey(NOW)).toBe('2026-06');
    });

    it('counts remaining days in the month', () => {
        expect(monthDaysRemaining(NOW)).toBe(8);
    });
});
