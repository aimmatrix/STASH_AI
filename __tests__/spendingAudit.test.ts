/**
 * __tests__/spendingAudit.test.ts
 *
 * Pure-logic tests for the spending-audit engine: auditSpending(),
 * buildBudgetFromAudit() (the "grounded in real behaviour, nudged toward
 * responsibility" budget), and budgetToCategoryLimits().
 */

import {
  auditSpending,
  auditFromCategoryAverages,
  buildBudgetFromAudit,
  budgetToCategoryLimits,
  bucketForCategory,
  type AuditTransaction,
} from '../lib/spendingAudit';

// Two months of spending. needs = Housing 1000 + Food 300 = 1300/mo,
// wants = Entertainment 800 + Shopping 700 + Subscriptions 200 = 1700/mo.
const TXNS: AuditTransaction[] = [
  { amount: -1000, category: 'Housing', created_at: '2026-04-15' },
  { amount: -1000, category: 'Housing', created_at: '2026-05-15' },
  { amount: -300, category: 'Food', created_at: '2026-04-10' },
  { amount: -300, category: 'Food', created_at: '2026-05-10' },
  { amount: -800, category: 'Entertainment', created_at: '2026-04-20' },
  { amount: -800, category: 'Entertainment', created_at: '2026-05-20' },
  { amount: -700, category: 'Shopping', created_at: '2026-04-22' },
  { amount: -700, category: 'Shopping', created_at: '2026-05-22' },
  { amount: -200, category: 'Subscriptions', created_at: '2026-04-01', is_one_off: false },
  { amount: -200, category: 'Subscriptions', created_at: '2026-05-01', is_one_off: false },
  { amount: 3000, category: 'Income', type: 'income', created_at: '2026-04-28' },
  { amount: 3000, category: 'Income', type: 'income', created_at: '2026-05-28' },
];

describe('bucketForCategory', () => {
  it('maps categories to 50/30/20 buckets', () => {
    expect(bucketForCategory('Housing')).toBe('needs');
    expect(bucketForCategory('Food')).toBe('needs');
    expect(bucketForCategory('Entertainment')).toBe('wants');
    expect(bucketForCategory('Subscriptions')).toBe('wants');
    expect(bucketForCategory('Savings')).toBe('savings');
    expect(bucketForCategory('Other')).toBe('wants');
  });
});

describe('auditSpending', () => {
  const audit = auditSpending(TXNS, { monthlyIncome: 3000, currencySymbol: '£' });

  it('covers the right number of months and averages per month', () => {
    expect(audit.monthsCovered).toBe(2);
    expect(audit.hasData).toBe(true);
    const housing = audit.byCategory.find((c) => c.category === 'Housing');
    expect(housing?.monthlyAvg).toBe(1000); // 2000 / 2 months
  });

  it('a 90-day window spanning 4 partial calendar months divides by ~3, not 4', () => {
    // Jan 20 - Apr 19 (89 days) touches FOUR distinct YYYY-MM keys (01/02/03/04)
    // but is only ~2.9 real months of data — the old distinct-month-key count
    // divided by 4 here, deflating every monthlyAvg by ~25%.
    const wideWindow: AuditTransaction[] = [
      { amount: -900, category: 'Housing', created_at: '2026-01-20' },
      { amount: -900, category: 'Housing', created_at: '2026-04-19' },
    ];
    const a = auditSpending(wideWindow, { monthlyIncome: 3000 });
    expect(a.monthsCovered).toBe(3);
    const housing = a.byCategory.find((c) => c.category === 'Housing');
    expect(housing?.monthlyAvg).toBeCloseTo(600, 5); // 1800 / 3, not 1800 / 4
  });

  it('aggregates buckets and savings rate from real spend', () => {
    expect(audit.buckets.needs).toBe(1300);
    expect(audit.buckets.wants).toBe(1700);
    expect(audit.totalMonthlySpend).toBe(3000);
    expect(audit.savingsRate).toBeCloseTo(0, 5); // spends everything they earn
  });

  it('sorts categories by spend (biggest first)', () => {
    expect(audit.byCategory[0].category).toBe('Housing');
  });

  it('flags discretionary overspend (>30% of income) and big single categories', () => {
    const reasons = audit.flags.map((f) => f.category);
    expect(reasons).toContain('Discretionary'); // wants 1700 = 57% of income
    expect(reasons).toContain('Entertainment'); // 800/3000 = 27% > 12%
  });

  it('ignores transfers and treats income separately', () => {
    const audit2 = auditSpending(
      [
        { amount: -100, category: 'Food', created_at: '2026-05-01' },
        { amount: -500, category: 'Transfer', type: 'transfer', created_at: '2026-05-02' },
      ],
      { monthlyIncome: 1000 },
    );
    expect(audit2.totalMonthlySpend).toBe(100); // transfer excluded
  });

  it('estimates income from credits when none is provided', () => {
    const audit3 = auditSpending(TXNS); // no monthlyIncome
    expect(audit3.incomeWasEstimated).toBe(true);
    expect(audit3.income).toBe(3000); // 6000 credits / 2 months
  });

  it('returns hasData=false for an empty history', () => {
    expect(auditSpending([]).hasData).toBe(false);
  });

  it('does NOT count Savings transfers as spending (no double-count)', () => {
    // Span Mar 1 - Apr 30 (60 days ≈ 2 months) — monthsCovered is now derived
    // from the expense date SPAN, not distinct calendar-month keys, so the
    // fixture needs a genuine ~2-month gap rather than one txn each side of a
    // single month boundary.
    const a = auditSpending(
      [
        { amount: -1000, category: 'Housing', created_at: '2026-03-01' },
        { amount: -1000, category: 'Housing', created_at: '2026-04-30' },
        { amount: -500, category: 'Savings', created_at: '2026-03-02' },
        { amount: -500, category: 'Savings', created_at: '2026-04-29' },
      ],
      { monthlyIncome: 2000 },
    );
    expect(a.buckets.savings).toBe(500); // savings still tracked
    expect(a.totalMonthlySpend).toBe(1000); // only Housing is "spend"
    expect(a.savingsRate).toBeCloseTo(0.5, 5); // (2000 - 1000) / 2000, not deflated by the transfer
  });

  it('excludes manual balance Adjustment and pot/goal transfers from spend & income', () => {
    const a = auditSpending(
      [
        { amount: -100, category: 'Food', created_at: '2026-05-01' },
        { amount: -5908.54, category: 'Adjustment', type: 'expense', created_at: '2026-05-02' },
        { amount: -99.98, category: 'Manual Stash', type: 'expense', created_at: '2026-05-03' },
        { amount: -335, category: 'Goal', type: 'expense', created_at: '2026-05-04' },
        { amount: 5908.54, category: 'Adjustment', type: 'income', created_at: '2026-05-05' },
      ],
      { monthlyIncome: 1000 },
    );
    expect(a.totalMonthlySpend).toBe(100); // only Food counts as spend
    expect(a.incomeWasEstimated).toBe(false); // the +Adjustment is not income
  });

  it('does NOT estimate income from a single month of credits', () => {
    const a = auditSpending([
      { amount: 5000, type: 'income', created_at: '2026-05-01' },
      { amount: -100, category: 'Food', created_at: '2026-05-02' },
    ]);
    expect(a.incomeWasEstimated).toBe(false);
    expect(a.income).toBe(0); // a one-off month is not treated as monthly income
  });
});

