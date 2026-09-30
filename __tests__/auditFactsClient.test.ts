/**
 * __tests__/auditFactsClient.test.ts
 *
 * lib/auditFacts.ts: the deterministic Strategic Audit score and the facts the
 * model writes about. (__tests__/auditFacts.test.ts is the SERVER half's
 * validator; this file also checks that this half's output passes it.)
 */
import {
    AUDIT_MIN_ACTIVE_DAYS,
    AUDIT_MIN_TRANSACTIONS,
    buildAuditFacts,
    AUDIT_WIRE_MAX_TRANSACTIONS,
    buildAuditWireTransactions,
    gradeForScore,
    monthlyCostOfSubscription,
    scoreBudget,
    scoreCommitments,
    scoreRunway,
    scoreSavings,
    toLocalYmd,
    type AuditFactsInput,
    type AuditTxnRow,
} from '../lib/auditFacts';
import { sanitizeAuditFacts } from '../supabase/functions/_shared/auditFacts';
import { resolveHeroFigure } from '../lib/heroFigure';
import { computeRunwayState } from '../lib/runway';

const NOW = new Date(2026, 8, 29, 12, 0, 0); // 29 Sep 2026, local noon

/** A local-time timestamp `daysAgo` days before NOW. */
function at(daysAgo: number, hour = 10): string {
    return new Date(2026, 8, 29 - daysAgo, hour, 0, 0).toISOString();
}

function spend(daysAgo: number, amount: number, extra: Partial<AuditTxnRow> = {}): AuditTxnRow {
    return { amount: -Math.abs(amount), category: 'Food', merchant: 'Tesco', created_at: at(daysAgo), ...extra };
}

/** `n` spending rows of `each` spread over `days` distinct days (both counts satisfy the guard). */
function enoughSpend(n = 12, each = 20, days = 6, extra: Partial<AuditTxnRow> = {}): AuditTxnRow[] {
    return Array.from({ length: n }, (_, i) => spend(i % days, each, extra));
}

function input(over: Partial<AuditFactsInput> = {}): AuditFactsInput {
    return {
        currency: 'GBP',
        homeCurrency: 'GBP',
        monthlyIncome: 2000,
        transactions: enoughSpend(),
        subscriptions: [],
        goals: [],
        safeToSpend: null,
        liquidCash: null,
        ...over,
    };
}

function ok(over: Partial<AuditFactsInput> = {}) {
    const r = buildAuditFacts(input(over), NOW);
    if (!r.ok) throw new Error(`expected facts, got ${r.reason}`);
    return r;
}

function stsStub(over: Record<string, any> = {}): any {
    return {
        safeToSpend: 14.5,
        dailyAllowance: 20,
        upcomingBillsReserve: 60,
        goalReservePerDay: 0.5, // cycle-average line: deliberately NOT what the facts quote
        allowanceBeforeGoalHold: 22,
        limitingConstraint: 'budget',
        monthlyBudget: 1000,
        cycleBudget: 1000,
        cycleSpent: 500,
        payCycle: {
            cycleStart: new Date(2026, 8, 1),
            nextPayday: new Date(2026, 9, 1), // 30-day cycle
            daysRemaining: 3, // 29 Sep: day 28 of 30
            cadence: 'monthly',
        },
        ...over,
    };
}

describe('score rubric', () => {
    it('savings: >=20% 35, 0% 15, <=-20% 0, linear between, no income 15', () => {
        expect(scoreSavings(0.2)).toBe(35);
        expect(scoreSavings(0.5)).toBe(35);
        expect(scoreSavings(0)).toBe(15);
        expect(scoreSavings(0.1)).toBeCloseTo(25, 5);
        expect(scoreSavings(-0.2)).toBe(0);
        expect(scoreSavings(-0.6)).toBe(0);
        expect(scoreSavings(-0.1)).toBeCloseTo(7.5, 5);
        expect(scoreSavings(null)).toBe(15);
    });

    it('budget: pace <=1 is 25, >=1.5 is 0, linear between, no budget 10', () => {
        expect(scoreBudget(true, 0.4)).toBe(25);
        expect(scoreBudget(true, 1)).toBe(25);
        expect(scoreBudget(true, 1.25)).toBeCloseTo(12.5, 5);
        expect(scoreBudget(true, 1.5)).toBe(0);
        expect(scoreBudget(true, 3)).toBe(0);
        expect(scoreBudget(false, null)).toBe(10);
        expect(scoreBudget(false, 0.5)).toBe(10);
    });

    it('runway: d+14 is 20, d is 14, 0 is 0, linear in each stretch, unknown 10', () => {
        expect(scoreRunway(24, 10)).toBe(20);
        expect(scoreRunway(90, 10)).toBe(20);
        expect(scoreRunway(10, 10)).toBe(14);
        expect(scoreRunway(17, 10)).toBeCloseTo(17, 5);
        expect(scoreRunway(0, 10)).toBe(0);
        expect(scoreRunway(5, 10)).toBeCloseTo(7, 5);
        expect(scoreRunway(null, 10)).toBe(10);
        // payday unknown: a month is assumed
        expect(scoreRunway(30, null)).toBe(14);
    });

    it('commitments: <=10% is 20, >=35% is 0, linear between, no income 10', () => {
        expect(scoreCommitments(0)).toBe(20);
        expect(scoreCommitments(0.1)).toBe(20);
        expect(scoreCommitments(0.225)).toBeCloseTo(10, 5);
        expect(scoreCommitments(0.35)).toBe(0);
        expect(scoreCommitments(0.9)).toBe(0);
        expect(scoreCommitments(null)).toBe(10);
    });

    it('grade bands: 80 / 65 / 50 / 35', () => {
        expect(gradeForScore(100)).toBe('Excellent');
        expect(gradeForScore(80)).toBe('Excellent');
        expect(gradeForScore(79)).toBe('Strong');
        expect(gradeForScore(65)).toBe('Strong');
        expect(gradeForScore(64)).toBe('Steady');
        expect(gradeForScore(50)).toBe('Steady');
        expect(gradeForScore(49)).toBe('Fragile');
        expect(gradeForScore(35)).toBe('Fragile');
        expect(gradeForScore(34)).toBe('At Risk');
        expect(gradeForScore(0)).toBe('At Risk');
    });

    it('the four rows are whole numbers that add up to the total, and the grade follows the total', () => {
        const { facts, breakdown } = ok({
            monthlyIncome: 2000,
            safeToSpend: stsStub(),
            liquidCash: 800,
            subscriptions: [{ amount: 30, cycle: 'monthly', merchant: 'Netflix' }],
        });
        expect(breakdown.map((r) => r.key)).toEqual(['savings', 'budget', 'runway', 'commitments']);
        expect(breakdown.map((r) => r.max)).toEqual([35, 25, 20, 20]);
        for (const r of breakdown) expect(Number.isInteger(r.points)).toBe(true);
        expect(facts.score.total).toBe(breakdown.reduce((s, r) => s + r.points, 0));
        expect(facts.score.grade).toBe(gradeForScore(facts.score.total));
        expect(facts.score.components).toEqual(breakdown.map(({ key, points, max, note }) => ({ key, points, max, note })));
    });

    it('no income, budget or cash: the neutral 15 + 10 + 10 + 10 and a note that says what to add', () => {
        const { facts } = ok({ monthlyIncome: null, transactions: enoughSpend(), safeToSpend: null, liquidCash: null });
        expect(facts.score.components.map((c) => c.points)).toEqual([15, 10, 10, 10]);
        expect(facts.score.total).toBe(45);
        expect(facts.score.grade).toBe('Fragile');
        const notes = facts.score.components.map((c) => c.note);
        expect(notes[0]).toBe('Add your income to see this');
        expect(notes[1]).toBe('Set a budget to see this');
        expect(notes[2]).toBe('Add your balance to see this');
        expect(notes[3]).toBe('Add your income to see this');
    });

    it('a strong month scores Excellent; an overspent one does not', () => {
        const strong = ok({
            monthlyIncome: 3000,
            transactions: enoughSpend(12, 20),
            safeToSpend: stsStub({ cycleSpent: 100 }),
            liquidCash: 5000,
        }).facts;
        expect(strong.score.grade).toBe('Excellent');
        const weak = ok({
            monthlyIncome: 500,
            transactions: enoughSpend(12, 100),
            safeToSpend: stsStub({ cycleSpent: 1900, cycleBudget: 1000 }),
            liquidCash: 20,
            subscriptions: [{ amount: 300, cycle: 'monthly', merchant: 'Gym' }],
        }).facts;
        expect(weak.score.grade).toBe('At Risk');
        expect(weak.score.total).toBeLessThan(35);
    });

    it('notes carry the numbers and template vars', () => {
        const { breakdown } = ok({
            monthlyIncome: 2000,
            transactions: enoughSpend(10, 100), // 1000 spent of 2000
            safeToSpend: stsStub({ cycleSpent: 1200 }),
            liquidCash: 500,
        });
        const savings = breakdown[0];
        expect(savings.template).toBe('You kept {pct}% of your income');
        expect(savings.vars).toEqual({ '{pct}': '50' });
        expect(savings.note).toBe('You kept 50% of your income');
        expect(breakdown[1].template).toMatch(/budget pace/);
        expect(breakdown[2].template).toBe('Your cash covers about {days} days');
    });
});

