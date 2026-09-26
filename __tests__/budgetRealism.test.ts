/**
 * __tests__/budgetRealism.test.ts
 *
 * The suggested budget must be one a person can actually live on
 * (user report 2026-09-26). From one real month (Aug 2026, £800 income):
 * Food 108.37, Transport 40.88, Shopping 37.87, Entertainment 23.47,
 * Subscriptions 154.18, Other 143.20, with £132.40/mo of tracked
 * subscriptions. The old engine capped every "want" at 30% of income and
 * cut each one by a third, which put Subscriptions (£103) below the bills
 * already signed up for and left £291 of income assigned to nothing.
 */

import { auditFromCategoryAverages, buildBudgetFromAudit, committedMonthlyByCategory } from '../lib/spendingAudit';

const AUGUST = [
  { category: 'Food', monthly_average: 108.37 },
  { category: 'Transport', monthly_average: 40.88 },
  { category: 'Shopping', monthly_average: 37.87 },
  { category: 'Entertainment', monthly_average: 23.47 },
  { category: 'Subscriptions', monthly_average: 154.18 },
  { category: 'Other', monthly_average: 143.2 },
];
const line = (b: ReturnType<typeof buildBudgetFromAudit>, category: string) =>
  [...b.needs.breakdown, ...b.wants.breakdown, ...b.savings.breakdown].find(l => l.category === category)?.amount ?? 0;

describe('a budget grounded in how the person actually lives', () => {
  const audit = auditFromCategoryAverages(AUGUST, { income: 800, monthsCovered: 1 });
  const budget = buildBudgetFromAudit(audit, {
    currencySymbol: '£', currencyCode: 'GBP',
    committedMonthly: { Subscriptions: 132.4 },
  });

  it('does not cut spending that already fits with savings to spare', () => {
    expect(line(budget, 'Shopping')).toBeCloseTo(37.87, 2);
    expect(line(budget, 'Other')).toBeCloseTo(143.2, 2);
    expect(budget.needs.amount + budget.wants.amount).toBeCloseTo(507.97, 2);
    expect(budget.savings.amount).toBe(120);
  });

  it('never budgets subscriptions below the ones already signed up for', () => {
    expect(line(budget, 'Subscriptions')).toBeGreaterThanOrEqual(132.4);
  });

  it('says what is left over instead of hiding it', () => {
    // 800 − 507.97 − 120 = 172.03
    expect(budget.advice).toMatch(/£172/);
  });
});

describe('when a cut is needed it is gradual and spares commitments', () => {
  // £1,000 in; essentials 500; wants 600 (of which 150 is signed-up subscriptions).
  const audit = auditFromCategoryAverages([
    { category: 'Housing', monthly_average: 400 },
    { category: 'Food', monthly_average: 100 },
    { category: 'Shopping', monthly_average: 250 },
    { category: 'Entertainment', monthly_average: 200 },
    { category: 'Subscriptions', monthly_average: 150 },
  ], { income: 1000, monthsCovered: 3 });
  const budget = buildBudgetFromAudit(audit, { currencySymbol: '£', committedMonthly: { Subscriptions: 150 } });

  it('keeps committed subscriptions whole and trims only flexible spending', () => {
    expect(line(budget, 'Subscriptions')).toBe(150);
    // Needs 500 + wants 600 = 1,100 > 1,000: at least £100 must go, and the
    // 15% savings target asks for £150 more. Flexible wants are 450, so a
    // gradual step cuts at most 25% of them (£112.50) unless income forces more.
    const flexibleAfter = line(budget, 'Shopping') + line(budget, 'Entertainment');
    expect(flexibleAfter).toBeCloseTo(450 - 112.5, 2);
    expect(line(budget, 'Shopping')).toBeCloseTo(250 * 0.75, 2);
  });

  it('saves what the gradual step frees and never plans beyond income', () => {
    const total = budget.needs.amount + budget.wants.amount + budget.savings.amount;
    expect(total).toBeLessThanOrEqual(1000);
    expect(budget.savings.amount).toBeCloseTo(12.5, 2);
  });

  it('names the biggest change', () => {
    expect(budget.advice).toMatch(/Shopping/);
  });
});

describe('spending beyond income is cut as far as it has to be', () => {
  const audit = auditFromCategoryAverages([
    { category: 'Housing', monthly_average: 700 },
    { category: 'Shopping', monthly_average: 500 },
  ], { income: 1000, monthsCovered: 3 });
  const budget = buildBudgetFromAudit(audit, { currencySymbol: '£' });
  it('fits the plan inside income even past the gradual limit', () => {
    expect(budget.needs.amount + budget.wants.amount).toBeLessThanOrEqual(1000);
    expect(line(budget, 'Shopping')).toBeLessThanOrEqual(300);
  });
});

