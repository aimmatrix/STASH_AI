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
import {
    aggregateWeeklyRecap,
    buildWeekChips,
    buildWeekVerdict,
    isQuietWeek,
    longestNoSpendStreak,
    recapTone,
    startOfWeek,
    weekRangeLabel,
    WeeklyRecapData,
    WeeklyTxRow,
} from '../lib/weeklyRecap';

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
});

// ─── Day bucketing ────────────────────────────────────────────────────────────

describe('aggregateWeeklyRecap — dailySpend', () => {
    // A fixed Monday, so the buckets are unambiguous regardless of when the
    // suite runs.
    const monday = new Date(2026, 7, 3); // Mon 3 Aug 2026, local

    function at(dayOffset: number, hour = 12): string {
        return new Date(2026, 7, 3 + dayOffset, hour).toISOString();
    }

    it('buckets spend Monday-first across the seven days', () => {
        const txs = [
            tx({ amount: -10, created_at: at(0) }),
            tx({ amount: -5, created_at: at(0) }),
            tx({ amount: -20, created_at: at(4) }),
            tx({ amount: -7, created_at: at(6) }),
        ];
        const result = aggregateWeeklyRecap(txs, monday);
        expect(result.dailySpend).toEqual([15, 0, 0, 0, 20, 0, 7]);
    });

    it('counts the first and last minute of the window', () => {
        const txs = [
            tx({ amount: -1, created_at: new Date(2026, 7, 3, 0, 0).toISOString() }),
            tx({ amount: -2, created_at: new Date(2026, 7, 9, 23, 59).toISOString() }),
        ];
        expect(aggregateWeeklyRecap(txs, monday).dailySpend).toEqual([1, 0, 0, 0, 0, 0, 2]);
    });

    it('ignores rows outside the window and unparseable timestamps', () => {
        const txs = [
            tx({ amount: -50, created_at: at(-1) }),
            tx({ amount: -60, created_at: at(7) }),
            tx({ amount: -70, created_at: 'not-a-date' }),
        ];
        const result = aggregateWeeklyRecap(txs, monday);
        expect(result.dailySpend).toEqual([0, 0, 0, 0, 0, 0, 0]);
        // Still counted in the totals — only the per-day chart drops them.
        expect(result.spent).toBeCloseTo(180);
    });

    it('excludes goal contributions and pot stashes from the daily chart', () => {
        const txs = [
            tx({ amount: -100, category: 'Manual Stash', created_at: at(1) }),
            tx({ amount: -40, category: 'Goal', merchant: 'Saved to Trip', created_at: at(1) }),
            tx({ amount: -12, category: 'Food', created_at: at(1) }),
        ];
        expect(aggregateWeeklyRecap(txs, monday).dailySpend[1]).toBeCloseTo(12);
    });

    it('allCategories keeps every category while topCategories stays at 3', () => {
        const txs = [
            tx({ amount: -100, category: 'Housing' }),
            tx({ amount: -80, category: 'Transport' }),
            tx({ amount: -60, category: 'Food' }),
            tx({ amount: -40, category: 'Coffee' }),
            tx({ amount: -20, category: 'Health' }),
        ];
        const result = aggregateWeeklyRecap(txs, monday);
        expect(result.topCategories).toHaveLength(3);
        expect(result.allCategories.map((c) => c.category)).toEqual([
            'Housing',
            'Transport',
            'Food',
            'Coffee',
            'Health',
        ]);
    });
});

// ─── Recap copy ───────────────────────────────────────────────────────────────