describe('minimum data guard', () => {
    it('fewer than 10 countable transactions -> no score', () => {
        const r = buildAuditFacts(input({ transactions: enoughSpend(AUDIT_MIN_TRANSACTIONS - 1, 20, 7) }), NOW);
        expect(r).toEqual({ ok: false, reason: 'insufficient_data', transactionCount: 9, activeDays: 7 });
    });

    it('fewer than 5 active days -> no score', () => {
        const r = buildAuditFacts(input({ transactions: enoughSpend(20, 20, AUDIT_MIN_ACTIVE_DAYS - 1) }), NOW);
        expect(r).toMatchObject({ ok: false, reason: 'insufficient_data', transactionCount: 20, activeDays: 4 });
    });

    it('exactly 10 transactions on exactly 5 days is enough', () => {
        expect(buildAuditFacts(input({ transactions: enoughSpend(10, 20, 5) }), NOW).ok).toBe(true);
    });

    it('rows that do not count do not help reach the minimum', () => {
        const junk = [
            ...enoughSpend(9, 20, 6),
            spend(1, 500, { category: 'Goal' }),
            spend(2, 500, { category: 'Manual Stash' }),
            spend(3, 500, { category: 'Adjustment' }),
            spend(3, 500, { is_sample: true }),
            spend(2, 500, { exclude_from_budget: true }),
        ];
        expect(buildAuditFacts(input({ transactions: junk }), NOW).ok).toBe(false);
    });

    it('income rows do not count as transactions or active days', () => {
        const rows = [
            ...enoughSpend(9, 20, 6),
            ...Array.from({ length: 10 }, (_, i) => ({ amount: 100, category: 'Salary', created_at: at(i) })),
        ];
        expect(buildAuditFacts(input({ transactions: rows }), NOW).ok).toBe(false);
    });

    it('only the last 30 local days count', () => {
        const rows = [...enoughSpend(9, 20, 6), spend(30, 20), spend(45, 20)];
        expect(buildAuditFacts(input({ transactions: rows }), NOW).ok).toBe(false);
        const withEdge = [...enoughSpend(9, 20, 6), spend(29, 20)];
        expect(buildAuditFacts(input({ transactions: withEdge }), NOW).ok).toBe(true);
    });
});

