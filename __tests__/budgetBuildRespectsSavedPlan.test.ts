/**
 * __tests__/budgetBuildRespectsSavedPlan.test.ts
 *
 * "Build from spending" must start from the budget the person already set
 * (user report 2026-09-29: a saved ~£500 plan came back as ~£100).
 *
 * Two causes, both covered here with a SYNTHETIC fixture (invented values):
 *  1. Months before logging began counted as £0 months, so every category's
 *     median was 0 and the audit believed the person spent nothing.
 *  2. Build let a lower hand-logged number replace a higher saved limit. Most
 *     spending here is logged by hand, so logging less is not spending less.
 *
 * The policy now: months count from when tracking began (the first tracked
 * month is prorated, and only if >= 10 days of it were observed), one big entry
 * can't set a permanent floor, and Build runs with keepSavedLimits when a plan
 * exists: each line is max(saved, observed), raised to signed-up subscriptions.
 */

import {
  auditSpending,
  buildBudgetFromAudit,
  committedMonthlyByCategory,
  type AuditTransaction,
} from '../lib/spendingAudit';
import { calendarDaysBetween } from '../lib/runway';

const line = (b: ReturnType<typeof buildBudgetFromAudit>, category: string) =>
  [...b.needs.breakdown, ...b.wants.breakdown, ...b.savings.breakdown]
    .filter((l) => l.category === category)
    .reduce((s, l) => s + l.amount, 0);

const spend = (date: string, category: string, amount: number, extra: Partial<AuditTransaction> = {}): AuditTransaction => ({
  amount: -amount,
  category,
  type: 'expense',
  created_at: `${date}T12:00:00Z`,
  ...extra,
});

// Account created 29 May; logging started 14 Aug; "now" is 28 Sep.
const ACCOUNT_CREATED = '2026-05-29T09:00:00Z';
const NOW = '2026-09-28T12:00:00Z';

const FIXTURE: AuditTransaction[] = [
  // Aug 14-31 (18 days observed): 11 entries
  spend('2026-08-14', 'Food', 12),
  spend('2026-08-17', 'Food', 12),
  spend('2026-08-24', 'Food', 12),
  spend('2026-08-15', 'Transport', 8),
  spend('2026-08-26', 'Transport', 8),
  spend('2026-08-18', 'Other', 12),
  spend('2026-08-28', 'Other', 12),
  spend('2026-08-19', 'Shopping', 12),
  spend('2026-08-21', 'Entertainment', 9),
  spend('2026-08-16', 'Subscriptions', 55),
  spend('2026-08-20', 'Bills', 450), // one single big entry, not flagged one-off
  // Sep 1-28: 14 entries
  spend('2026-09-02', 'Food', 11),
  spend('2026-09-06', 'Food', 11),
  spend('2026-09-11', 'Food', 11),
  spend('2026-09-17', 'Food', 11),
  spend('2026-09-24', 'Food', 11),
  spend('2026-09-04', 'Transport', 9),
  spend('2026-09-13', 'Transport', 9),
  spend('2026-09-22', 'Transport', 9),
  spend('2026-09-08', 'Other', 18),
  spend('2026-09-20', 'Other', 18),
  spend('2026-09-15', 'Shopping', 18),
  spend('2026-09-19', 'Entertainment', 14),
  spend('2026-09-03', 'Subscriptions', 55),
  spend('2026-09-16', 'Subscriptions', 55),
];

const SAVED_PLAN = {
  Food: 100, Transport: 40, Other: 90, Shopping: 25, Entertainment: 15,
  Subscriptions: 100, Savings: 110, Bills: 0, Housing: 0, Health: 0,
};
const SAVED_SPENDABLE = 100 + 40 + 90 + 25 + 15 + 100;

const SUBS = [
  ['Streaming A', 15], ['Streaming B', 12], ['Music', 11], ['Cloud storage', 3],
  ['Gym app', 25], ['News', 14], ['Phone add-on', 30], ['Game pass', 20],
].map(([name, amount]) => ({ name, amount: amount as number, cycle: 'monthly', is_active: true }));

