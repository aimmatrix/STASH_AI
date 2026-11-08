import { describe, expect, it } from 'vitest';
import { dayState, spentBetween, tomorrowDaily } from '../src/engine/day';
import type { Txn, TxnType, WeekPlan } from '../src/types';

function plan(p: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0,
    buffer: 2469, budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09',
    notCounted: [], billsThisWeek: [], tight: false, shortfall: false, ...p,
  };
}
let n = 0;
function txn(date: string, pounds: number, type: TxnType = 'card', extra: Partial<Txn> = {}): Txn {
  return { id: `t${++n}`, date, amount: -Math.round(pounds * 100), description: 'SHOP', type, ...extra };
}
const none: ReadonlySet<string> = new Set();

describe('spentBetween', () => {
  it('sums discretionary spend inclusive of both ends', () => {
    const txns = [txn('2026-11-08', 5), txn('2026-11-09', 10), txn('2026-11-11', 20), txn('2026-11-12', 40)];
    expect(spentBetween(txns, none, '2026-11-09', '2026-11-11')).toBe(3000);
    expect(spentBetween(txns, none, '2026-11-11', '2026-11-11')).toBe(2000);
  });
  it('an empty range is 0', () => {
    expect(spentBetween([txn('2026-11-10', 10)], none, '2026-11-11', '2026-11-10')).toBe(0);
  });
  it('counts cash_manual, ignores money in, obligation payments, own transfers and savings', () => {
    const bill = txn('2026-11-10', 100, 'direct_debit', { id: 'bill' });
    const txns = [
      txn('2026-11-10', 12, 'cash_manual'),
      txn('2026-11-10', 8, 'card'),
      bill,
      txn('2026-11-10', 300, 'transfer_own'),
      txn('2026-11-10', 50, 'card', { category: 'Savings' }),
      { id: 'in', date: '2026-11-10', amount: 5000, description: 'REFUND', type: 'refund' as TxnType },
    ];
    expect(spentBetween(txns, new Set(['bill']), '2026-11-10', '2026-11-10')).toBe(2000);
  });
});

