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
    benchmarkLabel,
    benchmarkTone,
    buildRecapAction,
    buildRecapBenchmark,
    buildRecapHeadline,
    countNoSpendDays,
    elapsedDaysFor,
    isQuietWeek,
    recapWeekStart,
    rowsInWindow,
    startOfWeek,
    weekRangeLabel,
    weeklyPlanFromRows,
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

describe('recapWeekStart', () => {
    it('reports the week in progress on a Sunday, which is the week that is ending', () => {
        // Sunday 13 September 2026 → the Monday that opened that same week.
        expect(recapWeekStart(new Date(2026, 8, 13, 18, 0))).toEqual(new Date(2026, 8, 7));
    });

    it('looks back a week on a Monday, when the current one is hours old', () => {
        // Monday 14 September 2026 → the week of 7–13, not the one starting today.
        expect(recapWeekStart(new Date(2026, 8, 14, 9, 0))).toEqual(new Date(2026, 8, 7));
    });

    it('reports the week in progress on any other day', () => {
        expect(recapWeekStart(new Date(2026, 8, 16, 9, 0))).toEqual(new Date(2026, 8, 14));
    });
});

describe('rowsInWindow', () => {
    const rows: WeeklyTxRow[] = [
        tx({ amount: -10, created_at: new Date(2026, 8, 6, 23, 0).toISOString() }),
        tx({ amount: -20, created_at: new Date(2026, 8, 7, 0, 0).toISOString() }),
        tx({ amount: -30, created_at: new Date(2026, 8, 13, 23, 59).toISOString() }),
        tx({ amount: -40, created_at: new Date(2026, 8, 14, 0, 0).toISOString() }),
        tx({ amount: -50, created_at: 'not a date' }),
    ];

    it('includes the first instant and excludes the last', () => {
        const got = rowsInWindow(rows, new Date(2026, 8, 7), new Date(2026, 8, 14));
        expect(got.map((r) => r.amount)).toEqual([-20, -30]);
    });

    it('drops rows whose timestamp will not parse', () => {
        expect(rowsInWindow(rows, new Date(2026, 8, 1), new Date(2026, 8, 30))).toHaveLength(4);
    });
});

describe('elapsedDaysFor', () => {
    it('is the whole week for a week that has finished', () => {
        expect(elapsedDaysFor(new Date(2026, 8, 7), new Date(2026, 8, 16, 12, 0))).toBe(7);
    });

    it('stops at today for the week in progress', () => {
        // Wednesday of the week that began Monday 14 September.
        expect(elapsedDaysFor(new Date(2026, 8, 14), new Date(2026, 8, 16, 12, 0))).toBe(3);
    });
});

// ─── The plan the week is measured against ───────────────────────────────────