const auditOf = () => auditSpending(FIXTURE, {
  monthlyIncome: 800,
  currencySymbol: '£',
  currencyCode: 'GBP',
  analysisStart: ACCOUNT_CREATED,
  analysisEnd: NOW,
});

describe('Build from spending keeps the plan the person saved', () => {
  const committed = committedMonthlyByCategory(SUBS, 'GBP');
  const audit = auditOf();
  const budget = buildBudgetFromAudit(audit, {
    currencySymbol: '£',
    currencyCode: 'GBP',
    currentBudgets: SAVED_PLAN,
    committedMonthly: committed,
    keepSavedLimits: true,
  });

  it('sees real spending instead of an empty audit', () => {
    expect(committed.Subscriptions).toBeCloseTo(130, 5);
    expect(audit.byCategory.length).toBeGreaterThan(0);
    const food = audit.byCategory.find((c) => c.category === 'Food');
    expect(food).toBeDefined();
    expect(food!.monthlyAvg).toBeGreaterThan(40);
    expect(food!.monthlyAvg).toBeLessThan(90);
  });

  it('only counts the months actually tracked', () => {
    // Aug (prorated first month) + Sep (projected): not May/Jun/Jul.
    expect(audit.monthsCovered).toBe(2);
    expect(audit.usedPartialMonth).toBe(true);
    expect(audit.confidence).toBe('medium');
  });

  it('never plans less spending than the saved plan', () => {
    const spendable = budget.needs.amount + budget.wants.amount
      - line(budget, 'Bills') - line(budget, 'Housing') - line(budget, 'Health');
    expect(spendable).toBeGreaterThanOrEqual(SAVED_SPENDABLE - 0.01);
  });

  it('keeps every saved line', () => {
    for (const category of ['Food', 'Transport', 'Other', 'Shopping', 'Entertainment', 'Subscriptions']) {
      expect(line(budget, category)).toBeGreaterThanOrEqual((SAVED_PLAN as Record<string, number>)[category] - 0.01);
    }
  });

  it('raises Subscriptions to the ones signed up for and keeps Savings', () => {
    expect(line(budget, 'Subscriptions')).toBeGreaterThanOrEqual(130 - 0.01);
    expect(budget.savings.amount).toBeGreaterThanOrEqual(110);
  });

  it('does not turn one big Bills entry into a permanent floor', () => {
    expect(line(budget, 'Bills')).toBeLessThan(200);
  });

  it('fits inside income', () => {
    expect(budget.needs.amount + budget.wants.amount + budget.savings.amount).toBeLessThanOrEqual(800);
  });

  it('says what changed against the saved plan, in plain words', () => {
    expect(budget.advice).toMatch(/Subscriptions goes up from £100 to £130 to cover the subscriptions you're signed up for\./);
    expect(budget.advice.split(/(?<=\.)\s/).length).toBeLessThanOrEqual(4);
  });

  it('says the limits were kept when nothing needed to change', () => {
    const untouched = buildBudgetFromAudit(audit, {
      currencySymbol: '£',
      currencyCode: 'GBP',
      currentBudgets: { ...SAVED_PLAN, Subscriptions: 140, Other: 200 },
      committedMonthly: committed,
      keepSavedLimits: true,
    });
    expect(untouched.advice).toMatch(/Kept the limits you set\./);
  });

  it('without keepSavedLimits the same audit would shrink lines (the old Build behaviour)', () => {
    const old = buildBudgetFromAudit(audit, {
      currencySymbol: '£', currencyCode: 'GBP', currentBudgets: SAVED_PLAN, committedMonthly: committed,
    });
    expect(line(old, 'Other')).toBeLessThan(SAVED_PLAN.Other);
  });
});

describe('months before logging began are not months of spending nothing', () => {
  it('does not let empty months zero the median', () => {
    // Nothing logged May-Jul; three full months logged Aug-Oct at £90
    // (tracking begins on 1 Aug, so Aug is a complete month).
    const rows: AuditTransaction[] = [];
    for (const month of ['08', '09', '10']) {
      for (let i = 0; i < 8; i++) rows.push(spend(`2026-${month}-${String(1 + i * 3).padStart(2, '0')}`, 'Food', 11.25));
    }
    const a = auditSpending(rows, {
      monthlyIncome: 2000,
      analysisStart: '2026-05-10T00:00:00Z',
      analysisEnd: '2026-11-15T12:00:00Z',
    });
    const food = a.byCategory.find((c) => c.category === 'Food');
    expect(food?.monthlyAvg).toBeCloseTo(90, 5);
    expect(a.monthsCovered).toBe(3);
    expect(a.confidence).toBe('high');
  });

  it('still counts months after logging began in which nothing was logged', () => {
    // 1 Aug to 30 Sep logged, Oct empty: Oct is a real zero sample.
    const rows = [
      spend('2026-08-01', 'Food', 100),
      spend('2026-09-05', 'Food', 100),
      spend('2026-09-06', 'Food', 100),
    ];
    const a = auditSpending(rows, {
      monthlyIncome: 2000,
      analysisStart: '2026-05-01T00:00:00Z',
      analysisEnd: '2026-11-05T12:00:00Z',
    });
    // Aug 100, Sep 200, Oct 0 -> median 100.
    expect(a.byCategory.find((c) => c.category === 'Food')?.monthlyAvg).toBeCloseTo(100, 5);
    expect(a.monthsCovered).toBe(3);
  });
});

describe('the first tracked month', () => {
  const base = { monthlyIncome: 2000, analysisStart: '2026-01-01T00:00:00Z', analysisEnd: '2026-03-20T12:00:00Z' };

  it('is prorated when tracking began mid-month and at least 10 days were seen', () => {
    // Tracking from 16 Jan (16 of 31 days seen): £160 logged -> 160 * 31/16 = 310.
    // Feb is a full £310 month. Two samples average to 310.
    const rows = [
      spend('2026-01-16', 'Food', 160),
      spend('2026-02-10', 'Food', 310),
    ];
    const a = auditSpending(rows, base);
    expect(a.byCategory.find((c) => c.category === 'Food')?.monthlyAvg).toBeCloseTo(310, 5);
    expect(a.monthsCovered).toBe(2);
  });

  it('is left out when fewer than 10 days of it were observed', () => {
    // Tracking from 25 Jan (7 days seen): the January sample is dropped.
    const rows = [
      spend('2026-01-25', 'Food', 500),
      spend('2026-02-10', 'Food', 200),
    ];
    const a = auditSpending(rows, base);
    expect(a.byCategory.find((c) => c.category === 'Food')?.monthlyAvg).toBeCloseTo(200, 5);
    expect(a.monthsCovered).toBe(1);
  });

  it('caps the scale-up at 2.5x', () => {
    // From 22 Jan: 10 days seen, 31/10 = 3.1 -> capped 2.5. £100 -> 250; Feb 250.
    const rows = [
      spend('2026-01-22', 'Food', 100),
      spend('2026-02-10', 'Food', 250),
    ];
    const a = auditSpending(rows, base);
    expect(a.byCategory.find((c) => c.category === 'Food')?.monthlyAvg).toBeCloseTo(250, 5);
  });
});

describe('a single big entry is not a habit', () => {
  const base = { monthlyIncome: 2000, analysisStart: '2026-01-01T00:00:00Z', analysisEnd: '2026-02-20T12:00:00Z' };
  const small = (i: number) => spend(`2026-01-${String(1 + i * 2).padStart(2, '0')}`, 'Food', 10);

  it('moves one large entry in an under-two-month category into the one-off reserve', () => {
    const rows = [...Array.from({ length: 10 }, (_, i) => small(i)), spend('2026-01-10', 'Bills', 480)];
    const a = auditSpending(rows, base);
    // Only January is a full month: 480 / 12 = 40 a month, not 480.
    expect(a.byCategory.find((c) => c.category === 'Bills')?.monthlyAvg).toBeCloseTo(40, 5);
    expect(a.oneOffMonthlyReserve).toBeCloseTo(40, 5);
  });

  it('keeps a bill that repeats in two months', () => {
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => small(i)),
      spend('2026-01-10', 'Bills', 480),
      spend('2026-02-10', 'Bills', 480),
    ];
    const a = auditSpending(rows, { ...base, analysisEnd: '2026-03-20T12:00:00Z' });
    expect(a.byCategory.find((c) => c.category === 'Bills')?.monthlyAvg).toBeCloseTo(480, 5);
  });

  it('leaves ordinary single entries alone', () => {
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => small(i)),
      spend('2026-01-10', 'Shopping', 25),
    ];
    const a = auditSpending(rows, base);
    expect(a.byCategory.find((c) => c.category === 'Shopping')?.monthlyAvg).toBeCloseTo(25, 5);
  });

  it('leaves a category alone when the big entry is under 80% of it', () => {
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => small(i)),
      spend('2026-01-10', 'Bills', 300),
      spend('2026-01-12', 'Bills', 100),
    ];
    const a = auditSpending(rows, base);
    expect(a.byCategory.find((c) => c.category === 'Bills')?.monthlyAvg).toBeCloseTo(400, 5);
  });
});

