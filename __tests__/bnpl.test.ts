/**
 * __tests__/bnpl.test.ts
 *
 * Unit tests for lib/bnpl.ts (Feature H-B).
 * Pure functions — no mocks needed.
 */

import {
  isBnplDueSoon,
  formatBnplBadge,
  installmentAmount,
  planTotal,
  resolveBnplTotal,
  bnplExtraOverSimpleSum,
  bnplProgress,
  bnplCountLabel,
  advanceCycle,
  applyBnplPayment,
  catchUpBnpl,
} from '../lib/bnpl';

describe('isBnplDueSoon', () => {
  const NOW = '2026-06-23';

  it('returns true when due date is today (0 days away)', () => {
    expect(isBnplDueSoon('2026-06-23', NOW)).toBe(true);
  });

  it('returns true when due date is 7 days away (within default window)', () => {
    expect(isBnplDueSoon('2026-06-30', NOW)).toBe(true);
  });

  it('returns true when due date is 3 days away', () => {
    expect(isBnplDueSoon('2026-06-26', NOW)).toBe(true);
  });

  it('returns false when due date is 8 days away (outside default window)', () => {
    expect(isBnplDueSoon('2026-07-01', NOW)).toBe(false);
  });

  it('returns false when due date is in the past (overdue)', () => {
    expect(isBnplDueSoon('2026-06-20', NOW)).toBe(false);
  });

  it('respects custom days window', () => {
    expect(isBnplDueSoon('2026-06-30', NOW, 14)).toBe(true);
    expect(isBnplDueSoon('2026-07-08', NOW, 14)).toBe(false);
  });

  it('returns true for exact boundary at custom days window', () => {
    expect(isBnplDueSoon('2026-07-07', NOW, 14)).toBe(true);
  });
});

describe('formatBnplBadge', () => {
  it('formats with provider name', () => {
    expect(formatBnplBadge('Klarna')).toBe('BNPL · Klarna');
  });

  it('formats with another provider name', () => {
    expect(formatBnplBadge('Clearpay')).toBe('BNPL · Clearpay');
  });

  it('returns just BNPL when provider is empty string', () => {
    expect(formatBnplBadge('')).toBe('BNPL');
  });

  it('returns just BNPL when provider is null', () => {
    expect(formatBnplBadge(null)).toBe('BNPL');
  });

  it('returns just BNPL when provider is undefined', () => {
    expect(formatBnplBadge(undefined)).toBe('BNPL');
  });

  it('trims whitespace from provider', () => {
    expect(formatBnplBadge('  Klarna  ')).toBe('BNPL · Klarna');
  });
});

// ─── Installment plans ────────────────────────────────────────────────────────

describe('installmentAmount / planTotal', () => {
  it('splits a total evenly over the installment count (2dp)', () => {
    expect(installmentAmount(100, 4)).toBe(25);
    expect(installmentAmount(100, 3)).toBe(33.33);
  });
  it('guards a zero/negative count', () => {
    expect(installmentAmount(100, 0)).toBe(0);
    expect(installmentAmount(100, -2)).toBe(0);
  });
  it('planTotal multiplies per-installment by count', () => {
    expect(planTotal(25, 4)).toBe(100);
    expect(planTotal(0, 4)).toBe(0);
  });
  it('rounds to 3dp (baisa) for OMR instead of truncating to 2dp', () => {
    expect(installmentAmount(100, 3, 'OMR')).toBe(33.333);
    expect(planTotal(33.333, 3, 'OMR')).toBe(99.999);
  });
});

describe('resolveBnplTotal', () => {
  it('uses the plain per×count sum when no override is given', () => {
    expect(resolveBnplTotal(55, 4)).toBe(220);
    expect(resolveBnplTotal(55, 4, null)).toBe(220);
  });
  it('honors a positive override (interest-bearing total)', () => {
    expect(resolveBnplTotal(50, 4, 220)).toBe(220); // £200 cash → £220 with interest
  });
  it('rounds the override to 2dp', () => {
    expect(resolveBnplTotal(18.34, 12, 220.084)).toBe(220.08);
  });
  it('falls back to the sum for blank/NaN/zero/negative overrides', () => {
    expect(resolveBnplTotal(55, 4, NaN)).toBe(220);
    expect(resolveBnplTotal(55, 4, 0)).toBe(220);
    expect(resolveBnplTotal(55, 4, -10)).toBe(220);
  });
  it('rounds an OMR override to 3dp (baisa) instead of truncating', () => {
    expect(resolveBnplTotal(18.333, 12, 220.0834, 'OMR')).toBe(220.083);
  });
});