describe('dayState', () => {
  it('worked example: £230 Monday full week, £47 spent -> over by £15, £183 left, £30 from tomorrow', () => {
    const p = plan();
    const day = dayState({ plan: p, txns: [txn('2026-11-09', 47)], obligationTxnIds: none, today: '2026-11-09' });
    expect(day.allowanceToday).toBe(3200);
    expect(day.spentToday).toBe(4700);
    expect(day.spentToday - day.allowanceToday).toBe(1500);
    expect(day.spentBeforeToday).toBe(0);
    expect(day.overToday).toBe(true);
    expect(day.overWeek).toBe(false);
    expect(day.remainingWeek).toBe(18300);
    expect(day.daysLeftIncludingToday).toBe(7);
    expect(tomorrowDaily(p, day)).toEqual({ amount: 3000, days: 6 });
  });

  it('allowance is set from spend before today, not moved by today', () => {
    const p = plan();
    const txns = [txn('2026-11-09', 47)];
    const mon = dayState({ plan: p, txns: [], obligationTxnIds: none, today: '2026-11-09' });
    const monAfter = dayState({ plan: p, txns, obligationTxnIds: none, today: '2026-11-09' });
    expect(monAfter.allowanceToday).toBe(mon.allowanceToday);
    // Tuesday: (23000 - 4700) / 6 = 3050 -> 3000
    const tue = dayState({ plan: p, txns, obligationTxnIds: none, today: '2026-11-10' });
    expect(tue.allowanceToday).toBe(3000);
    expect(tue.spentBeforeToday).toBe(4700);
    expect(tue.daysLeftIncludingToday).toBe(6);
    expect(tue.overToday).toBe(false);
  });

  it('under the allowance is not over', () => {
    const day = dayState({ plan: plan(), txns: [txn('2026-11-09', 32)], obligationTxnIds: none, today: '2026-11-09' });
    expect(day.overToday).toBe(false);
  });

  it('remainingWeek goes negative and overWeek flips', () => {
    const txns = [txn('2026-11-09', 250), txn('2026-11-10', 100)];
    const day = dayState({ plan: plan(), txns, obligationTxnIds: none, today: '2026-11-10' });
    expect(day.remainingWeek).toBe(-12000);
    expect(day.overWeek).toBe(true);
    expect(day.allowanceToday).toBe(0); // never negative
    expect(day.overToday).toBe(true);
    expect(tomorrowDaily(plan(), day)).toEqual({ amount: 0, days: 5 });
  });

  it('cash_manual counts; obligation payments and own transfers do not', () => {
    const rent = txn('2026-11-09', 850, 'standing_order', { id: 'rent' });
    const txns = [txn('2026-11-09', 12, 'cash_manual'), rent, txn('2026-11-09', 500, 'transfer_own')];
    const day = dayState({ plan: plan(), txns, obligationTxnIds: new Set(['rent']), today: '2026-11-09' });
    expect(day.spentToday).toBe(1200);
  });

  it('ignores spending outside this week', () => {
    const txns = [txn('2026-11-08', 99), txn('2026-11-16', 99)];
    const day = dayState({ plan: plan(), txns, obligationTxnIds: none, today: '2026-11-10' });
    expect(day.spentBeforeToday).toBe(0);
    expect(day.spentToday).toBe(0);
  });

  it('prorated week: Mon/Tue spend before the join day is ignored', () => {
    const p = plan({ prorated: true, countFrom: '2026-11-11', available: 16400 });
    const txns = [txn('2026-11-09', 60), txn('2026-11-10', 70), txn('2026-11-11', 20)];
    const wed = dayState({ plan: p, txns, obligationTxnIds: none, today: '2026-11-11' });
    expect(wed.spentBeforeToday).toBe(0);
    expect(wed.spentToday).toBe(2000);
    expect(wed.daysLeftIncludingToday).toBe(5);
    expect(wed.allowanceToday).toBe(3200); // 16400 / 5 = 3280
    expect(wed.remainingWeek).toBe(14400);
    const thu = dayState({ plan: p, txns, obligationTxnIds: none, today: '2026-11-12' });
    expect(thu.spentBeforeToday).toBe(2000);
    expect(thu.allowanceToday).toBe(3600); // (16400 - 2000) / 4
  });

  it('last day of the week: one day left, tomorrowDaily is null', () => {
    const p = plan();
    const day = dayState({ plan: p, txns: [txn('2026-11-15', 10)], obligationTxnIds: none, today: '2026-11-15' });
    expect(day.daysLeftIncludingToday).toBe(1);
    expect(tomorrowDaily(p, day)).toBeNull();
  });

  it('keeps 7 days in the DST week (Mon 19 Oct to Sun 25 Oct 2026, clocks go back Sun 25 Oct)', () => {
    const p = plan({ weekStart: '2026-10-19', weekEnd: '2026-10-25', countFrom: '2026-10-19' });
    const mon = dayState({ plan: p, txns: [], obligationTxnIds: none, today: '2026-10-19' });
    expect(mon.daysLeftIncludingToday).toBe(7);
    expect(mon.allowanceToday).toBe(3200);
    const sat = dayState({ plan: p, txns: [], obligationTxnIds: none, today: '2026-10-24' });
    expect(sat.daysLeftIncludingToday).toBe(2);
    const sun = dayState({ plan: p, txns: [txn('2026-10-25', 5)], obligationTxnIds: none, today: '2026-10-25' });
    expect(sun.daysLeftIncludingToday).toBe(1);
    expect(tomorrowDaily(p, sun)).toBeNull();
    // The next week starts Monday 26 Oct with 7 full days too.
    const next = plan({ weekStart: '2026-10-26', weekEnd: '2026-11-01', countFrom: '2026-10-26' });
    expect(dayState({ plan: next, txns: [], obligationTxnIds: none, today: '2026-10-26' }).daysLeftIncludingToday).toBe(7);
    // A spend on the clock-change Sunday lands on Sunday, not Monday.
    const sunSpend = dayState({ plan: next, txns: [txn('2026-10-25', 40)], obligationTxnIds: none, today: '2026-10-26' });
    expect(sunSpend.spentBeforeToday).toBe(0);
  });

  it('a zero budget week gives a zero allowance', () => {
    const day = dayState({ plan: plan({ budget: 0, available: 0, shortfall: true }), txns: [], obligationTxnIds: none, today: '2026-11-09' });
    expect(day.allowanceToday).toBe(0);
    expect(day.overToday).toBe(false);
  });
});

describe('tomorrowDaily', () => {
  it('splits what is left over the remaining days, floored to the pound', () => {
    const p = plan();
    const day = dayState({ plan: p, txns: [txn('2026-11-09', 20), txn('2026-11-10', 20)], obligationTxnIds: none, today: '2026-11-10' });
    // left 19000 over 5 days = 3800
    expect(tomorrowDaily(p, day)).toEqual({ amount: 3800, days: 5 });
  });
});
