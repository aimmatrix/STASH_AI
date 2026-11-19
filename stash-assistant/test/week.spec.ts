import { describe, expect, it } from 'vitest';
import { occurrencesBetween, weekReview } from '../src/engine/week';
import type { Goal, Txn, TxnType, WeekPlan } from '../src/types';

describe('occurrencesBetween', () => {
  it('weekly: steps 7 days forwards and backwards from nextDue', () => {
    const o = { cadence: 'weekly' as const, nextDue: '2026-11-11' };
    expect(occurrencesBetween(o, '2026-10-26', '2026-11-15')).toEqual(['2026-10-28', '2026-11-04', '2026-11-11']);
    expect(occurrencesBetween(o, '2026-11-12', '2026-11-18')).toEqual(['2026-11-18']);
    expect(occurrencesBetween(o, '2026-11-12', '2026-11-17')).toEqual([]);
  });

  it('weekly: exactly one per Mon-Sun week', () => {
    const o = { cadence: 'weekly' as const, nextDue: '2026-11-11' };
    for (const start of ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16']) {
      const end = new Date(Date.parse(start) + 6 * 86_400_000).toISOString().slice(0, 10);
      expect(occurrencesBetween(o, start, end)).toHaveLength(1);
    }
  });

  it('fortnightly: 14 days, back and forward', () => {
    const o = { cadence: 'fortnightly' as const, nextDue: '2026-11-13' };
    expect(occurrencesBetween(o, '2026-11-01', '2026-11-30')).toEqual(['2026-11-13', '2026-11-27']);
    expect(occurrencesBetween(o, '2026-10-01', '2026-10-31')).toEqual(['2026-10-02', '2026-10-16', '2026-10-30']);
    expect(occurrencesBetween(o, '2026-11-16', '2026-11-22')).toEqual([]);
  });

  it('four_weekly: 28 days, across the clock change', () => {
    const o = { cadence: 'four_weekly' as const, nextDue: '2026-11-20' };
    expect(occurrencesBetween(o, '2026-10-01', '2026-10-31')).toEqual(['2026-10-23']);
    expect(occurrencesBetween(o, '2026-11-01', '2027-01-31')).toEqual(['2026-11-20', '2026-12-18', '2027-01-15']);
  });

  it('monthly: keeps the day of month, from dayOfMonth or nextDue', () => {
    expect(occurrencesBetween({ cadence: 'monthly', nextDue: '2026-11-05', dayOfMonth: 5 }, '2026-12-01', '2027-02-28'))
      .toEqual(['2026-12-05', '2027-01-05', '2027-02-05']);
    expect(occurrencesBetween({ cadence: 'monthly', nextDue: '2026-11-05' }, '2026-09-01', '2026-09-30')).toEqual(['2026-09-05']);
  });

  it('monthly: day 31 clamps to the 30th in a 30-day month', () => {
    const o = { cadence: 'monthly' as const, nextDue: '2026-10-31', dayOfMonth: 31 };
    expect(occurrencesBetween(o, '2026-11-01', '2026-11-30')).toEqual(['2026-11-30']);
    expect(occurrencesBetween(o, '2026-11-23', '2026-11-29')).toEqual([]);
    expect(occurrencesBetween(o, '2026-11-30', '2026-12-31')).toEqual(['2026-11-30', '2026-12-31']);
  });

  it('monthly: February clamps to 28, or 29 in a leap year; nextDue day is used when dayOfMonth is missing', () => {
    expect(occurrencesBetween({ cadence: 'monthly', nextDue: '2026-10-31' }, '2027-02-01', '2027-02-28')).toEqual(['2027-02-28']);
    expect(occurrencesBetween({ cadence: 'monthly', nextDue: '2027-10-31', dayOfMonth: 31 }, '2028-02-01', '2028-02-29')).toEqual(['2028-02-29']);
  });

  it('monthly: due Sat 31 Oct 2026 falls in the week of Mon 26 Oct, not the week before', () => {
    const o = { cadence: 'monthly' as const, nextDue: '2026-10-31', dayOfMonth: 31 };
    expect(occurrencesBetween(o, '2026-10-26', '2026-11-01')).toEqual(['2026-10-31']);
    expect(occurrencesBetween(o, '2026-10-19', '2026-10-25')).toEqual([]);
  });

  it('monthly: crosses year boundaries both ways', () => {
    const o = { cadence: 'monthly' as const, nextDue: '2026-12-15' };
    expect(occurrencesBetween(o, '2027-01-10', '2027-01-20')).toEqual(['2027-01-15']);
    expect(occurrencesBetween(o, '2025-12-10', '2025-12-20')).toEqual(['2025-12-15']);
  });

  it('monthly without nextDue uses dayOfMonth every month', () => {
    expect(occurrencesBetween({ cadence: 'monthly', dayOfMonth: 15 }, '2026-11-01', '2026-12-31')).toEqual(['2026-11-15', '2026-12-15']);
    expect(occurrencesBetween({ cadence: 'monthly' }, '2026-11-01', '2026-12-31')).toEqual([]);
    expect(occurrencesBetween({ cadence: 'weekly' }, '2026-11-01', '2026-12-31')).toEqual([]);
  });

  it('quarterly: +3 months from nextDue, back and forward, only the right weeks', () => {
    const o = { cadence: 'quarterly' as const, nextDue: '2026-12-01', dayOfMonth: 1 };
    expect(occurrencesBetween(o, '2027-03-01', '2027-03-07')).toEqual(['2027-03-01']);
    expect(occurrencesBetween(o, '2027-01-01', '2027-02-28')).toEqual([]);
    expect(occurrencesBetween(o, '2026-09-01', '2026-09-07')).toEqual(['2026-09-01']);
    expect(occurrencesBetween(o, '2026-11-09', '2026-11-15')).toEqual([]);
    expect(occurrencesBetween({ cadence: 'quarterly', dayOfMonth: 1 }, '2026-11-01', '2027-03-01')).toEqual([]);
  });

  it('quarterly: clamps a 31st anchor (Nov 30 +3 months stays on the grid)', () => {
    const o = { cadence: 'quarterly' as const, nextDue: '2026-08-31', dayOfMonth: 31 };
    expect(occurrencesBetween(o, '2026-11-01', '2027-02-28')).toEqual(['2026-11-30', '2027-02-28']);
  });

  it('yearly: +12 months, back and forward', () => {
    const o = { cadence: 'yearly' as const, nextDue: '2027-05-10' };
    expect(occurrencesBetween(o, '2026-05-01', '2026-05-31')).toEqual(['2026-05-10']);
    expect(occurrencesBetween(o, '2026-06-01', '2027-04-30')).toEqual([]);
    expect(occurrencesBetween(o, '2027-05-10', '2028-05-10')).toEqual(['2027-05-10', '2028-05-10']);
  });

  it('termly and irregular: nextDue only, when in range', () => {
    expect(occurrencesBetween({ cadence: 'termly', nextDue: '2026-11-12' }, '2026-11-09', '2026-11-15')).toEqual(['2026-11-12']);
    expect(occurrencesBetween({ cadence: 'termly', nextDue: '2026-11-12' }, '2026-11-16', '2026-11-22')).toEqual([]);
    expect(occurrencesBetween({ cadence: 'irregular', nextDue: '2026-11-12' }, '2026-11-09', '2026-11-15')).toEqual(['2026-11-12']);
    expect(occurrencesBetween({ cadence: 'irregular' }, '2026-11-09', '2026-11-15')).toEqual([]);
  });

  it('includes both ends and handles an inverted range', () => {
    const o = { cadence: 'weekly' as const, nextDue: '2026-11-09' };
    expect(occurrencesBetween(o, '2026-11-09', '2026-11-16')).toEqual(['2026-11-09', '2026-11-16']);
    expect(occurrencesBetween(o, '2026-11-16', '2026-11-09')).toEqual([]);
  });
});

