/**
 * __tests__/weeklyRecap.test.ts
 *
 * Unit tests for lib/weeklyRecap.ts — the shared pure aggregation layer used
 * by both WeeklyRecapModal and the weekly summary push notification.
 *
 * Guards the extraction against drift: if either surface changes the
 * aggregation rules, these tests catch the divergence.
 */

// weeklyRecap imports from lib/supabase — mock it out so the pure functions
// can be imported without requiring a real Supabase connection.
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getSession: jest.fn() },
        from: jest.fn(),
    },
}));

// budgetCategories is a pure module — no mocks needed
import { aggregateWeeklyRecap, startOfWeek, WeeklyTxRow } from '../lib/weeklyRecap';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function tx(overrides: Partial<WeeklyTxRow> & { amount: number }): WeeklyTxRow {
    return {
        category: 'Food',
        merchant: null,
        is_one_off: false,
        created_at: new Date().toISOString(),
        ...overrides,
    };
}

// ─── startOfWeek ─────────────────────────────────────────────────────────────

describe('startOfWeek', () => {
    it('returns the most recent Monday at local midnight', () => {
        // 2026-06-10 is a Wednesday; the Monday of that week is Jun 8.
        // Monday-based (delegates to lib/budgetPeriod.getWeekWindow) so the
        // recap modal and push agree with the Weekly Budgets card.
        const wed = new Date(2026, 5, 10, 15, 30, 0);
        const sow = startOfWeek(wed);
        expect(sow.getDay()).toBe(1); // Monday
        expect(sow.getDate()).toBe(8); // Mon Jun 8
        expect(sow.getHours()).toBe(0);
        expect(sow.getMinutes()).toBe(0);
        expect(sow.getSeconds()).toBe(0);
    });

    it('returns the same day when called on a Monday', () => {
        const mon = new Date(2026, 5, 8, 8, 0, 0); // Mon Jun 8
        const sow = startOfWeek(mon);
        expect(sow.getDay()).toBe(1);
        expect(sow.getDate()).toBe(8);
        expect(sow.getHours()).toBe(0);
    });

    it('rolls a Sunday back to the preceding Monday (Sunday is week-end, not week-start)', () => {
        const sun = new Date(2026, 5, 7, 8, 0, 0); // Sun Jun 7 — last day of the Jun 1 week
        const sow = startOfWeek(sun);
        expect(sow.getDay()).toBe(1);
        expect(sow.getDate()).toBe(1); // Mon Jun 1
    });
});

// ─── aggregateWeeklyRecap ─────────────────────────────────────────────────────