describe('buildBudgetFromAudit', () => {
  const audit = auditSpending(TXNS, { monthlyIncome: 3000, currencySymbol: '£' });
  const budget = buildBudgetFromAudit(audit, { currencySymbol: '£' });

  it('keeps essentials, trims discretionary toward a savings floor', () => {
    // leftover = 3000 - 1300 = 1700; savings floor = 15% * 3000 = 450
    // wants trimmed to 1700 - 450 = 1250; savings = 450
    expect(budget.needs.amount).toBe(1300);
    expect(budget.wants.amount).toBe(1250);
    expect(budget.savings.amount).toBe(450);
  });

  it('produces a feasible plan (sums to income) with sensible percentages', () => {
    const total = budget.needs.amount + budget.wants.amount + budget.savings.amount;
    expect(total).toBe(3000);
    expect(budget.savings.percentage).toBe(15);
  });

  it('keeps per-category breakdown grounded in actual spend (proportional trim)', () => {
    // wants trimmed by 1250/1700; Entertainment 800 -> ~588
    const ent = budget.wants.breakdown.find((b) => b.category === 'Entertainment');
    expect(ent?.amount).toBe(Math.round(800 * (1250 / 1700)));
  });

  it('explains it was built from real history', () => {
    expect(budget.advice).toMatch(/last 2 months/);
  });
});

describe('budgetToCategoryLimits', () => {
  it('flattens a budget into per-category monthly limits', () => {
    const audit = auditSpending(TXNS, { monthlyIncome: 3000 });
    const limits = budgetToCategoryLimits(buildBudgetFromAudit(audit));
    expect(limits.Housing).toBeGreaterThan(0);
    expect(limits.Savings).toBe(450);
    // every limit is a finite, non-negative number
    Object.values(limits).forEach((v) => expect(Number.isFinite(v) && v >= 0).toBe(true));
  });
});

describe('import budget transform (auditFromCategoryAverages → buildBudgetFromAudit)', () => {
  // Mirrors BankImportScreen.handleAnalyse: the server returns per-category
  // figures that mirror spend; the import grounds them into a real budget.
  // A user earning 3000 who spends ALL of it (2000 needs + 1000 wants, 0 saved)
  // must NOT get a budget that equals spend — it must leave headroom + savings.
  const income = 3000;
  const averages = [
    { category: 'Housing', monthly_average: 1000 },
    { category: 'Bills', monthly_average: 300 },
    { category: 'Food', monthly_average: 500 },
    { category: 'Transport', monthly_average: 200 },
    { category: 'Shopping', monthly_average: 400 },
    { category: 'Entertainment', monthly_average: 300 },
    { category: 'Subscriptions', monthly_average: 300 },
  ];
  const budget = buildBudgetFromAudit(auditFromCategoryAverages(averages, { income }));

  it('trims discretionary (wants) to at most ~30% of income', () => {
    expect(budget.wants.amount).toBeLessThanOrEqual(Math.round(income * 0.3) + 1);
  });

  it('seeds a real savings floor instead of saving nothing', () => {
    expect(budget.savings.amount).toBeGreaterThanOrEqual(Math.round(income * 0.10));
  });

  it('leaves spend headroom (needs + wants below income)', () => {
    expect(budget.needs.amount + budget.wants.amount).toBeLessThan(income);
  });

  it('keeps essentials roughly intact (needs not gutted)', () => {
    // Essentials were 2000/mo and fit under income, so they should be preserved.
    expect(budget.needs.amount).toBeGreaterThanOrEqual(1900);
  });
});