function plan(p: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0,
    buffer: 2469, budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09',
    notCounted: [], billsThisWeek: [], tight: false, shortfall: false, ...p,
  };
}
const nextPlan = plan({
  weekStart: '2026-11-16', weekEnd: '2026-11-22', countFrom: '2026-11-16',
  billsThisWeek: [{ label: 'Rent', amount: 85000, due: '2026-11-17' }],
});
let n = 0;
function txn(date: string, pounds: number, category: Txn['category'], type: TxnType = 'card', extra: Partial<Txn> = {}): Txn {
  return { id: `t${++n}`, date, amount: -Math.round(pounds * 100), description: 'X', type, category, ...extra };
}
const holiday: Goal = { id: 'g1', name: 'Holiday', target: 40000, saved: 5000, weeklyContribution: 2500, status: 'active', createdAt: '2026-11-01T09:00:00.000Z' };
const none: ReadonlySet<string> = new Set();
const base = { plan: plan(), obligationTxnIds: none, usualByCategory: { Food: 6400, Transport: 3100 }, priorStreak: 1, nextPlan, goals: [holiday] };

describe('weekReview', () => {
  it('under budget: spent, left, streak, top category vs usual, bills, leftover offer', () => {
    const txns = [txn('2026-11-09', 40, 'Food'), txn('2026-11-11', 34, 'Food'), txn('2026-11-12', 20, 'Transport'), txn('2026-11-14', 104, 'Shopping')];
    const r = weekReview({ ...base, txns });
    expect(r.spent).toBe(19800);
    expect(r.budget).toBe(23000);
    expect(r.left).toBe(3200);
    expect(r.underBudget).toBe(true);
    expect(r.streak).toBe(2);
    expect(r.topCategory).toEqual({ category: 'Shopping', spent: 10400, usual: 0, diff: 10400 });
    expect(r.next).toBe(nextPlan);
    expect(r.billsNextWeek).toEqual([{ label: 'Rent', amount: 85000, due: '2026-11-17' }]);
    expect(r.goalProgress).toEqual([{ goalId: 'g1', name: 'Holiday', saved: 5000, target: 40000 }]);
    expect(r.leftoverOffer).toEqual({ amount: 3200, goalId: 'g1', goalName: 'Holiday' });
    expect(r.weekStart).toBe('2026-11-09');
    expect(r.weekEnd).toBe('2026-11-15');
  });

  it('top category diff against usual (Food £74 vs £64 usual = £10 more)', () => {
    const r = weekReview({ ...base, txns: [txn('2026-11-09', 40, 'Food'), txn('2026-11-11', 34, 'Food'), txn('2026-11-12', 20, 'Transport')] });
    expect(r.topCategory).toEqual({ category: 'Food', spent: 7400, usual: 6400, diff: 1000 });
  });

  it('diff is negative when below usual; uncategorised spend counts as Other', () => {
    const r = weekReview({ ...base, txns: [txn('2026-11-09', 30, 'Food')] });
    expect(r.topCategory?.diff).toBe(-3400);
    const o = weekReview({ ...base, txns: [txn('2026-11-09', 30, undefined)] });
    expect(o.topCategory).toEqual({ category: 'Other', spent: 3000, usual: 0, diff: 3000 });
  });

  it('no spending: no top category, full budget left, streak grows', () => {
    const r = weekReview({ ...base, txns: [] });
    expect(r.topCategory).toBeUndefined();
    expect(r.spent).toBe(0);
    expect(r.left).toBe(23000);
    expect(r.streak).toBe(2);
    expect(r.leftoverOffer?.amount).toBe(23000);
  });

  it('over budget: negative left, streak resets, no leftover offer', () => {
    const r = weekReview({ ...base, txns: [txn('2026-11-10', 250, 'Shopping')] });
    expect(r.spent).toBe(25000);
    expect(r.left).toBe(-2000);
    expect(r.underBudget).toBe(false);
    expect(r.streak).toBe(0);
    expect(r.leftoverOffer).toBeUndefined();
  });

  it('exactly on budget counts as under', () => {
    const r = weekReview({ ...base, txns: [txn('2026-11-10', 230, 'Shopping')] });
    expect(r.underBudget).toBe(true);
    expect(r.left).toBe(0);
    expect(r.leftoverOffer).toBeUndefined();
  });

  it('leftover offer is floored to the pound, needs >= £1, and an active goal', () => {
    const r = weekReview({ ...base, txns: [txn('2026-11-10', 197.5, 'Food')] });
    expect(r.left).toBe(3250);
    expect(r.leftoverOffer?.amount).toBe(3200);
    expect(weekReview({ ...base, txns: [txn('2026-11-10', 229.5, 'Food')] }).leftoverOffer).toBeUndefined(); // 50p left
    expect(weekReview({ ...base, txns: [], goals: [] }).leftoverOffer).toBeUndefined();
    expect(weekReview({ ...base, txns: [], goals: [{ ...holiday, status: 'paused' }] }).leftoverOffer).toBeUndefined();
  });

  it('offers the first active goal and lists only active goals in progress', () => {
    const goals: Goal[] = [
      { ...holiday, id: 'p', name: 'Pending', status: 'pending_confirm' },
      { ...holiday, id: 'a', name: 'Laptop' },
      { ...holiday, id: 'b', name: 'Bike' },
      { ...holiday, id: 'd', name: 'Done', status: 'done' },
    ];
    const r = weekReview({ ...base, txns: [], goals });
    expect(r.goalProgress.map(g => g.name)).toEqual(['Laptop', 'Bike']);
    expect(r.leftoverOffer?.goalName).toBe('Laptop');
  });

  it('ignores obligation payments, own transfers, money in, savings and other weeks', () => {
    const txns = [
      txn('2026-11-09', 850, 'Housing', 'standing_order', { id: 'rent' }),
      txn('2026-11-10', 100, undefined, 'transfer_own'),
      txn('2026-11-10', 50, 'Savings'),
      { id: 'in', date: '2026-11-10', amount: 9000, description: 'PAY', type: 'bacs' as TxnType },
      txn('2026-11-08', 77, 'Food'),
      txn('2026-11-16', 77, 'Food'),
      txn('2026-11-12', 12, 'Food', 'cash_manual'),
    ];
    const r = weekReview({ ...base, txns, obligationTxnIds: new Set(['rent']) });
    expect(r.spent).toBe(1200);
  });

  it('prorated week: counts from the join day only, against the prorated amount', () => {
    const p = plan({ prorated: true, countFrom: '2026-11-11', available: 16400 });
    const r = weekReview({ ...base, plan: p, txns: [txn('2026-11-09', 90, 'Food'), txn('2026-11-12', 40, 'Food')] });
    expect(r.spent).toBe(4000);
    expect(r.budget).toBe(16400);
    expect(r.left).toBe(12400);
  });

  it('streak: priorStreak 0 starts a streak at 1', () => {
    expect(weekReview({ ...base, txns: [], priorStreak: 0 }).streak).toBe(1);
  });

  it('breaks ties between categories deterministically', () => {
    const r = weekReview({ ...base, txns: [txn('2026-11-09', 10, 'Transport'), txn('2026-11-09', 10, 'Food')] });
    expect(r.topCategory?.category).toBe('Food');
  });
});

describe('Merge M3 (MR1b F2): the leftover offer never moves more than the goal still needs', () => {
  const txns = [txn('2026-11-09', 40, 'Food'), txn('2026-11-11', 34, 'Food'), txn('2026-11-12', 20, 'Transport'), txn('2026-11-14', 104, 'Shopping')];
  it('£32 left, £10 of room: the offer is £10', () => {
    const r = weekReview({ ...base, txns, goals: [{ ...holiday, saved: 39000 }] });
    expect(r.left).toBe(3200);
    expect(r.leftoverOffer?.amount).toBe(1000);
  });
  it('£32 left, £10.50 of room: whole pounds, £10', () => {
    expect(weekReview({ ...base, txns, goals: [{ ...holiday, saved: 38950 }] }).leftoverOffer?.amount).toBe(1000);
  });
  it('£0.50 of room: no offer', () => {
    expect(weekReview({ ...base, txns, goals: [{ ...holiday, saved: 39950 }] }).leftoverOffer).toBeUndefined();
  });
  it('plenty of room: unchanged, the whole pounds left', () => {
    expect(weekReview({ ...base, txns }).leftoverOffer?.amount).toBe(3200);
  });
});