describe('what counts as spend and income', () => {
    it('excludes transfers, Adjustments, card repayments, hidden rows, samples and Starting Balance', () => {
        const rows: AuditTxnRow[] = [
            ...enoughSpend(10, 10, 6), // 100 real
            spend(1, 999, { category: 'Goal' }),
            spend(1, 999, { category: 'Manual Stash' }),
            spend(1, 999, { category: 'Adjustment' }),
            spend(1, 999, { exclude_from_budget: true }),
            spend(1, 999, { is_sample: true }),
            spend(1, 999, { category: 'Initial Setup' }),
            spend(1, 999, { merchant: 'Starting Balance' }),
            spend(1, 999, { bank_account_id: 'b1', category: 'Bills', merchant: 'Credit card payment' }),
            { amount: 4000, category: 'Adjustment', created_at: at(2) },
            { amount: 4000, category: 'Goal', created_at: at(2) },
            { amount: 4000, merchant: 'Starting Balance', created_at: at(2) },
        ];
        const { facts } = ok({ transactions: rows, monthlyIncome: null });
        expect(facts.spend30).toBe(100);
        expect(facts.transactionCount).toBe(10);
        expect(facts.income30).toBe(0);
        expect(facts.incomeSource).toBe('none');
    });

    it('a MANUAL row counts whatever currency_code it inherited; a LINKED foreign row does not', () => {
        const rows: AuditTxnRow[] = [
            ...enoughSpend(10, 10, 6), // 100
            spend(1, 25, { currency_code: 'EUR', bank_account_id: null }), // manual: counts
            spend(2, 40, { currency_code: 'EUR', bank_account_id: 'b1' }), // linked foreign: dropped
            spend(2, 15, { currency_code: 'GBP', bank_account_id: 'b1' }), // linked home: counts
        ];
        const { facts } = ok({ transactions: rows });
        expect(facts.spend30).toBe(140);
        expect(facts.transactionCount).toBe(12);
    });

    it('uses homeCurrency for the foreign test, and the display currency when it is missing', () => {
        const linked = spend(1, 40, { currency_code: 'EUR', bank_account_id: 'b1' });
        expect(ok({ transactions: [...enoughSpend(10, 10, 6), linked], homeCurrency: 'EUR' }).facts.spend30).toBe(140);
        expect(ok({ transactions: [...enoughSpend(10, 10, 6), linked], homeCurrency: null }).facts.spend30).toBe(100);
    });

    it('dates are local days, not UTC', () => {
        // 23:30 local on the 28th: in any timezone east of UTC its ISO string is already the 29th.
        const late = new Date(2026, 8, 28, 23, 30, 0).toISOString();
        const early = new Date(2026, 8, 28, 0, 30, 0).toISOString();
        const wire = buildAuditWireTransactions(
            input({ transactions: [{ amount: -5, category: 'Food', merchant: 'A', created_at: late }, { amount: -6, category: 'Food', merchant: 'B', created_at: early }] }),
            NOW,
        );
        expect(wire.map((w) => w.date)).toEqual(['2026-09-28', '2026-09-28']);
        expect(toLocalYmd(new Date(late))).toBe('2026-09-28');
    });

    it('the period is the 30 local days ending today', () => {
        const { facts } = ok();
        expect(facts.periodEnd).toBe('2026-09-29');
        expect(facts.periodStart).toBe('2026-08-31');
        expect(facts.periodDays).toBe(30);
    });
});