describe('committedMonthlyByCategory', () => {
  it('sums active home-currency subscriptions per category as a monthly amount', () => {
    expect(committedMonthlyByCategory([
      { amount: 9, cycle: 'monthly', category: 'Subscriptions' },
      { amount: 120, cycle: 'yearly', category: 'Subscriptions' },
      { amount: 10, cycle: 'weekly', category: 'Bills' },
      { amount: 50, cycle: 'monthly', category: 'Subscriptions', is_active: false },
      { amount: 5, cycle: 'monthly', category: 'Subscriptions', is_sample: true },
      { amount: 20, cycle: 'monthly', category: 'Subscriptions', currency_code: 'USD' },
      { amount: 30, cycle: 'monthly', category: null, is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 3 },
      { amount: 25, cycle: 'monthly', category: null, is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 1 },
    ], 'GBP')).toEqual({ Subscriptions: 9 + 10 + 25, Bills: 43.3 });
  });
});

describe('the dashboard rebalance keeps signed-up subscriptions whole', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildRestructureProposal } = require('../lib/budgetRestructure');
  const baselines = [
    { category: 'Food', mean_monthly: 108.37, sample_count: 3 },
    { category: 'Shopping', mean_monthly: 300, sample_count: 3 },
    { category: 'Subscriptions', mean_monthly: 154.18, sample_count: 3 },
  ];
  it('never proposes Subscriptions below what is tracked, even when savings needs a cut', () => {
    const p = buildRestructureProposal({
      baselines,
      currentBudgets: { Food: 100, Shopping: 100, Subscriptions: 50 },
      monthlyIncome: 600,
      monthlyBillsNeed: 0,
      monthlyGoalsNeed: 0,
      committedMonthly: { Subscriptions: 132.4 },
      currencySymbol: '£',
      currencyCode: 'GBP',
    });
    expect(p.proposedLimits.Subscriptions).toBeGreaterThanOrEqual(132.4);
  });
});

describe('promises are funded in full, only the generic 15% is gradual', () => {
  it('cuts as far as a goal deadline needs', () => {
    const audit = auditFromCategoryAverages([
      { category: 'Housing', monthly_average: 1000 },
      { category: 'Shopping', monthly_average: 900 },
    ], { income: 2000, monthsCovered: 3 });
    const b = buildBudgetFromAudit(audit, { monthlyGoalsNeed: 400 });
    expect(b.savings.amount).toBe(400);
    expect(line(b, 'Shopping')).toBe(600);
  });

  it('keeps a savings line the person set, rather than spending it', () => {
    const audit = auditFromCategoryAverages([
      { category: 'Housing', monthly_average: 1500 },
      { category: 'Shopping', monthly_average: 3000 },
    ], { income: 4000, monthsCovered: 3 });
    const b = buildBudgetFromAudit(audit, { currentBudgets: { Housing: 1500, Shopping: 1900, Savings: 600 } });
    expect(b.savings.amount).toBe(600);
    expect(line(b, 'Shopping')).toBe(1900);
  });
});

describe('advice says what actually happened', () => {
  it('does not promise savings when the cut only makes spending fit income', () => {
    const b = buildBudgetFromAudit(auditFromCategoryAverages([
      { category: 'Housing', monthly_average: 700 },
      { category: 'Shopping', monthly_average: 500 },
    ], { income: 1000, monthsCovered: 3 }), { currencySymbol: '£' });
    expect(b.advice).not.toMatch(/To save £0/);
    expect(b.advice).toMatch(/more than what's left after essentials/);
  });

  it('flags commitments beyond income for a manual review', () => {
    const b = buildBudgetFromAudit(auditFromCategoryAverages([
      { category: 'Housing', monthly_average: 900 },
      { category: 'Subscriptions', monthly_average: 50 },
    ], { income: 1000, monthsCovered: 3 }), { currencySymbol: '£', committedMonthly: { Subscriptions: 200 } });
    expect(b.needs.amount + b.wants.amount).toBeGreaterThan(1000);
    expect(b.advice).toMatch(/manual review/);
  });

  it('absorbs a rounding penny instead of calling it a shortfall', () => {
    const b = buildBudgetFromAudit(auditFromCategoryAverages([
      { category: 'Housing', monthly_average: 333.335 },
      { category: 'Shopping', monthly_average: 900 },
    ], { income: 1000, monthsCovered: 3 }), { currencySymbol: '£' });
    expect(b.needs.amount + b.wants.amount + b.savings.amount).toBeLessThanOrEqual(1000);
    expect(b.advice).not.toMatch(/manual review/);
  });
});

describe('committed floors follow where the spending lands', () => {
  it('uses the transaction category mapper and never floors Savings', () => {
    const out = committedMonthlyByCategory([
      { amount: 10, cycle: 'monthly', category: 'Savings' },
      { amount: 12, cycle: 'monthly', category: 'subscriptions' },
    ], 'GBP');
    expect(out.Savings).toBeUndefined();
    expect(out.Subscriptions).toBe(12);
  });
});