describe('bnplExtraOverSimpleSum', () => {
  it('reports the interest/fees above the bare installment sum', () => {
    expect(bnplExtraOverSimpleSum(50, 4, 220)).toBe(20); // £220 total vs £200 of installments
  });
  it('reports 0 when the total matches the sum', () => {
    expect(bnplExtraOverSimpleSum(55, 4, 220)).toBe(0);
  });
  it('never goes negative when the total is below the sum', () => {
    expect(bnplExtraOverSimpleSum(55, 4, 200)).toBe(0);
  });
  it('rounds an OMR result to 3dp (baisa) instead of truncating', () => {
    expect(bnplExtraOverSimpleSum(33.333, 3, 105.5, 'OMR')).toBe(5.501);
  });
});

describe('bnplProgress', () => {
  it('derives counts and amounts for a part-paid plan', () => {
    const p = bnplProgress({ paid: 1, count: 4, perInstallment: 25 });
    expect(p.paidCount).toBe(1);
    expect(p.remainingCount).toBe(3);
    expect(p.paidAmount).toBe(25);
    expect(p.totalAmount).toBe(100);
    expect(p.remainingAmount).toBe(75);
    expect(p.fraction).toBeCloseTo(0.25);
    expect(p.isComplete).toBe(false);
  });
  it('prefers a stored total over the derived one', () => {
    const p = bnplProgress({ paid: 0, count: 3, perInstallment: 33.33, total: 100 });
    expect(p.totalAmount).toBe(100);
  });
  it('rounds OMR amounts to 3dp (baisa) instead of truncating', () => {
    const p = bnplProgress({ paid: 1, count: 3, perInstallment: 33.333, currencyCode: 'OMR' });
    expect(p.totalAmount).toBe(99.999);
    expect(p.paidAmount).toBe(33.333);
    expect(p.remainingAmount).toBe(66.666);
  });
  it('flags completion and clamps paid to count', () => {
    const p = bnplProgress({ paid: 9, count: 4, perInstallment: 25 });
    expect(p.paidCount).toBe(4);
    expect(p.remainingCount).toBe(0);
    expect(p.isComplete).toBe(true);
  });
});

describe('bnplCountLabel', () => {
  it('renders "k of n paid", clamped', () => {
    expect(bnplCountLabel(1, 4)).toBe('1 of 4 paid');
    expect(bnplCountLabel(9, 4)).toBe('4 of 4 paid');
  });
});

describe('advanceCycle', () => {
  it('advances weekly/biweekly by 7/14 days', () => {
    expect(advanceCycle('2026-06-01T00:00:00.000Z', 'weekly', 1).slice(0, 10)).toBe('2026-06-08');
    expect(advanceCycle('2026-06-01T00:00:00.000Z', 'biweekly', 1).slice(0, 10)).toBe('2026-06-15');
  });
  it('advances monthly to the same day next month', () => {
    expect(advanceCycle('2026-06-05T00:00:00.000Z', 'monthly', 5).slice(0, 10)).toBe('2026-07-05');
  });
});

describe('applyBnplPayment (manual "Mark paid")', () => {
  const base = { count: 4, nextDueISO: '2026-06-05T00:00:00.000Z', cycle: 'monthly' as const, billingDay: 5 };
  it('increments paid and advances the due date when not yet complete', () => {
    const r = applyBnplPayment({ ...base, paid: 1 });
    expect(r.paid).toBe(2);
    expect(r.isActive).toBe(true);
    expect(r.isComplete).toBe(false);
    expect(r.nextBillingISO.slice(0, 10)).toBe('2026-07-05');
  });
  it('completes (isActive=false) on the final installment', () => {
    const r = applyBnplPayment({ ...base, paid: 3 });
    expect(r.paid).toBe(4);
    expect(r.isComplete).toBe(true);
    expect(r.isActive).toBe(false);
  });
});

describe('catchUpBnpl (auto by date)', () => {
  const plan = { count: 4, nextDueISO: '2026-06-05T00:00:00.000Z', cycle: 'monthly' as const, billingDay: 5 };
  it('counts every due date that has already passed', () => {
    // Two monthly due dates (Jun 5, Jul 5) have passed by mid-July.
    const r = catchUpBnpl({ ...plan, paid: 0 }, '2026-07-20');
    expect(r.installmentsBilled).toBe(2);
    expect(r.paid).toBe(2);
    expect(r.isComplete).toBe(false);
    expect(r.nextBillingISO.slice(0, 10)).toBe('2026-08-05');
  });
  it('does nothing when the next installment is still in the future', () => {
    const r = catchUpBnpl({ ...plan, paid: 1, nextDueISO: '2026-09-05T00:00:00.000Z' }, '2026-07-20');
    expect(r.installmentsBilled).toBe(0);
    expect(r.paid).toBe(1);
  });
  it('completes and never overshoots the installment count', () => {
    const r = catchUpBnpl({ ...plan, paid: 3 }, '2030-01-01');
    expect(r.paid).toBe(4);
    expect(r.isComplete).toBe(true);
    expect(r.isActive).toBe(false);
  });
});