describe('income source', () => {
    const salary = (amount: number): AuditTxnRow => ({ amount, category: 'Salary', merchant: 'Employer', created_at: at(3) });

    it('recorded income within [0.8x, 1.25x] of the profile income is used as it is', () => {
        for (const amount of [1600, 1800, 2000, 2500]) {
            const { facts } = ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(amount)] });
            expect(facts.incomeSource).toBe('recorded');
            expect(facts.income30).toBe(amount);
        }
    });

    it('a small refund next to a known salary is not the income: the profile figure is', () => {
        const { facts } = ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(5)] });
        expect(facts.incomeSource).toBe('profile');
        expect(facts.income30).toBe(2000);
    });

    it('at or below 50% of the profile income the profile figure is the income; just over it moves only a hair (no cliff)', () => {
        const at50 = ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(1000)] }).facts;
        expect(at50.incomeSource).toBe('profile');
        expect(at50.income30).toBe(2000);
        const over = ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(1001)] }).facts;
        expect(over.incomeSource).toBe('profile'); // still anchored on the declared figure
        expect(2000 - over.income30).toBeGreaterThan(0);
        expect(2000 - over.income30).toBeLessThan(5);
    });

    it('at or above 1.5x the profile income the profile figure is the income; just under it moves only a hair', () => {
        const at150 = ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(3000)] }).facts;
        expect(at150.incomeSource).toBe('profile');
        expect(at150.income30).toBe(2000);
        const over = ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(3001)] }).facts;
        expect(over.incomeSource).toBe('profile');
        expect(over.income30).toBe(2000);
        const under = ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(2999)] }).facts;
        expect(under.income30 - 2000).toBeGreaterThanOrEqual(0);
        expect(under.income30 - 2000).toBeLessThan(5);
    });

    it('between the trusted band and the cut-off the income ramps from the recorded figure to the declared one', () => {
        // r = 0.65 -> w = 0.5 -> 2000 + 0.5 * (1300 - 2000) = 1650
        expect(ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(1300)] }).facts.income30).toBe(1650);
        // r = 1.375 -> w = 0.5 -> 2000 + 0.5 * (2750 - 2000) = 2375
        expect(ok({ monthlyIncome: 2000, transactions: [...enoughSpend(), salary(2750)] }).facts.income30).toBe(2375);
    });

    // P1-3b: 999 recorded read as an 85 and 1001 as a 50 (the income flipped from 2000 to 1001).
    it('the income choice is continuous: no pound of recorded income moves the score by more than a couple of points', () => {
        for (const spent of [900, 1500, 1900, 2400, 4000]) {
            for (const subs of [0, 60]) {
                let prev: number | null = null;
                let worst = 0;
                for (let recorded = 20; recorded <= 9000; recorded *= 1.01) {
                    const rows = [...enoughSpend(10, spent / 10, 6), salary(Math.round(recorded))];
                    const total = ok({
                        monthlyIncome: 2000,
                        transactions: rows,
                        subscriptions: subs ? [{ merchant: 'Netflix', amount: subs, cycle: 'monthly', is_active: true } as any] : [],
                        liquidCash: 900,
                    }).facts.score.total;
                    if (prev != null) worst = Math.max(worst, Math.abs(total - prev));
                    prev = total;
                }
                // one 1% step of recorded income: at most 3 points (rounding of two rows included)
                expect(worst).toBeLessThanOrEqual(3);
            }
        }
    });

    it('the exact cliff from the review: 999 and 1001 recorded against 2000 declared are within 2 points of each other', () => {
        const total = (recorded: number) => ok({ monthlyIncome: 2000, transactions: [...enoughSpend(10, 100, 6), salary(recorded)], liquidCash: 900 }).facts.score.total;
        expect(Math.abs(total(999) - total(1001))).toBeLessThanOrEqual(1);
        expect(Math.abs(total(1599) - total(1601))).toBeLessThanOrEqual(1);
        expect(Math.abs(total(2999) - total(3001))).toBeLessThanOrEqual(1);
    });

    // Real-data replay 2026-09-29, shape 1: 800 declared, one 100 Income row + split-bill
    // repayments = 365 recorded. It used to win (365 > 25% x 800) and read as -94% savings, a 20.
    it('a partial picture of the salary (one Income row + split-bill repayments) does not replace the profile figure', () => {
        const repay = (amount: number, day: number): AuditTxnRow => ({
            amount, category: 'Split bill', merchant: 'Split: Dinner', description: 'from Sam', created_at: at(day),
        });
        const rows = [
            ...enoughSpend(10, 70, 6), // 700 spent
            { amount: 100, category: 'Income', merchant: 'Cash', created_at: at(2) } as AuditTxnRow,
            repay(120, 1), repay(145, 3),
        ];
        const { facts } = ok({ monthlyIncome: 800, transactions: rows });
        expect(facts.incomeSource).toBe('profile');
        expect(facts.income30).toBe(800);
        expect(facts.savingsRatePct).toBe(12.5);
        expect(facts.score.total).toBeGreaterThan(30);
    });

    it('split-bill repayments are never income, even with no profile income', () => {
        const rows = [
            ...enoughSpend(),
            { amount: 90, category: 'Split bill', merchant: 'Split: Trip', created_at: at(2) } as AuditTxnRow,
        ];
        const { facts } = ok({ monthlyIncome: null, transactions: rows });
        expect(facts.incomeSource).toBe('none');
        expect(facts.income30).toBe(0);
    });

    // Shape 2: recorded income 6x the declared figure (Runway top-ups, repeated Income rows)
    // while spending 2x it used to score 91.
    it('recorded income far above the profile figure is not trusted: spending 2x the declared income is not a 91', () => {
        const rows = [
            ...enoughSpend(20, 100, 6), // 2000 spent against 1000 declared
            { amount: 3000, category: 'Income', merchant: 'Top up', created_at: at(2) } as AuditTxnRow,
            { amount: 3000, category: 'Income', merchant: 'Top up', created_at: at(4) } as AuditTxnRow,
        ];
        const { facts } = ok({ monthlyIncome: 1000, transactions: rows });
        expect(facts.incomeSource).toBe('profile');
        expect(facts.income30).toBe(1000);
        expect(facts.savingsRatePct).toBe(-100);
        expect(facts.score.components.find((c) => c.key === 'savings')?.points).toBe(0);
        expect(facts.score.total).toBeLessThan(50);
    });

    it('no profile income: recorded income is used', () => {
        const { facts } = ok({ monthlyIncome: null, transactions: [...enoughSpend(), salary(800)] }); // spend 240
        expect(facts.incomeSource).toBe('recorded');
        expect(facts.income30).toBe(800);
    });

    // P1-3a: a £15 refund and £1,500 of spending read "You spent 9900% more than you earned", a 30.
    it('no profile income and a tiny recorded income (a refund): income is unknown, not "spent 9900% more than you earned"', () => {
        const rows = [...enoughSpend(15, 100, 6), { amount: 15, category: 'Refund', merchant: 'Shop', created_at: at(2) } as AuditTxnRow];
        const { facts, breakdown } = ok({ monthlyIncome: null, transactions: rows });
        expect(facts.spend30).toBe(1500);
        expect(facts.incomeSource).toBe('none');
        expect(facts.income30).toBe(0);
        expect(facts.savingsRatePct).toBeNull();
        expect(breakdown[0]).toMatchObject({ key: 'savings', points: 15, note: 'Add your income to see this' });
        expect(breakdown[3]).toMatchObject({ key: 'commitments', points: 10, note: 'Add your income to see this' });
        expect(JSON.stringify(facts)).not.toMatch(/9900/);
    });

    it('no profile income: recorded income below 25% of the spend is unknown, and the score is continuous across the threshold', () => {
        const total = (income: number) => ok({ monthlyIncome: null, transactions: [...enoughSpend(10, 100, 6), salary(income)] }).facts;
        expect(total(249).incomeSource).toBe('none');
        expect(total(251).incomeSource).toBe('recorded');
        for (const [a, b] of [[249, 251], [499, 501], [1000, 1010]]) {
            expect(Math.abs(total(a).score.total - total(b).score.total)).toBeLessThanOrEqual(1);
        }
        let prev: number | null = null;
        let worst = 0;
        for (let recorded = 10; recorded <= 6000; recorded *= 1.01) {
            const t = total(Math.round(recorded)).score.total;
            if (prev != null) worst = Math.max(worst, Math.abs(t - prev));
            prev = t;
        }
        expect(worst).toBeLessThanOrEqual(3);
    });

    it('no income anywhere: none, no savings rate', () => {
        const { facts } = ok({ monthlyIncome: 0 });
        expect(facts.incomeSource).toBe('none');
        expect(facts.income30).toBe(0);
        expect(facts.savingsRatePct).toBeNull();
    });

    it('net and savings rate follow', () => {
        const { facts } = ok({ monthlyIncome: 2000, transactions: enoughSpend(10, 100, 6) }); // 1000 spent
        expect(facts.incomeSource).toBe('profile');
        expect(facts.net30).toBe(1000);
        expect(facts.savingsRatePct).toBe(50);
    });
});

