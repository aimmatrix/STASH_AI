/**
 * __tests__/spendingAudit.test.ts
 *
 * Pure-logic tests for the spending-audit engine: auditSpending(),
 * buildBudgetFromAudit() (the "grounded in real behaviour, nudged toward
 * responsibility" budget), and budgetToCategoryLimits(). Cut rules changed
 * 2026-09-26 (see __tests__/budgetRealism.test.ts): cut only what the plan
 * needs, at most 25% of flexible spend per step, never signed-up bills.
 */

import {
  auditSpending,
  budgetObligationFloors,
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

  it('estimates income from income months, not the unrelated expense span', () => {
    const a = auditSpending([
      { amount: 3000, category: 'Income', type: 'income', created_at: '2026-04-28' },
      { amount: 3000, category: 'Income', type: 'income', created_at: '2026-05-28' },
      { amount: 3000, category: 'Income', type: 'income', created_at: '2026-06-28' },
      { amount: -100, category: 'Food', type: 'expense', created_at: '2026-06-20' },
    ]);
    expect(a.incomeWasEstimated).toBe(true);
    expect(a.income).toBe(3000);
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

  it('canonicalizes freeform categories and nets category refunds', () => {
    const a = auditSpending([
      { amount: -500, category: 'Food & Drink', merchant: 'Market', type: 'expense', created_at: '2026-05-01' },
      { amount: 200, category: 'Food & Drink', merchant: 'Market', type: 'income', created_at: '2026-05-10' },
      { amount: -100, category: 'Debt Payment', type: 'expense', created_at: '2026-05-15' },
    ], { monthlyIncome: 2000 });
    expect(a.byCategory.find((c) => c.category === 'Food')?.monthlyAvg).toBe(300);
    expect(a.byCategory.find((c) => c.category === 'Bills')?.monthlyAvg).toBe(100);
    expect(a.byCategory.some((c) => c.category === 'Food & Drink')).toBe(false);
  });

  it('nets a refund posted in a later month across the full category window', () => {
    const a = auditSpending([
      { amount: -100, category: 'Shopping', merchant: 'Store', type: 'expense', created_at: '2026-01-10' },
      { amount: 100, category: null, merchant: 'Store', description: 'Refund', type: 'income', created_at: '2026-02-10' },
    ], {
      monthlyIncome: 2000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-03-10T00:00:00Z',
    });
    expect(a.byCategory.some((c) => c.category === 'Shopping')).toBe(false);
  });

  it('does not estimate an uncategorized refund as income', () => {
    const a = auditSpending([
      { amount: 3000, category: 'Income', type: 'income', created_at: '2026-01-28' },
      { amount: 3000, category: 'Income', type: 'income', created_at: '2026-02-28' },
      { amount: 200, category: null, description: 'Merchant refund', type: 'income', created_at: '2026-02-15' },
      { amount: -100, category: 'Food', type: 'expense', created_at: '2026-02-10' },
    ]);
    expect(a.income).toBe(3000);
    expect(a.incomeWasEstimated).toBe(true);
  });

  it('ignores malformed rows whose explicit type contradicts the sign', () => {
    const a = auditSpending([
      { amount: 10, category: 'Subscriptions', type: 'expense', created_at: '2026-05-01' },
      { amount: -1000, category: 'Income', type: 'income', created_at: '2026-05-02' },
      { amount: -25, category: 'Food', type: 'expense', created_at: '2026-05-03' },
    ], { monthlyIncome: 2000 });
    expect(a.totalMonthlySpend).toBe(25);
  });

  it('uses complete calendar months, robust medians, and confidence when a range is supplied', () => {
    const rows: AuditTransaction[] = [];
    const totals = [100, 100, 1000];
    ['2026-01', '2026-02', '2026-03'].forEach((month, monthIndex) => {
      for (let i = 0; i < 8; i++) {
        rows.push({
          amount: -(totals[monthIndex] / 8),
          category: 'Shopping',
          created_at: `${month}-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
        });
      }
    });
    const a = auditSpending(rows, {
      monthlyIncome: 3000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-04-15T12:00:00Z',
    });
    expect(a.byCategory.find((c) => c.category === 'Shopping')?.monthlyAvg).toBeCloseTo(100, 5);
    expect(a.monthsCovered).toBe(3);
    expect(a.confidence).toBe('high');
    expect(a.hasSufficientData).toBe(true);
  });

  it('does not learn income or confidence from the account-creation partial month', () => {
    const rows: AuditTransaction[] = [
      { amount: 1000, category: 'Income', type: 'income', created_at: '2026-01-20' },
      { amount: 3000, category: 'Income', type: 'income', created_at: '2026-02-28' },
      { amount: 3000, category: 'Income', type: 'income', created_at: '2026-03-28' },
    ];
    for (let i = 0; i < 20; i++) {
      rows.push({ amount: -5, category: 'Food', created_at: `2026-01-${String(i + 10).padStart(2, '0')}` });
    }
    const a = auditSpending(rows, {
      analysisStart: '2026-01-15T00:00:00Z',
      analysisEnd: '2026-04-15T00:00:00Z',
    });
    expect(a.income).toBe(3000);
    expect(a.confidence).toBe('low');
  });

  it('marks a sparse partial month as low confidence instead of learned behaviour', () => {
    const a = auditSpending([
      { amount: -5, category: 'Food', created_at: '2026-07-10T12:00:00Z' },
    ], {
      monthlyIncome: 3000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-07-20T12:00:00Z',
    });
    expect(a.confidence).toBe('low');
    expect(a.hasSufficientData).toBe(false);
  });

  it('excludes discretionary one-offs and annualizes essential one-offs', () => {
    const a = auditSpending([
      { amount: -1200, category: 'Shopping', is_one_off: true, created_at: '2026-05-01' },
      { amount: -1200, category: 'Bills', is_one_off: true, created_at: '2026-05-02' },
    ], { monthlyIncome: 3000 });
    expect(a.byCategory.some((c) => c.category === 'Shopping')).toBe(false);
    expect(a.byCategory.find((c) => c.category === 'Bills')?.monthlyAvg).toBe(100);
    expect(a.oneOffMonthlyReserve).toBe(100);
  });
});

describe('buildBudgetFromAudit', () => {
  const audit = auditSpending(TXNS, { monthlyIncome: 3000, currencySymbol: '£' });
  const budget = buildBudgetFromAudit(audit, { currencySymbol: '£' });

  it('keeps essentials, trims discretionary gradually toward a savings floor', () => {
    // Spending uses all 3000, so reaching the 15% floor (450) needs a 450 cut.
    // One step asks for at most 25% of flexible wants (425), so savings is 425
    // this time. The old blanket 30%-of-income cap cut 800 and left 350 unused.
    expect(budget.needs.amount).toBe(1300);
    expect(budget.wants.amount).toBe(1275);
    expect(budget.savings.amount).toBe(425);
  });

  it('produces a feasible plan that stays inside income', () => {
    const total = budget.needs.amount + budget.wants.amount + budget.savings.amount;
    expect(total).toBeLessThanOrEqual(3000);
    expect(budget.advice).toMatch(/first step/);
  });

  it('keeps per-category breakdown grounded in actual spend (proportional trim)', () => {
    // 425 trimmed across 1700 of flexible wants; Entertainment 800 -> 600
    const ent = budget.wants.breakdown.find((b) => b.category === 'Entertainment');
    expect(ent?.amount).toBeCloseTo(800 - 425 * (800 / 1700), 2);
  });

  it('explains it was built from real history', () => {
    expect(budget.advice).toMatch(/Built from 2 months/);
  });

  it('caps observed savings at the cash available after essentials', () => {
    const a = auditSpending([
      { amount: -1000, category: 'Housing', created_at: '2026-04-01' },
      { amount: -1000, category: 'Housing', created_at: '2026-05-31' },
      { amount: -2000, category: 'Savings', created_at: '2026-04-02' },
      { amount: -2000, category: 'Savings', created_at: '2026-05-30' },
    ], { monthlyIncome: 2000 });
    const b = buildBudgetFromAudit(a);
    expect(b.savings.amount).toBe(1000);
    expect(b.needs.amount + b.wants.amount + b.savings.amount).toBeLessThanOrEqual(2000);
  });

  it('preserves existing fixed costs missing from tracked spending', () => {
    const a = auditSpending([
      { amount: -300, category: 'Food', created_at: '2026-04-01' },
      { amount: -300, category: 'Food', created_at: '2026-05-31' },
    ], { monthlyIncome: 3000 });
    const b = buildBudgetFromAudit(a, {
      currentBudgets: { Housing: 1200, Bills: 250, Food: 300 },
    });
    const limits = budgetToCategoryLimits(b);
    expect(limits.Housing).toBeGreaterThanOrEqual(1200);
    expect(limits.Bills).toBeGreaterThanOrEqual(250);
  });

  it('protects known bills and deadline-goal contributions', () => {
    const a = auditSpending([
      { amount: -1000, category: 'Housing', created_at: '2026-04-01' },
      { amount: -1000, category: 'Housing', created_at: '2026-05-31' },
      { amount: -300, category: 'Food', created_at: '2026-04-02' },
      { amount: -300, category: 'Food', created_at: '2026-05-30' },
    ], { monthlyIncome: 3000 });
    const b = buildBudgetFromAudit(a, {
      monthlyBillsNeed: 700,
      monthlyGoalsNeed: 600,
    });
    const limits = budgetToCategoryLimits(b);
    expect(limits.Bills).toBeGreaterThanOrEqual(700);
    expect(limits.Savings).toBeGreaterThanOrEqual(600);
    expect(b.needs.amount + b.wants.amount + b.savings.amount).toBeLessThanOrEqual(3000);
  });

  it('does not invent a savings target when income is unknown', () => {
    const a = auditSpending([
      { amount: -300, category: 'Food', created_at: '2026-04-01' },
      { amount: -300, category: 'Food', created_at: '2026-05-31' },
    ]);
    const b = buildBudgetFromAudit(a);
    expect(b.savings.amount).toBe(0);
    expect(b.advice).toMatch(/Add a rough monthly figure for what comes in/);
  });
});

describe('budgetToCategoryLimits', () => {
  it('flattens a budget into per-category monthly limits', () => {
    const audit = auditSpending(TXNS, { monthlyIncome: 3000 });
    const limits = budgetToCategoryLimits(buildBudgetFromAudit(audit));
    expect(limits.Housing).toBeGreaterThan(0);
    expect(limits.Savings).toBe(425);
    // every limit is a finite, non-negative number
    Object.values(limits).forEach((v) => expect(Number.isFinite(v) && v >= 0).toBe(true));
  });

  it('canonicalizes freeform breakdown lines before returning editable limits', () => {
    const limits = budgetToCategoryLimits({
      needs: { amount: 600, percentage: 60, breakdown: [
        { category: 'Food & Drink', amount: 400 },
        { category: 'Debt Payment', amount: 200 },
      ] },
      wants: { amount: 0, percentage: 0, breakdown: [] },
      savings: { amount: 0, percentage: 0, breakdown: [] },
      advice: '',
    });
    expect(limits).toEqual({ Food: 400, Bills: 200 });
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

  it('trims discretionary (wants) by a gradual step, never more than a quarter', () => {
    expect(budget.wants.amount).toBeCloseTo(750, 2);
  });

  it('seeds a real savings floor instead of saving nothing', () => {
    // First step toward 15%: the 250 the gradual trim frees (8% of income).
    expect(budget.savings.amount).toBeGreaterThanOrEqual(Math.round(income * 0.08));
  });

  it('leaves spend headroom (needs + wants below income)', () => {
    expect(budget.needs.amount + budget.wants.amount).toBeLessThan(income);
  });

  it('keeps essentials roughly intact (needs not gutted)', () => {
    // Essentials were 2000/mo and fit under income, so they should be preserved.
    expect(budget.needs.amount).toBeGreaterThanOrEqual(1900);
  });
});


test('excluded purchases and refunds cannot train the budget, and foreign linked money is not mixed in', () => {
    const audit = auditSpending([
        { amount: -100, category: 'Food', merchant: 'Market', created_at: '2026-05-01' },
        { amount: -900, category: 'Food', created_at: '2026-05-02', exclude_from_budget: true },
        { amount: 100, category: 'Food', merchant: 'Market', description: 'Refund', created_at: '2026-05-03', exclude_from_budget: true },
        { amount: -500, category: 'Food', created_at: '2026-05-04', bank_account_id: 'eur', currency_code: 'EUR' },
        { amount: Infinity, category: 'Food', description: 'Refund', created_at: '2026-05-05' },
    ], { currencyCode: 'GBP' });
    expect(audit.totalMonthlySpend).toBe(100);
    expect(audit.transactionCount).toBe(1);
});

test('advice states the real savings figure and never claims the cuts were routed to savings', () => {
    const budget = buildBudgetFromAudit(auditSpending(TXNS, { monthlyIncome: 3000 }), { currencySymbol: '£' });
    expect(budget.advice).toContain('To save £425 a month');
    expect(budget.advice).not.toContain('routed it to savings');
});

test('advice reveals the funding gap when dated goals do not fit after essentials', () => {
    const audit = auditFromCategoryAverages([{ category: 'Housing', monthly_average: 900 }], { income: 1000 });
    const budget = buildBudgetFromAudit(audit, { monthlyGoalsNeed: 200, currencySymbol: '£' });
    expect(budget.savings.amount).toBe(100);
    expect(budget.advice).toContain('goals need £100 a month more');
});


test('a rent obligation protects Housing without duplicating the same rent in Bills', () => {
    const floors = budgetObligationFloors([{ name: 'Rent', amount: 1000 }, { name: 'Phone', amount: 50 }]);
    const audit = auditFromCategoryAverages([
        { category: 'Housing', monthly_average: 1000 }, { category: 'Bills', monthly_average: 50 },
    ], { income: 2000 });
    const limits = budgetToCategoryLimits(buildBudgetFromAudit(audit, { monthlyObligationFloors: floors }));
    expect(limits.Housing).toBe(1000);
    expect(limits.Bills).toBe(50);
});