// ── Review pass 1 regressions ────────────────────────────────────────────────

describe('a bill that repeats is a habit even when a month is too sparse to project', () => {
  it('keeps a £480 bill paid in Jan and Feb when Feb has too few purchases to project', () => {
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => spend(`2026-01-${String(1 + i * 2).padStart(2, '0')}`, 'Food', 10)),
      spend('2026-01-10', 'Bills', 480),
      spend('2026-02-10', 'Bills', 480), // Feb: 1 entry of Bills + 2 small = well under 12, so not projected
      spend('2026-02-03', 'Food', 10),
      spend('2026-02-05', 'Food', 10),
    ];
    const a = auditSpending(rows, {
      monthlyIncome: 3000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-02-20T12:00:00Z',
    });
    expect(a.usedPartialMonth).toBe(false);
    // Jan is the one sampled month: the bill, not bill / 12.
    expect(a.byCategory.find((c) => c.category === 'Bills')?.monthlyAvg).toBeCloseTo(480, 5);
    expect(a.oneOffMonthlyReserve).toBe(0);
  });
});

describe('a refunded spike leaves no reserve behind', () => {
  const rowsWithRefund = (refund: number): AuditTransaction[] => [
    ...Array.from({ length: 10 }, (_, i) => spend(`2026-01-${String(1 + i * 2).padStart(2, '0')}`, 'Food', 10)),
    spend('2026-01-10', 'Bills', 480, { merchant: 'Landlord' }),
    {
      amount: refund,
      category: 'Bills',
      merchant: 'Landlord',
      description: 'Refund',
      type: 'income',
      created_at: '2026-02-05T12:00:00Z',
    },
  ];
  const opts = { monthlyIncome: 3000, analysisStart: '2026-01-01T00:00:00Z', analysisEnd: '2026-03-10T12:00:00Z' };

  it('drops a fully refunded £480 purchase entirely', () => {
    const a = auditSpending(rowsWithRefund(480), opts);
    expect(a.byCategory.some((c) => c.category === 'Bills')).toBe(false);
    expect(a.oneOffMonthlyReserve).toBe(0);
  });

  it('reserves only the unrefunded part of a partly refunded purchase', () => {
    const a = auditSpending(rowsWithRefund(180), opts);
    // 480 - 180 = 300 unrefunded, over 12 months.
    expect(a.oneOffMonthlyReserve).toBeCloseTo(25, 5);
    expect(a.byCategory.find((c) => c.category === 'Bills')?.monthlyAvg).toBeCloseTo(25, 5);
  });
});