describe('categories and levers', () => {
    const rows: AuditTxnRow[] = [
        ...Array.from({ length: 6 }, (_, i) => spend(i, 50, { category: 'Food', merchant: i % 2 ? 'Tesco' : 'Greggs' })), // 300
        ...Array.from({ length: 3 }, (_, i) => spend(i, 30, { category: 'Shopping', merchant: 'Amazon' })), // 90
        spend(1, 800, { category: 'Housing', merchant: 'Landlord' }),
        spend(1, 100, { category: 'Bills', merchant: 'Octopus' }),
        spend(2, 45, { category: 'Subscriptions', merchant: 'Netflix' }),
        spend(2, 60, { category: 'Entertainment', merchant: 'Cinema' }),
        spend(3, 20, { category: 'Other', merchant: 'Misc' }),
        spend(3, 10, { category: 'Transport', merchant: 'TfL' }),
    ];

    it('top categories: at most 5, biggest first, share of spend, at most 3 merchants each', () => {
        const { facts } = ok({ transactions: rows });
        expect(facts.topCategories.length).toBeLessThanOrEqual(5);
        expect(facts.topCategories[0]).toMatchObject({ category: 'Housing', total: 800 });
        const food = facts.topCategories.find((c) => c.category === 'Food')!;
        expect(food.total).toBe(300);
        expect(food.sharePct).toBe(Math.round((300 / facts.spend30) * 1000) / 10);
        expect(food.topMerchants.length).toBeLessThanOrEqual(3);
        expect(food.topMerchants[0].total).toBeGreaterThanOrEqual(food.topMerchants[food.topMerchants.length - 1].total);
    });

    it('levers: the top 3 DISCRETIONARY categories, halved over a month', () => {
        const { facts } = ok({ transactions: rows });
        expect(facts.levers.map((l) => l.category)).toEqual(['Food', 'Shopping', 'Entertainment']);
        const food = facts.levers[0];
        expect(food.monthlySpend).toBe(300);
        expect(food.perDayIfHalved).toBe(Math.round((300 / 2 / 30.44) * 100) / 100);
        expect(food.perDayIfHalved).toBe(4.93);
    });

    it('levers never include bills, housing, rent, utilities, subscriptions, savings, health, other', () => {
        const fixed = ['Bills', 'Housing', 'Rent', 'Utilities', 'Subscriptions', 'Savings', 'Health', 'Other', 'Council tax', 'Mortgage'];
        const many = fixed.flatMap((category, i) => Array.from({ length: 2 }, (_, j) => spend((i + j) % 6, 500, { category })));
        const { facts } = ok({ transactions: [...enoughSpend(10, 5, 6, { category: 'Coffee' }), ...many] });
        expect(facts.levers.map((l) => l.category)).toEqual(['Coffee']);
    });

    it('a row with no category is Other and never a lever', () => {
        const { facts } = ok({ transactions: [...enoughSpend(10, 5, 6, { category: null })] });
        expect(facts.topCategories[0].category).toBe('Other');
        expect(facts.levers).toEqual([]);
    });
});

describe('subscriptions', () => {
    it('monthly conversions: weekly x4.333, biweekly x2.166, yearly / 12', () => {
        expect(monthlyCostOfSubscription({ amount: 10, cycle: 'weekly' })).toBeCloseTo(43.33, 2);
        expect(monthlyCostOfSubscription({ amount: 10, cycle: 'biweekly' })).toBeCloseTo(21.66, 2);
        expect(monthlyCostOfSubscription({ amount: 120, cycle: 'yearly' })).toBe(10);
        expect(monthlyCostOfSubscription({ amount: 9.99, cycle: 'monthly' })).toBe(9.99);
        expect(monthlyCostOfSubscription({ amount: 9.99, cycle: null })).toBe(9.99);
    });

    it('totals active home-currency subscriptions and lists the top 5', () => {
        const subs = [
            { amount: 10, cycle: 'monthly', merchant: 'A' },
            { amount: 120, cycle: 'yearly', merchant: 'B' },
            { amount: 5, cycle: 'weekly', merchant: 'C' },
            { amount: 4, cycle: 'monthly', merchant: 'D' },
            { amount: 3, cycle: 'monthly', merchant: 'E' },
            { amount: 2, cycle: 'monthly', merchant: 'F' },
            { amount: 50, cycle: 'monthly', merchant: 'Inactive', is_active: false },
            { amount: 50, cycle: 'monthly', merchant: 'Sample', is_sample: true },
            { amount: 50, cycle: 'monthly', merchant: 'Foreign', currency_code: 'USD' },
            { amount: 12, cycle: 'monthly', merchant: 'Stash AI Pro' },
            { amount: 30, cycle: 'monthly', merchant: 'Done BNPL', is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 3 },
        ];
        const { facts } = ok({ subscriptions: subs });
        expect(facts.subscriptions.count).toBe(6);
        expect(facts.subscriptions.monthlyTotal).toBe(Math.round((10 + 10 + 5 * 4.333 + 4 + 3 + 2) * 100) / 100);
        expect(facts.subscriptions.top).toHaveLength(5);
        expect(facts.subscriptions.top[0]).toEqual({ merchant: 'C', monthly: 21.67 });
    });

    it('subscription share of income drives the commitments row', () => {
        const { breakdown } = ok({ monthlyIncome: 1000, subscriptions: [{ amount: 225, cycle: 'monthly', merchant: 'X' }] });
        expect(breakdown[3].points).toBe(10);
        expect(breakdown[3].vars).toEqual({ '{pct}': '23' });
    });
});