describe('recap copy', () => {
    const money = (n: number) => `£${n.toFixed(2)}`;
    const moneyWhole = (n: number) => `£${Math.round(n)}`;
    const fmt = { money, moneyWhole };

    function recap(over: Partial<WeeklyRecapData> = {}): WeeklyRecapData {
        return {
            spent: 0,
            income: 0,
            net: 0,
            topCategories: [],
            allCategories: [],
            dailySpend: [0, 0, 0, 0, 0, 0, 0],
            goalContributions: [],
            stashedInPots: 0,
            windfall: 0,
            ...over,
        };
    }

    it('calls a week with nothing in it quiet', () => {
        const d = recap();
        expect(isQuietWeek(d)).toBe(true);
        expect(buildWeekVerdict(d, fmt)).toBe('A quiet week — nothing moved yet');
        expect(buildWeekChips(d, fmt, 7).tone).toBe('nudge');
    });

    it('leads with the surplus on a positive week', () => {
        const d = recap({ income: 1000, spent: 900, net: 100 });
        expect(recapTone(d)).toBe('positive');
        expect(buildWeekVerdict(d, fmt)).toBe('You kept £100.00 more than you spent');
    });

    it('names the culprit when one category dominates a losing week', () => {
        const d = recap({
            income: 100,
            spent: 300,
            net: -200,
            allCategories: [
                { category: 'Eating out', amount: 200 },
                { category: 'Transport', amount: 100 },
            ],
        });
        expect(recapTone(d)).toBe('negative');
        expect(buildWeekVerdict(d, fmt)).toBe('A spendy week — mostly eating out');
    });

    it('falls back to the shortfall when spend is spread evenly', () => {
        const d = recap({
            income: 100,
            spent: 300,
            net: -200,
            allCategories: [
                { category: 'A', amount: 75 },
                { category: 'B', amount: 75 },
                { category: 'C', amount: 75 },
                { category: 'D', amount: 75 },
            ],
        });
        expect(buildWeekVerdict(d, fmt)).toBe('You spent £200.00 more than came in');
    });

    it('collects wins on a positive week', () => {
        const d = recap({
            income: 1000,
            spent: 400,
            net: 600,
            goalContributions: [{ name: 'Goa trip', amount: 50 }],
            stashedInPots: 25,
            windfall: 120,
            dailySpend: [0, 0, 0, 400, 0, 0, 0],
        });
        const chips = buildWeekChips(d, fmt, 7);
        expect(chips.tone).toBe('good');
        expect(chips.label).toBe('Wins this week');
        expect(chips.chips.map((c) => c.label)).toEqual([
            '£50.00 to Goa trip 🎯',
            '£25.00 locked in pots 🔒',
            '3-day no-spend streak',
            '£120.00 windfall landed ✨',
        ]);
    });

    it('gives a losing week exactly one suggestion', () => {
        const d = recap({
            income: 100,
            spent: 300,
            net: -200,
            stashedInPots: 25,
            allCategories: [{ category: 'Eating out', amount: 250 }],
        });
        const chips = buildWeekChips(d, fmt, 7);
        expect(chips.tone).toBe('nudge');
        expect(chips.chips).toHaveLength(1);
        expect(chips.chips[0].label).toBe('Eating out was 83% — try a £200 cap 💡');
    });

    it('falls back to the two-decimal formatter when no whole-unit one is given', () => {
        const d = recap({
            income: 100,
            spent: 300,
            net: -200,
            allCategories: [{ category: 'Eating out', amount: 250 }],
        });
        expect(buildWeekChips(d, { money }, 7).chips[0].label).toBe(
            'Eating out was 83% — try a £200.00 cap 💡',
        );
    });

    it('never claims a win on a week with activity but nothing to celebrate', () => {
        const d = recap({ income: 500, spent: 500, net: 0, dailySpend: [500, 0, 0, 0, 0, 0, 0] });
        const chips = buildWeekChips(d, fmt, 1);
        expect(chips.tone).toBe('good');
        expect(chips.chips).toEqual([{ key: 'black', label: 'You stayed in the black ✅' }]);
    });
});

describe('longestNoSpendStreak', () => {
    it('counts only days that have already happened', () => {
        // Spent on Monday, nothing since — but it is only Wednesday.
        expect(longestNoSpendStreak([10, 0, 0, 0, 0, 0, 0], 3)).toBe(2);
        expect(longestNoSpendStreak([10, 0, 0, 0, 0, 0, 0], 7)).toBe(6);
    });

    it('returns the longest run, not the last one', () => {
        expect(longestNoSpendStreak([0, 0, 0, 5, 0, 0, 5], 7)).toBe(3);
    });

    it('is zero when every elapsed day had spend', () => {
        expect(longestNoSpendStreak([1, 2, 3, 4, 5, 6, 7], 7)).toBe(0);
    });
});

describe('weekRangeLabel', () => {
    it('uses one month name when the week does not cross a boundary', () => {
        expect(weekRangeLabel(new Date(2026, 7, 3))).toBe('3 – 9 August');
    });

    it('abbreviates both months when the week straddles two', () => {
        expect(weekRangeLabel(new Date(2026, 6, 28))).toBe('28 Jul – 3 Aug');
    });
});