describe('a first month too short to count, with nothing later, is not evidence', () => {
  // Three £100 Food purchases 25-29 Jan (7 days seen), audited 5 Feb with no
  // Feb purchases: no month qualifies. The rejected January must not come back
  // through gross-window averaging.
  const rows = [
    spend('2026-01-25', 'Food', 100),
    spend('2026-01-27', 'Food', 100),
    spend('2026-01-29', 'Food', 100),
  ];
  const audit = auditSpending(rows, {
    monthlyIncome: 2000,
    currencySymbol: '£',
    currencyCode: 'GBP',
    analysisStart: '2026-01-01T00:00:00Z',
    analysisEnd: '2026-02-05T12:00:00Z',
  });

  it('has no Food observation and stays low confidence', () => {
    expect(audit.byCategory.find((c) => c.category === 'Food')).toBeUndefined();
    expect(audit.confidence).toBe('low');
  });

  it('Build keeps the saved £100 Food limit instead of raising it to £150', () => {
    const budget = buildBudgetFromAudit(audit, {
      currencySymbol: '£',
      currencyCode: 'GBP',
      currentBudgets: { Food: 100 },
      keepSavedLimits: true,
    });
    expect(line(budget, 'Food')).toBe(100);
  });
});

// ── Review pass 2: a refund reverses its purchase in the PURCHASE's month ────