describe('aggregateWeeklyRecap', () => {
    it('returns zero-values for an empty transaction list', () => {
        const result = aggregateWeeklyRecap([]);
        expect(result.spent).toBe(0);
        expect(result.income).toBe(0);
        expect(result.net).toBe(0);
        expect(result.stashedInPots).toBe(0);
        expect(result.windfall).toBe(0);
        expect(result.topCategories).toHaveLength(0);
        expect(result.goalContributions).toHaveLength(0);
    });

    it('accumulates regular spend correctly', () => {
        const txs: WeeklyTxRow[] = [
            tx({ amount: -50, category: 'Food' }),
            tx({ amount: -30, category: 'Transport' }),
            tx({ amount: -20, category: 'Food' }), // same cat — should sum
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.spent).toBeCloseTo(100);
        expect(result.income).toBe(0);
        expect(result.net).toBeCloseTo(-100);
    });

    it('accumulates income and windfall separately', () => {
        const txs: WeeklyTxRow[] = [
            tx({ amount: 200, category: 'Income', is_one_off: false }),
            tx({ amount: 500, category: 'Income', is_one_off: true }), // windfall
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.income).toBeCloseTo(700);
        expect(result.windfall).toBeCloseTo(500);
        expect(result.spent).toBe(0);
    });

    it('excludes Manual Stash from spent and counts it as stashedInPots', () => {
        const txs: WeeklyTxRow[] = [
            tx({ amount: -100, category: 'Manual Stash' }),
            tx({ amount: -40, category: 'Food' }),
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.stashedInPots).toBeCloseTo(100);
        expect(result.spent).toBeCloseTo(40); // Manual Stash excluded
    });

    it('excludes Goal transactions from spent and groups them by merchant', () => {
        const txs: WeeklyTxRow[] = [
            tx({ amount: -60, category: 'Goal', merchant: 'Saved to Holiday Fund' }),
            tx({ amount: -20, category: 'Goal', merchant: 'Saved to Holiday Fund' }),
            tx({ amount: -50, category: 'Goal', merchant: 'Saved to Emergency Pot' }),
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.spent).toBe(0);
        expect(result.goalContributions).toHaveLength(2);
        const holiday = result.goalContributions.find(g => g.name === 'Holiday Fund');
        expect(holiday?.amount).toBeCloseTo(80);
        const emergency = result.goalContributions.find(g => g.name === 'Emergency Pot');
        expect(emergency?.amount).toBeCloseTo(50);
    });

    it('topCategories returns at most 3, sorted by spend descending', () => {
        const txs: WeeklyTxRow[] = [
            tx({ amount: -10, category: 'Bills' }),
            tx({ amount: -200, category: 'Housing' }),
            tx({ amount: -80, category: 'Food' }),
            tx({ amount: -150, category: 'Transport' }),
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.topCategories).toHaveLength(3);
        expect(result.topCategories[0].category).toBe('Housing');
        expect(result.topCategories[1].category).toBe('Transport');
        expect(result.topCategories[2].category).toBe('Food');
    });

    it('computes net as income minus spent (not including stash/goal)', () => {
        const txs: WeeklyTxRow[] = [
            tx({ amount: 1000, category: 'Income' }),
            tx({ amount: -250, category: 'Food' }),
            tx({ amount: -100, category: 'Manual Stash' }), // should NOT reduce net
            tx({ amount: -50, category: 'Goal', merchant: 'Saved to Fund' }), // ditto
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.income).toBeCloseTo(1000);
        expect(result.spent).toBeCloseTo(250);
        expect(result.net).toBeCloseTo(750); // income − spent only
        expect(result.stashedInPots).toBeCloseTo(100);
    });

    it('handles string amounts (DB rows arrive as strings)', () => {
        const txs = [
            { amount: '-45.50' as any, category: 'Shopping', merchant: null, is_one_off: false, created_at: '' },
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.spent).toBeCloseTo(45.5);
    });

    it('excludes Adjustment and linked credit-card repayments from spent (dashboard parity)', () => {
        const txs: WeeklyTxRow[] = [
            tx({ amount: -40, category: 'Food' }),
            tx({ amount: -200, category: 'Adjustment' }),
            tx({
                amount: -150,
                category: 'Bills',
                merchant: 'Credit Card Payment',
                bank_account_id: 'acc-1',
            }),
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.spent).toBeCloseTo(40);
        expect(result.stashedInPots).toBe(0);
    });

    it('canonicalizes freeform spend categories in topCategories', () => {
        const txs: WeeklyTxRow[] = [
            tx({ amount: -20, category: 'Food & Drink' }),
            tx({ amount: -10, category: 'Food' }),
        ];
        const result = aggregateWeeklyRecap(txs);
        expect(result.spent).toBeCloseTo(30);
        expect(result.topCategories).toEqual([{ category: 'Food', amount: 30 }]);
    });

    it('optionally excludes foreign linked spend when homeCurrency is passed', () => {
        const txs: WeeklyTxRow[] = [
            tx({
                amount: -50,
                category: 'Food',
                bank_account_id: 'eu-1',
                currency_code: 'EUR',
            }),
            tx({ amount: -12, category: 'Food' }),
        ];
        expect(aggregateWeeklyRecap(txs).spent).toBeCloseTo(62); // no homeCurrency → both count
        expect(aggregateWeeklyRecap(txs, { homeCurrency: 'GBP' }).spent).toBeCloseTo(12);
    });
});