describe('budget row: trailing-30-day discretionary spend against the budget left after subscriptions (P1-3c)', () => {
    const budgetRow = (over: Partial<AuditFactsInput>) => ok(over).facts.score.components.find((c) => c.key === 'budget')!;
    /** 10 rows of `each` on 6 days in `category`, plus enough other rows to clear the data guard. */
    const rows = (each: number, category = 'Shopping', extra: Partial<AuditTxnRow> = {}) =>
        Array.from({ length: 10 }, (_, i) => spend(i % 6, each, { category, merchant: `Shop ${i % 3}`, ...extra }));
    const sub = (merchant: string, amount: number) => ({ merchant, amount, cycle: 'monthly', is_active: true } as any);

    it('ratio <= 1 is 25, >= 1.5 is 0, linear between (budget 1000, no subscriptions)', () => {
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(80) }).points).toBe(25); // 800 / 1000
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(100) }).points).toBe(25); // 1000 / 1000
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(125) }).points).toBe(13); // 1250 / 1000 -> 12.5
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(150) }).points).toBe(0); // 1500 / 1000
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(400) }).points).toBe(0);
    });

    it('the pay-cycle figures do not move it: rent on day 1 of a cycle is not a 0/25 for ten days, and payday is not a 25-point swing', () => {
        const base = (cycleSpent: number, daysRemaining: number) => budgetRow({
            safeToSpend: stsStub({ cycleSpent, payCycle: { cycleStart: new Date(2026, 8, 1), nextPayday: new Date(2026, 9, 1), daysRemaining, cadence: 'monthly' } }),
            transactions: rows(60), // 600 discretionary over the window
        });
        const points = [base(0, 3), base(950, 3), base(950, 29), base(3000, 1), base(0, 30)].map((r) => r.points);
        expect(new Set(points)).toEqual(new Set([25]));
    });

    it('fixed-cost and bill categories are not discretionary spend (rent, bills, utilities, subscriptions, insurance, tax...)', () => {
        const fixed = ['Rent', 'Bills', 'Utilities', 'Subscriptions', 'Insurance', 'Mortgage', 'Council Tax', 'Housing', 'Debt', 'Fees', 'Savings', 'Health'];
        for (const category of fixed) {
            const r = budgetRow({ safeToSpend: stsStub(), transactions: [...rows(300, category), ...rows(20)] }); // 3000 fixed + 200 other
            expect(r.points).toBe(25);
        }
        // ...and the same spend in a discretionary category is the row
        expect(budgetRow({ safeToSpend: stsStub(), transactions: [...rows(300, 'Shopping'), ...rows(20)] }).points).toBe(0);
    });

    it('an uncategorised or catch-all row counts as spend (it is unknown, not fixed)', () => {
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(200, 'Other') }).points).toBe(0);
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(200, 'Uncategorized') }).points).toBe(0);
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(200, '') }).points).toBe(0);
    });

    it('the charges of a tracked subscription are not counted twice: they come off the budget instead', () => {
        // budget 1000 - 200 subscriptions = 800 available; 10 x 80 = 800 of Netflix charges must not count
        const netflix = rows(80, 'Entertainment', { merchant: 'NETFLIX.COM' });
        const other = rows(30);
        expect(budgetRow({ safeToSpend: stsStub(), subscriptions: [sub('Netflix', 200)], transactions: [...netflix, ...other] }).points).toBe(25);
        // untracked, the same rows are 800 + 300 discretionary against 1000
        expect(budgetRow({ safeToSpend: stsStub(), subscriptions: [], transactions: [...netflix, ...other] }).points).toBe(20); // 1100 / 1000 -> 1.1
    });

    it('the monthly subscription total shrinks the budget (800 left: 800 of spend is on pace, 1000 is 25% over)', () => {
        expect(budgetRow({ safeToSpend: stsStub(), subscriptions: [sub('Gym', 200)], transactions: rows(80) }).points).toBe(25);
        expect(budgetRow({ safeToSpend: stsStub(), subscriptions: [sub('Gym', 200)], transactions: rows(100) }).points).toBe(13);
    });

    it('subscriptions bigger than the budget cannot divide by zero: 10% of the budget stays available', () => {
        const r = budgetRow({ safeToSpend: stsStub(), subscriptions: [sub('Gym', 1500)], transactions: rows(80) }); // 800 / 100
        expect(r.points).toBe(0);
        expect(budgetRow({ safeToSpend: stsStub(), subscriptions: [sub('Gym', 1500)], transactions: rows(0.01, 'Rent') }).points).toBe(25);
    });

    it('the real-data shape: spending 2x the income and the budget is not a 25/25', () => {
        const r = budgetRow({ safeToSpend: stsStub({ cycleSpent: 10 }), monthlyIncome: 1000, transactions: rows(200) }); // 2000 against a 1000 budget
        expect(r.points).toBe(0);
    });

    it('no budget is still the neutral 10, whatever was spent', () => {
        expect(budgetRow({ safeToSpend: stsStub({ monthlyBudget: 0, cycleBudget: 0 }), transactions: rows(400) })).toMatchObject({ points: 10, note: 'Set a budget to see this' });
        expect(budgetRow({ safeToSpend: null, transactions: rows(400) }).points).toBe(10);
    });

    it('the note says how far under or over the budget the trailing month is', () => {
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(60) }).note).toBe('40% under your budget pace');
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(125) }).note).toBe('25% over your budget pace');
        expect(budgetRow({ safeToSpend: stsStub(), transactions: rows(100) }).note).toBe('Right on your budget pace');
    });

    it('no single pound of discretionary spend moves the score by more than a point', () => {
        let prev: number | null = null;
        for (let each = 60; each <= 180; each += 0.5) {
            const t = ok({ safeToSpend: stsStub(), transactions: rows(each) }).facts.score.total;
            if (prev != null) expect(Math.abs(t - prev)).toBeLessThanOrEqual(1);
            prev = t;
        }
    });
});