describe('a refunded same-merchant purchase does not move the baseline', () => {
  const refundOf = (amount: number, date: string, merchant = 'Bigshop'): AuditTransaction => ({
    amount,
    category: 'Food',
    merchant,
    description: 'Refund',
    type: 'income',
    created_at: `${date}T12:00:00Z`,
  });
  const foodOf = (a: ReturnType<typeof auditSpending>) => a.byCategory.find((c) => c.category === 'Food')?.monthlyAvg;

  // Tracking from 16 Jan (16 of 31 days seen: scaled 31/16), full £310 Feb.
  const prorated: AuditTransaction[] = [
    spend('2026-01-16', 'Food', 160),
    spend('2026-02-10', 'Food', 310),
  ];
  const proratedOpts = { monthlyIncome: 3000, analysisStart: '2026-01-01T00:00:00Z', analysisEnd: '2026-03-20T12:00:00Z' };

  it('(a) purchase in a prorated first month, refund in the next month', () => {
    const base = auditSpending(prorated, proratedOpts);
    expect(foodOf(base)).toBeCloseTo(310, 5);
    const withRefund = auditSpending([
      ...prorated,
      spend('2026-01-20', 'Food', 480, { merchant: 'Bigshop' }),
      refundOf(480, '2026-02-05'),
    ], proratedOpts);
    expect(foodOf(withRefund)).toBeCloseTo(310, 5);
  });

  it('(b) purchase in an excluded first month, refund in the next month', () => {
    // 25 Jan is only 7 days observed, so January is excluded; Feb and Mar are £300.
    const clean: AuditTransaction[] = [
      spend('2026-02-10', 'Food', 300),
      spend('2026-03-10', 'Food', 300),
    ];
    const opts = { monthlyIncome: 3000, analysisStart: '2026-01-01T00:00:00Z', analysisEnd: '2026-04-10T12:00:00Z' };
    const withRefund = auditSpending([
      spend('2026-01-25', 'Food', 500, { merchant: 'Bigshop' }),
      ...clean,
      refundOf(500, '2026-02-05'),
    ], opts);
    // The refund must not eat February's real spending (was £150).
    expect(foodOf(withRefund)).toBeCloseTo(300, 5);
  });

  it('(c) Build output is unchanged by the refunded pair, with keepSavedLimits', () => {
    const buildOpts = {
      currencySymbol: '£',
      currencyCode: 'GBP',
      currentBudgets: { Food: 100, Savings: 100 },
      keepSavedLimits: true,
    };
    const without = buildBudgetFromAudit(auditSpending(prorated, proratedOpts), buildOpts);
    const withPair = buildBudgetFromAudit(auditSpending([
      ...prorated,
      spend('2026-01-20', 'Food', 480, { merchant: 'Bigshop' }),
      refundOf(480, '2026-02-05'),
    ], proratedOpts), buildOpts);
    expect(withPair.needs).toEqual(without.needs);
    expect(withPair.wants).toEqual(without.wants);
    expect(withPair.savings).toEqual(without.savings);
  });

  it('a partial refund reduces the purchase in its own (prorated) month', () => {
    const a = auditSpending([
      ...prorated,
      spend('2026-01-20', 'Food', 480, { merchant: 'Bigshop' }),
      refundOf(200, '2026-02-05'),
    ], proratedOpts);
    // Jan: (160 + 480 - 200) * 31/16 = 852.5; Feb: 310 -> average 581.25.
    expect(foodOf(a)).toBeCloseTo(581.25, 5);
  });

  it('a refund with no earlier purchase from that merchant still nets where it posted', () => {
    const a = auditSpending([
      spend('2026-01-01', 'Food', 200),
      spend('2026-02-10', 'Food', 200),
      refundOf(50, '2026-02-12', 'Someone else'),
    ], proratedOpts);
    // Jan 200, Feb 150 -> 175.
    expect(foodOf(a)).toBeCloseTo(175, 5);
  });
});