describe('weeklyPlanFromRows', () => {
    const budgets = [
        { category_name: 'Food', monthly_limit: 400 },
        { category_name: 'Transport', monthly_limit: 200 },
        { category_name: 'Savings', monthly_limit: 800 },
    ];

    it('annualises monthly limits over 52 weeks and leaves Savings out of the ceiling', () => {
        expect(weeklyPlanFromRows([], budgets).limit).toBeCloseTo(600 * 12 / 52, 8);
    });

    it('counts spend only in categories that have a budget', () => {
        const txs = [
            tx({ amount: -50, category: 'Food' }),
            tx({ amount: -25, category: 'Transport' }),
            tx({ amount: -90, category: 'Entertainment' }), // no budget → not measured
        ];
        expect(weeklyPlanFromRows(txs, budgets).spent).toBe(75);
    });

    it('ignores income, pot stashes and goal contributions', () => {
        const txs = [
            tx({ amount: 2000, category: 'Food' }),
            tx({ amount: -100, category: 'Manual Stash' }),
            tx({ amount: -100, category: 'Goal' }),
            tx({ amount: -10, category: 'Food' }),
        ];
        expect(weeklyPlanFromRows(txs, budgets).spent).toBe(10);
    });

    it('folds a freeform category onto the canonical one it belongs to', () => {
        const txs = [tx({ amount: -30, category: 'Groceries' })];
        expect(weeklyPlanFromRows(txs, budgets).spent).toBe(30);
    });

    it('reports no ceiling when the user has set no budgets', () => {
        expect(weeklyPlanFromRows([tx({ amount: -30 })], [])).toEqual({ limit: 0, spent: 0 });
    });

    it('treats a zero monthly limit as no budget for that category', () => {
        const rows = [{ category_name: 'Food', monthly_limit: 0 }];
        const plan = weeklyPlanFromRows([tx({ amount: -30, category: 'Food' })], rows);
        expect(plan).toEqual({ limit: 0, spent: 0 });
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

    /** A week that spent `spent`, all of it in one named category. */
    function week(spent: number, categories: [string, number][] = []): WeeklyRecapData {
        const allCategories = categories.map(([category, amount]) => ({ category, amount }));
        return recap({
            spent,
            allCategories,
            topCategories: allCategories.slice(0, 3),
            dailySpend: [spent, 0, 0, 0, 0, 0, 0],
        });
    }

    describe('buildRecapBenchmark', () => {
        it('prefers the user’s own plan over any comparison we invent', () => {
            const b = buildRecapBenchmark(week(400), { limit: 360, spent: 412 }, 300);
            expect(b).toEqual({ kind: 'plan', delta: 52, limit: 360 });
        });

        it('falls back to last week when no budget is set', () => {
            const b = buildRecapBenchmark(week(340), { limit: 0, spent: 0 }, 300);
            expect(b).toEqual({ kind: 'lastWeek', delta: 40, lastWeek: 300 });
        });

        it('has nothing to compare on a first week with no budget', () => {
            expect(buildRecapBenchmark(week(340), null, 0)).toEqual({ kind: 'none', delta: 0 });
            expect(buildRecapBenchmark(week(340), null, null)).toEqual({ kind: 'none', delta: 0 });
        });

        it('rounds the delta to the penny rather than leaving float dust', () => {
            const b = buildRecapBenchmark(week(0), { limit: 0.1, spent: 0.3 }, null);
            expect(b.delta).toBe(0.2);
        });
    });

    describe('benchmarkLabel', () => {
        it('names the plan when there is one', () => {
            const over = buildRecapBenchmark(week(412), { limit: 360, spent: 412 }, null);
            expect(benchmarkLabel(over, fmt)).toBe('£52.00 over your plan');

            const under = buildRecapBenchmark(week(266), { limit: 360, spent: 266 }, null);
            expect(benchmarkLabel(under, fmt)).toBe('£94.00 under your plan');
        });

        it('names last week when there is no plan', () => {
            const b = buildRecapBenchmark(week(340), null, 300);
            expect(benchmarkLabel(b, fmt)).toBe('£40.00 more than last week');
        });

        it('says level rather than an amount of zero', () => {
            const plan = buildRecapBenchmark(week(360), { limit: 360, spent: 360 }, null);
            expect(benchmarkLabel(plan, fmt)).toBe('Exactly on your plan');
            expect(benchmarkLabel(buildRecapBenchmark(week(300), null, 300), fmt)).toBe(
                'The same as last week',
            );
        });

        it('draws no line at all when there is nothing to compare against', () => {
            expect(benchmarkLabel({ kind: 'none', delta: 0 }, fmt)).toBeNull();
        });

        it('does not call a rounding error an overspend', () => {
            const b = buildRecapBenchmark(week(0), { limit: 100, spent: 100.001 }, null);
            expect(benchmarkTone(b)).toBe('level');
        });
    });

    describe('buildRecapHeadline', () => {
        it('tells an empty week what to do', () => {
            const d = recap();
            expect(isQuietWeek(d)).toBe(true);
            expect(buildRecapHeadline(d, { kind: 'none', delta: 0 }, fmt, 7)).toBe(
                'Nothing recorded yet. Add a spend and this fills in.',
            );
        });

        it('names the culprit and the cap that would have held', () => {
            const d = week(412, [['Eating out', 138], ['Groceries', 96]]);
            const b = buildRecapBenchmark(d, { limit: 360, spent: 412 }, null);
            expect(buildRecapHeadline(d, b, fmt, 7)).toBe(
                'Eating out was 33% of it. A £110 cap next week keeps you under.',
            );
        });

        it('says so plainly when no single category did it', () => {
            const d = week(400, [
                ['Food', 100],
                ['Transport', 100],
                ['Bills', 100],
                ['Shopping', 100],
            ]);
            const b = buildRecapBenchmark(d, { limit: 360, spent: 400 }, null);
            expect(buildRecapHeadline(d, b, fmt, 7)).toBe(
                'No one thing did it — Food was the biggest at £100.00.',
            );
        });

        it('counts the quiet days on a week that came in under', () => {
            const d = recap({
                spent: 266,
                allCategories: [{ category: 'Groceries', amount: 266 }],
                dailySpend: [200, 0, 0, 66, 0, 0, 0],
            });
            const b = buildRecapBenchmark(d, { limit: 360, spent: 266 }, null);
            expect(buildRecapHeadline(d, b, fmt, 7)).toBe(
                '5 no-spend days, and you came in under. Nothing to fix.',
            );
        });

        it('does not count days that have not happened yet as quiet', () => {
            const d = recap({
                spent: 266,
                allCategories: [{ category: 'Groceries', amount: 266 }],
                dailySpend: [266, 0, 0, 0, 0, 0, 0],
            });
            const b = buildRecapBenchmark(d, { limit: 360, spent: 266 }, null);
            // Tuesday: one elapsed day after Monday's spend, so no quiet days yet.
            expect(buildRecapHeadline(d, b, fmt, 2)).toBe('You came in under. Nothing to fix.');
        });

        it('describes the week when there is nothing to measure it against', () => {
            const d = week(150, [['Food', 90], ['Transport', 60]]);
            expect(buildRecapHeadline(d, { kind: 'none', delta: 0 }, fmt, 7)).toBe(
                'Food took the biggest share, at £90.00.',
            );
        });

        it('never scolds — an overspend is described, not judged', () => {
            const d = week(412, [['Eating out', 138]]);
            const b = buildRecapBenchmark(d, { limit: 360, spent: 412 }, null);
            const line = buildRecapHeadline(d, b, fmt, 7).toLowerCase();
            expect(line).not.toMatch(/too much|should|careless|overspent|bad/);
        });
    });

    describe('buildRecapAction', () => {
        it('asks an empty week for its first transaction', () => {
            expect(buildRecapAction(recap(), { kind: 'none', delta: 0 }, fmt)).toEqual({
                kind: 'add',
                label: 'Add a spend',
            });
        });

        it('caps the category that broke the week, a fifth under what it cost', () => {
            const d = week(412, [['Eating out', 138], ['Groceries', 96]]);
            const b = buildRecapBenchmark(d, { limit: 360, spent: 412 }, null);
            expect(buildRecapAction(d, b, fmt)).toEqual({
                kind: 'cap',
                // The button names the budget the editor will open, not the
                // freeform transaction category above it.
                category: 'Food',
                weeklyCap: 110,
                label: 'Cap Food at £110 a week',
            });
        });

        it('offers to bank what a good week left over', () => {
            const d = week(266, [['Groceries', 266]]);
            const b = buildRecapBenchmark(d, { limit: 360, spent: 266 }, null);
            expect(buildRecapAction(d, b, fmt)).toEqual({
                kind: 'stash',
                amount: 94,
                label: 'Put £94 in a pot',
            });
        });

        it('rounds the amount to bank down to a whole unit', () => {
            const d = week(100, [['Groceries', 100]]);
            const b = buildRecapBenchmark(d, { limit: 113.72, spent: 100 }, null);
            expect(buildRecapAction(d, b, fmt)).toMatchObject({ kind: 'stash', amount: 13 });
        });

        it('does not offer to bank a few pence', () => {
            const d = week(100, [['Groceries', 100]]);
            const b = buildRecapBenchmark(d, { limit: 100.4, spent: 100 }, null);
            expect(buildRecapAction(d, b, fmt)).toEqual({ kind: 'done', label: 'Done' });
        });

        it('has nothing to propose on a week that is exactly level', () => {
            const d = week(360, [['Groceries', 360]]);
            const b = buildRecapBenchmark(d, { limit: 360, spent: 360 }, null);
            expect(buildRecapAction(d, b, fmt)).toEqual({ kind: 'done', label: 'Done' });
        });

        it('never proposes a cap under the floor, however small the category', () => {
            const d = week(4, [['Coffee', 4]]);
            const b = buildRecapBenchmark(d, { limit: 1, spent: 4 }, null);
            expect(buildRecapAction(d, b, fmt)).toMatchObject({ weeklyCap: 10 });
        });
    });

    it('agrees with the benchmark: the sentence and the button describe one week', () => {
        const d = week(412, [['Eating out', 138], ['Groceries', 96]]);
        const b = buildRecapBenchmark(d, { limit: 360, spent: 412 }, null);
        const action = buildRecapAction(d, b, fmt);
        expect(action.kind).toBe('cap');
        // The cap named in the sentence is the cap the button sets.
        expect(buildRecapHeadline(d, b, fmt, 7)).toContain('£110');
        expect(action).toMatchObject({ weeklyCap: 110 });
    });
});

describe('countNoSpendDays', () => {
    it('counts only days that have already happened', () => {
        // Spent on Monday, nothing since — but it is only Wednesday.
        expect(countNoSpendDays([10, 0, 0, 0, 0, 0, 0], 3)).toBe(2);
        expect(countNoSpendDays([10, 0, 0, 0, 0, 0, 0], 7)).toBe(6);
    });

    it('counts every quiet day, not just the longest run of them', () => {
        expect(countNoSpendDays([0, 0, 0, 5, 0, 0, 5], 7)).toBe(5);
    });

    it('is zero when every elapsed day had spend', () => {
        expect(countNoSpendDays([1, 2, 3, 4, 5, 6, 7], 7)).toBe(0);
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