describe('budget, cash and safe-to-spend blocks', () => {
    it('pace ratio: spent / (budget x elapsed / total), the start day being day 1', () => {
        // 30-day cycle, 3 days left -> day 28 of 30; expected = 1000 * 28/30
        const { facts } = ok({ safeToSpend: stsStub({ cycleSpent: 933.33 }) });
        expect(facts.budget).toMatchObject({ monthlyBudget: 1000, cycleBudget: 1000, cycleSpent: 933.33, cycleDaysElapsed: 28, cycleDaysTotal: 30 });
        expect(facts.budget!.paceRatio).toBe(1);
    });

    it('elapsed is at least 1 on the first day of the cycle', () => {
        const first = stsStub({ payCycle: { cycleStart: new Date(2026, 8, 29), nextPayday: new Date(2026, 9, 29), daysRemaining: 30, cadence: 'monthly' }, cycleSpent: 10 });
        const { facts } = ok({ safeToSpend: first });
        expect(facts.budget!.cycleDaysElapsed).toBe(1);
        expect(facts.budget!.cycleDaysTotal).toBe(30);
        expect(facts.budget!.paceRatio).toBe(0.3);
    });

    it('no budget -> null, and the budget row is the neutral 10', () => {
        const { facts } = ok({ safeToSpend: stsStub({ monthlyBudget: 0, cycleBudget: 0 }) });
        expect(facts.budget).toBeNull();
        expect(facts.score.components[1]).toMatchObject({ key: 'budget', points: 10 });
        expect(facts.safeToSpend).toMatchObject({ today: 14.5, dailyAllowance: 20, upcomingBillsReserve: 60, goalReservePerDay: 2, limitingConstraint: 'budget' });
    });

    it('goalReservePerDay is what today\'s allowance actually loses to goals (before-hold minus after-hold)', () => {
        const { facts } = ok({ safeToSpend: stsStub({ dailyAllowance: 20, allowanceBeforeGoalHold: 27.5 }) });
        expect(facts.safeToSpend!.goalReservePerDay).toBe(7.5);
        // No goals holding anything -> exactly 0, never negative.
        const none = ok({ safeToSpend: stsStub({ dailyAllowance: 20, allowanceBeforeGoalHold: 20 }) });
        expect(none.facts.safeToSpend!.goalReservePerDay).toBe(0);
        const odd = ok({ safeToSpend: stsStub({ dailyAllowance: 20, allowanceBeforeGoalHold: 19 }) });
        expect(odd.facts.safeToSpend!.goalReservePerDay).toBe(0);
    });

    it('goalReservePerDay quotes the engine\'s goalHoldToday when present (the gap is not re-derived)', () => {
        const { facts } = ok({ safeToSpend: stsStub({ dailyAllowance: 20, allowanceBeforeGoalHold: 27.5, goalHoldToday: 6 }) });
        expect(facts.safeToSpend!.goalReservePerDay).toBe(6);
        // A garbage engine field falls back to the gap, then the per-day line.
        const nan = ok({ safeToSpend: stsStub({ dailyAllowance: 20, allowanceBeforeGoalHold: 27.5, goalHoldToday: Number.NaN }) });
        expect(nan.facts.safeToSpend!.goalReservePerDay).toBe(7.5);
    });

    it('goalReservePerDay falls back to the engine per-day line when the no-hold figure is absent', () => {
        const { facts } = ok({ safeToSpend: stsStub({ allowanceBeforeGoalHold: undefined, goalReservePerDay: 3.25 }) });
        expect(facts.safeToSpend!.goalReservePerDay).toBe(3.25);
    });

    describe('an active Runway outranks the budget figure (audit review: dashboard £4, audit £98.80)', () => {
        // £120 over 30 days, nothing spent today: the hero says £4 today.
        const runway = computeRunwayState({
            runway: {
                id: 'r1', user_id: 'u1', status: 'active', start_date: '2026-09-29', end_date: '2026-10-28',
                starting_amount: 120, currency: 'GBP', top_ups: [], outcome: null,
            } as any,
            transactions: [],
            now: NOW,
            billReserve: { reserved: 0, paidToday: 0 } as any,
        });

        it('parity: facts.safeToSpend.today / dailyAllowance are resolveHeroFigure\'s figure with an active Runway', () => {
            const sts = stsStub({ safeToSpend: 98.8, dailyAllowance: 98.8 });
            const { facts } = ok({ safeToSpend: sts, runway });
            const hero = resolveHeroFigure({
                runway,
                data: { safeToSpend: sts.safeToSpend, dailyAllowance: sts.dailyAllowance, monthlyBudget: sts.monthlyBudget },
            });
            expect(hero.source).toBe('runway');
            expect(runway.todaySafeToSpend).toBe(4);
            expect(facts.safeToSpend!.today).toBe(hero.safeToSpend);
            expect(facts.safeToSpend!.today).toBe(4);
            expect(facts.safeToSpend!.dailyAllowance).toBe(hero.dailyAllowance);
            // The Runway has no goal hold or budget/cash constraint to name.
            expect(facts.safeToSpend).toMatchObject({ goalReservePerDay: 0, limitingConstraint: null });
            // And the server's sanitiser keeps the block unchanged.
            expect(sanitizeAuditFacts(JSON.parse(JSON.stringify(facts)))?.safeToSpend).toEqual(facts.safeToSpend);
        });

        it('no Runway: the budget figure, exactly as before', () => {
            const { facts } = ok({ safeToSpend: stsStub({ safeToSpend: 98.8, dailyAllowance: 98.8 }), runway: null });
            expect(facts.safeToSpend).toMatchObject({ today: 98.8, dailyAllowance: 98.8, limitingConstraint: 'budget' });
        });

        it('a FAILED Runway read makes the figure unknown (null), never the budget number; the rest of the facts stand', () => {
            const { facts } = ok({ safeToSpend: stsStub({ safeToSpend: 98.8 }), runway: null, runwayUnavailable: true });
            expect(facts.safeToSpend).toBeNull();
            expect(facts.budget).not.toBeNull();
            expect(sanitizeAuditFacts(JSON.parse(JSON.stringify(facts)))?.safeToSpend).toBeNull();
        });
    });

    it('cash: runway = liquid cash / daily spend; days to payday from the cycle', () => {
        const { facts } = ok({ transactions: enoughSpend(10, 30, 6), liquidCash: 100, safeToSpend: stsStub() }); // 300 / 30 = 10 a day
        expect(facts.cash).toEqual({ liquidCash: 100, runwayDays: 10, daysToPayday: 3 });
    });

    it('unknown cash -> null runway and the neutral 10; no engine -> null blocks', () => {
        const { facts } = ok({ liquidCash: null, safeToSpend: null });
        expect(facts.cash).toEqual({ liquidCash: null, runwayDays: null, daysToPayday: null });
        expect(facts.score.components[2]).toMatchObject({ key: 'runway', points: 10 });
        expect(facts.budget).toBeNull();
        expect(facts.safeToSpend).toBeNull();
    });

    it('negative cash is 0 runway days, not negative', () => {
        expect(ok({ liquidCash: -50 }).facts.cash.runwayDays).toBe(0);
    });
});

describe('goals', () => {
    it('lists unfinished goals in the home currency, soonest deadline first, at most 5', () => {
        const goals: any[] = [
            { id: '1', name: 'Holiday', target_amount: 1000, current_amount: 400, target_date: '2026-12-25T00:00:00+00:00' },
            { id: '2', name: 'Laptop', target_amount: 800, current_amount: 0, target_date: '2026-11-01T12:00:00+00:00' },
            { id: '3', name: 'Rainy day', target_amount: 500, current_amount: 100, target_date: null },
            { id: '4', name: 'Done', target_amount: 100, current_amount: 100, target_date: null },
            { id: '5', name: 'Archived', target_amount: 100, current_amount: 0, archived_at: '2026-01-01' },
            { id: '6', name: 'Euro trip', target_amount: 100, current_amount: 0, currency_code: 'EUR' },
            { id: '7', name: 'Late', target_amount: 300, current_amount: 100, target_date: '2026-09-01T12:00:00+00:00' },
            ...Array.from({ length: 6 }, (_, i) => ({ id: `x${i}`, name: `G${i}`, target_amount: 100 + i, current_amount: 0 })),
        ];
        const { facts } = ok({ goals });
        expect(facts.goals).toHaveLength(5);
        expect(facts.goals.map((g) => g.name).slice(0, 3)).toEqual(['Late', 'Laptop', 'Holiday']);
        expect(facts.goals[0]).toEqual({ name: 'Late', remaining: 200, targetDate: '2026-09-01', onTrack: false });
        expect(facts.goals[1]).toMatchObject({ remaining: 800, targetDate: '2026-11-01', onTrack: null });
    });
});