// ── Review pass 3 ────────────────────────────────────────────────────────────

describe('once-a-month payments are not scaled up in a partly observed month', () => {
  const avgOf = (a: ReturnType<typeof auditSpending>, category: string) =>
    a.byCategory.find((c) => c.category === category)?.monthlyAvg;

  it('(a) rent on 20 Jan and 20 Feb, tracking from 16 Jan: Housing stays £1,000 and Build keeps it', () => {
    const a = auditSpending([
      spend('2026-01-16', 'Food', 20),
      spend('2026-01-20', 'Housing', 1000, { merchant: 'Landlord' }),
      spend('2026-02-20', 'Housing', 1000, { merchant: 'Landlord' }),
    ], {
      monthlyIncome: 3000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-03-10T12:00:00Z',
    });
    expect(avgOf(a, 'Housing')).toBeCloseTo(1000, 5); // was 1468.75
    const budget = buildBudgetFromAudit(a, {
      currencySymbol: '£', currencyCode: 'GBP', currentBudgets: { Housing: 1000 }, keepSavedLimits: true,
    });
    expect(line(budget, 'Housing')).toBe(1000);
  });

  it('(b) a £90 monthly subscription in a half-tracked first month stays £90', () => {
    const a = auditSpending([
      spend('2026-01-16', 'Food', 20),
      spend('2026-01-20', 'Subscriptions', 90, { merchant: 'Streamer' }),
      spend('2026-02-20', 'Subscriptions', 90, { merchant: 'Streamer' }),
    ], {
      monthlyIncome: 3000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-03-10T12:00:00Z',
    });
    expect(avgOf(a, 'Subscriptions')).toBeCloseTo(90, 5);
  });

  it('(c) the current-month projection does not multiply rent paid on the 1st', () => {
    const rows: AuditTransaction[] = [
      spend('2026-08-01', 'Housing', 1000, { merchant: 'Landlord' }),
      spend('2026-09-01', 'Housing', 1000, { merchant: 'Landlord' }),
    ];
    // 12+ other purchases by 10 Sep so the month is projected.
    for (let i = 0; i < 13; i++) rows.push(spend(`2026-09-0${1 + (i % 9)}`, 'Food', 10));
    const a = auditSpending(rows, {
      monthlyIncome: 3000,
      analysisStart: '2026-08-01T00:00:00Z',
      analysisEnd: '2026-09-10T12:00:00Z',
    });
    expect(a.usedPartialMonth).toBe(true);
    expect(avgOf(a, 'Housing')).toBeCloseTo(1000, 5); // was 1750
  });

  it('(d) variable spending in a partial first month is still scaled', () => {
    // Different merchants (and none), so nothing is recurring: 16 of 31 days seen.
    const a = auditSpending([
      spend('2026-01-16', 'Food', 160, { merchant: 'Shop A' }),
      spend('2026-02-10', 'Food', 310, { merchant: 'Shop B' }),
    ], {
      monthlyIncome: 3000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-03-20T12:00:00Z',
    });
    expect(avgOf(a, 'Food')).toBeCloseTo(310, 5);
  });

  it('weekly shops at one merchant are variable spending and still scale', () => {
    const a = auditSpending([
      spend('2026-01-16', 'Food', 40, { merchant: 'Tesco' }),
      spend('2026-01-23', 'Food', 40, { merchant: 'Tesco' }),
      spend('2026-02-06', 'Food', 40, { merchant: 'Tesco' }),
      spend('2026-02-13', 'Food', 40, { merchant: 'Tesco' }),
    ], {
      monthlyIncome: 3000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-03-20T12:00:00Z',
    });
    // Jan 80 * 31/16 = 155; Feb 80 -> 117.5.
    expect(avgOf(a, 'Food')).toBeCloseTo(117.5, 5);
  });
});

describe('a refund reverses the purchase of the same amount, not the latest one', () => {
  it('£480 Bigshop refund cancels the £480 Jan purchase, not the £310 Feb one', () => {
    const rows: AuditTransaction[] = [
      spend('2026-01-16', 'Food', 160),
      spend('2026-01-20', 'Food', 480, { merchant: 'Bigshop' }),
      spend('2026-02-10', 'Food', 310, { merchant: 'Bigshop' }),
      {
        amount: 480, category: 'Food', merchant: 'Bigshop', description: 'Refund',
        type: 'income', created_at: '2026-02-15T12:00:00Z',
      },
    ];
    const a = auditSpending(rows, {
      monthlyIncome: 3000,
      analysisStart: '2026-01-01T00:00:00Z',
      analysisEnd: '2026-03-20T12:00:00Z',
    });
    // Jan: 160 * 31/16 = 310; Feb: 310 -> 310 (was 455).
    expect(a.byCategory.find((c) => c.category === 'Food')?.monthlyAvg).toBeCloseTo(310, 5);
    const budget = buildBudgetFromAudit(a, {
      currencySymbol: '£', currencyCode: 'GBP', currentBudgets: { Food: 310 }, keepSavedLimits: true,
    });
    expect(line(budget, 'Food')).toBe(310);
  });
});

// ── Edge cases: empty account, a partial plan, the October clock change ─────

const GBP = { currencySymbol: '£', currencyCode: 'GBP' };

/** Civil days between two UTC dates. UTC midnights are exactly 24h apart, so a
 *  23h or 25h local day cannot change the count. Math.ceil of elapsed ms can. */
const civilDaysBetween = (from: Date, to: Date): number => Math.round(
  (Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate())
    - Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) / 86_400_000,
);

describe('a brand-new user with no plan and no data', () => {
  const audit = auditSpending([], {
    analysisStart: '2026-05-01T00:00:00Z',
    analysisEnd: '2026-10-02T12:00:00Z',
  });

  it('has nothing to observe and does not invent a budget', () => {
    expect(audit.hasData).toBe(false);
    expect(audit.byCategory).toEqual([]);
    expect(audit.totalMonthlySpend).toBe(0);
    const budget = buildBudgetFromAudit(audit, GBP);
    expect(budget.needs.breakdown).toEqual([]);
    expect(budget.wants.breakdown).toEqual([]);
    expect(budget.savings.breakdown).toEqual([]);
    expect(budget.needs.amount + budget.wants.amount + budget.savings.amount).toBe(0);
  });

  it('still keeps a saved plan when every month is empty', () => {
    const budget = buildBudgetFromAudit(audit, {
      ...GBP,
      currentBudgets: { Food: 120, Housing: 800, Entertainment: 30, Savings: 100 },
      keepSavedLimits: true,
    });
    expect(line(budget, 'Food')).toBe(120);
    expect(line(budget, 'Housing')).toBe(800);
    expect(line(budget, 'Entertainment')).toBe(30);
    expect(budget.savings.amount).toBeGreaterThanOrEqual(100);
    for (const category of ['Food', 'Housing', 'Entertainment']) {
      expect(line(budget, category)).not.toBe(0);
    }
  });
});

describe('a saved plan with only some months logged', () => {
  // January starts on the 16th (16 of 31 days). February is a full month.
  // Food is logged only in January, Transport only in February, Housing and
  // Entertainment never. Empty months must not wipe a saved line.
  const rows = [
    spend('2026-01-16', 'Food', 80),
    spend('2026-02-10', 'Transport', 40),
  ];
  const saved = { Food: 100, Transport: 50, Housing: 800, Entertainment: 25, Savings: 200 };
  const audit = auditSpending(rows, {
    monthlyIncome: 4000,
    ...GBP,
    analysisStart: '2026-01-01T00:00:00Z',
    analysisEnd: '2026-03-10T12:00:00Z',
  });
  const budget = buildBudgetFromAudit(audit, {
    ...GBP,
    currentBudgets: saved,
    keepSavedLimits: true,
  });

  it('prorates the first month and keeps later empty months as real samples', () => {
    // Jan Food 80 * 31/16 = 155, Feb Food 0 → 77.5. Transport is 0 then 40 → 20.
    expect(audit.monthsCovered).toBe(2);
    expect(audit.byCategory.find((c) => c.category === 'Food')?.monthlyAvg).toBeCloseTo(77.5, 5);
    expect(audit.byCategory.find((c) => c.category === 'Transport')?.monthlyAvg).toBeCloseTo(20, 5);
    expect(audit.byCategory.find((c) => c.category === 'Housing')).toBeUndefined();
    expect(audit.byCategory.find((c) => c.category === 'Entertainment')).toBeUndefined();
  });

  it('never replaces a saved line with zero', () => {
    expect(line(budget, 'Food')).toBe(100);
    expect(line(budget, 'Transport')).toBe(50);
    expect(line(budget, 'Housing')).toBe(800);
    expect(line(budget, 'Entertainment')).toBe(25);
    expect(budget.savings.amount).toBeGreaterThanOrEqual(200);
  });
});