describe('the wire transactions (for the deployed server)', () => {
    it('are only countable home-currency spend and income, with local dates', () => {
        const rows: AuditTxnRow[] = [
            spend(1, 12, { merchant: 'Pret' }),
            { amount: 2000, category: 'Salary', merchant: 'Employer', created_at: at(2) },
            spend(1, 500, { category: 'Goal' }),
            spend(1, 500, { category: 'Adjustment' }),
            spend(1, 40, { currency_code: 'EUR', bank_account_id: 'b1' }),
            spend(1, 7, { currency_code: 'EUR', bank_account_id: null, merchant: 'Manual' }),
            spend(45, 9),
            { amount: -3, category: null, merchant: null, description: 'Note only', created_at: at(3) },
        ];
        const wire = buildAuditWireTransactions(input({ transactions: rows }), NOW);
        expect(wire).toEqual([
            { merchant: 'Pret', amount: -12, category: 'Food', date: '2026-09-28' },
            { merchant: 'Employer', amount: 2000, category: 'Salary', date: '2026-09-27' },
            { merchant: 'Manual', amount: -7, category: 'Food', date: '2026-09-28' },
            { merchant: 'Note only', amount: -3, category: 'Uncategorized', date: '2026-09-26' },
        ]);
    });
});

describe('wire cap and split-bill income', () => {
    it('sends at most 400 rows, the newest ones (the server reads no more)', () => {
        expect(AUDIT_WIRE_MAX_TRANSACTIONS).toBe(400);
        const rows: AuditTxnRow[] = Array.from({ length: 450 }, (_, i) => spend(i % 30, 5 + (i % 7), { merchant: `M${i}` }));
        const wire = buildAuditWireTransactions(input({ transactions: rows }), NOW);
        expect(wire).toHaveLength(400);
        // sorted newest first: nothing older than what was dropped is kept over a newer row
        const dates = wire.map((w) => w.date);
        expect([...dates].sort().reverse()).toEqual(dates);
    });

    it('a split-bill repayment is not income on the wire either, and a split-bill spend row stays', () => {
        const wire = buildAuditWireTransactions(input({
            transactions: [
                { amount: 60, category: 'Split bill', merchant: 'Split: Dinner', created_at: at(1) },
                { amount: -25, category: 'Split bill', merchant: 'Split: Dinner', created_at: at(1) },
            ],
        }), NOW);
        expect(wire).toEqual([{ merchant: 'Split: Dinner', amount: -25, category: 'Split bill', date: '2026-09-28' }]);
    });
});

describe('a bad number can never make a NaN score', () => {
    it('NaN / Infinity in the engine result and the cash figure read as unknown, not NaN', () => {
        const { facts, breakdown } = ok({
            monthlyIncome: 2000,
            liquidCash: Number.NaN,
            safeToSpend: stsStub({ cycleSpent: Number.NaN, safeToSpend: Number.NaN, dailyAllowance: Number.POSITIVE_INFINITY, upcomingBillsReserve: Number.NaN }),
        });
        expect(Number.isFinite(facts.score.total)).toBe(true);
        for (const row of breakdown) expect(Number.isFinite(row.points)).toBe(true);
        expect(facts.cash.runwayDays).toBeNull();
        expect(JSON.stringify(facts)).not.toMatch(/NaN|Infinity/);
        // the server's own sanitizer keeps it (it drops a payload it cannot read)
        expect(sanitizeAuditFacts(JSON.parse(JSON.stringify(facts)))).not.toBeNull();
    });

    it('the scoring functions take a non-finite figure as unknown through the breakdown', () => {
        const { facts } = ok({ monthlyIncome: Number.NaN as any, subscriptions: [{ amount: Number.NaN, cycle: 'monthly', merchant: 'X' } as any] });
        expect(Number.isFinite(facts.score.total)).toBe(true);
    });
});

describe('contract with the server validator', () => {
    it('the server accepts the facts and keeps the score, grade and every note', () => {
        const { facts } = ok({
            monthlyIncome: 2400,
            safeToSpend: stsStub(),
            liquidCash: 640,
            subscriptions: [{ amount: 11.99, cycle: 'monthly', merchant: 'Spotify' }],
            goals: [{ id: 'g', name: 'Holiday', target_amount: 900, current_amount: 300, target_date: '2026-12-01T00:00:00+00:00' } as any],
            transactions: [
                ...enoughSpend(12, 25, 6),
                { amount: 2400, category: 'Salary', merchant: 'Employer', created_at: at(4) },
            ],
        });
        const clean = sanitizeAuditFacts(JSON.parse(JSON.stringify(facts)));
        expect(clean).not.toBeNull();
        expect(clean!.score.total).toBe(facts.score.total);
        expect(clean!.score.grade).toBe(facts.score.grade);
        expect(clean!.score.components).toEqual(facts.score.components);
        // No note is blanked by the prompt-injection filter.
        for (const c of clean!.score.components) expect(c.note.length).toBeGreaterThan(0);
        expect(clean!.spend30).toBe(facts.spend30);
        expect(clean!.periodStart).toBe(facts.periodStart);
        expect(clean!.topCategories).toEqual(facts.topCategories);
        expect(clean!.budget).toEqual(facts.budget);
        expect(clean!.goals).toEqual(facts.goals);
        expect(clean!.levers).toEqual(facts.levers);
    });

    it('every note the client can write survives the filter', () => {
        const variants = [
            ok({ monthlyIncome: null }).facts,
            ok({ monthlyIncome: 100, transactions: enoughSpend(10, 100, 6), safeToSpend: stsStub({ cycleSpent: 1900 }), liquidCash: 5 }).facts,
            ok({ monthlyIncome: 9000, safeToSpend: stsStub({ cycleSpent: 10 }), liquidCash: 9000 }).facts,
            ok({ monthlyIncome: 2000, safeToSpend: stsStub({ cycleSpent: 933.33 }), liquidCash: 100 }).facts,
        ];
        for (const facts of variants) {
            const clean = sanitizeAuditFacts(JSON.parse(JSON.stringify(facts)))!;
            expect(clean.score.components.map((c) => c.note)).toEqual(facts.score.components.map((c) => c.note));
        }
    });
});