describe('October 2026 clock change does not change the month length', () => {
  // UK clocks go back on Sunday 25 October 2026: that civil day is 25 hours.
  // Ceil of elapsed milliseconds counts October as 32 days. The calendar does not.
  const londonMonthStart = new Date('2026-10-01T00:00:00+01:00');
  const londonMonthEnd = new Date('2026-11-01T00:00:00+00:00');

  it('civil October is 31 days even though the millisecond span ceils to 32', () => {
    // Offsets are in the timestamps, so this does not depend on the host zone.
    // There is no utils/calendarDays.ts; calendar days come from UTC date parts
    // and from calendarDaysBetween, which snaps to local midnights first.
    const elapsedDays = (londonMonthEnd.getTime() - londonMonthStart.getTime()) / 86_400_000;
    expect(elapsedDays).toBeCloseTo(31 + 1 / 24, 5);
    expect(Math.ceil(elapsedDays)).toBe(32);
    expect(civilDaysBetween(
      new Date('2026-10-01T00:00:00Z'),
      new Date('2026-11-01T00:00:00Z'),
    )).toBe(31);
    expect(calendarDaysBetween(new Date(2026, 9, 1), new Date(2026, 10, 1))).toBe(31);
  });

  it('prorates from the 16th using 31 calendar days, including both hours of the change', () => {
    // 16 Oct noon London, then both occurrences of 01:30 on the changeover morning
    // (00:30Z is still BST, 01:30Z is GMT). Both stay in October.
    const rows = [
      spend('2026-10-16', 'Food', 160),
      { ...spend('2026-10-25', 'Food', 10), created_at: '2026-10-25T00:30:00.000Z' },
      { ...spend('2026-10-25', 'Food', 10), created_at: '2026-10-25T01:30:00.000Z' },
      spend('2026-11-10', 'Food', 310),
    ];
    const observedDays = civilDaysBetween(
      new Date('2026-10-16T00:00:00Z'),
      new Date('2026-11-01T00:00:00Z'),
    );
    expect(observedDays).toBe(16);
    const october = (160 + 10 + 10) * (31 / observedDays);
    expect(october).toBeCloseTo(348.75, 5);

    const audit = auditSpending(rows, {
      monthlyIncome: 5000,
      ...GBP,
      analysisStart: '2026-09-01T00:00:00Z',
      analysisEnd: '2026-12-02T12:00:00Z',
    });
    // Sep is before logging. Oct prorated + Nov full. Dec is too thin to project.
    expect(audit.monthsCovered).toBe(2);
    expect(audit.usedPartialMonth).toBe(false);
    expect(audit.byCategory.find((c) => c.category === 'Food')?.monthlyAvg).toBeCloseTo((october + 310) / 2, 5);

    const budget = buildBudgetFromAudit(audit, {
      ...GBP,
      currentBudgets: { Food: 100, Housing: 900, Entertainment: 40, Savings: 150 },
      keepSavedLimits: true,
    });
    expect(line(budget, 'Food')).toBeGreaterThanOrEqual(100);
    expect(line(budget, 'Housing')).toBe(900);
    expect(line(budget, 'Entertainment')).toBe(40);
    expect(line(budget, 'Housing')).not.toBe(0);
    expect(line(budget, 'Entertainment')).not.toBe(0);
  });
});
