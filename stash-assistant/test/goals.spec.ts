import { describe, expect, it } from 'vitest';
import { activateGoal, addToGoal, proposeGoal, weeksUntil } from '../src/engine/goals';
import { planWeek } from '../src/engine/budget';
import type { Goal, IncomeStream, Obligation } from '../src/types';

function income(weeklyEstimate: number): IncomeStream {
  return {
    id: 'inc', key: 'ACME', label: 'Salary', kind: 'salary', cadence: 'monthly', pattern: 'fixed',
    typicalAmount: weeklyEstimate * 4, weeklyEstimate, txnIds: [], confidence: 0.95, status: 'confirmed', counted: true, reasons: [],
  };
}
function ob(weeklyEquivalent: number): Obligation {
  return {
    id: 'o', key: 'RENT', label: 'Rent', kind: 'housing', category: 'Housing', cadence: 'monthly', amount: weeklyEquivalent * 4,
    weeklyEquivalent, txnIds: [], confidence: 0.95, status: 'confirmed', counted: true, reasons: [],
  };
}
const sam = { incomes: [income(49385)], obligations: [ob(23884)], goals: [] as Goal[], usualWeek: 30000 };
const today = '2026-11-09'; // Monday

describe('weeksUntil', () => {
  // Production readiness (R4-5): was "rounds up to whole weeks". The count is now the Sunday reviews before the date (what the scheduler
  // really saves), so a Tuesday date after a Sunday gains no extra week: 2 Mar 2027 is 16 (was 17), 17 Nov is 1 (was 2).
  it('counts the Sunday reviews before the date, at least 1', () => {
    expect(weeksUntil(today, '2027-03-01')).toBe(16); // exactly 112 days: 16 Sundays, 15 Nov to 28 Feb
    expect(weeksUntil(today, '2027-03-02')).toBe(16);
    expect(weeksUntil(today, '2026-11-10')).toBe(1);
    expect(weeksUntil(today, '2026-11-16')).toBe(1);
    expect(weeksUntil(today, '2026-11-17')).toBe(1);
    expect(weeksUntil(today, '2026-11-23')).toBe(2);
    expect(weeksUntil(today, today)).toBe(1);
    expect(weeksUntil(today, '2026-11-01')).toBe(1); // in the past
  });

  it('counts calendar days across the clock change', () => {
    expect(weeksUntil('2026-10-19', '2026-11-02')).toBe(2);
  });
});

describe('proposeGoal', () => {
  it('£400 by 1 Mar 2027 from Mon 9 Nov 2026 is £25 a week over 16 weeks', () => {
    const p = proposeGoal({ ...sam, name: 'Holiday', target: 40000, targetDate: '2027-03-01', today });
    expect(p.weeks).toBe(16);
    expect(p.weeklyContribution).toBe(2500);
    expect(p.suggested).toBe(false);
    expect(p.targetDate).toBe('2027-03-01');
    expect(p.budgetBefore).toBe(23000);
    expect(p.budgetAfter).toBe(20500);
    expect(p.tooTight).toBe(false);
    expect(p.laterDate).toBeUndefined();
    expect(p.laterWeekly).toBeUndefined();
  });

  it('rounds the weekly amount up to the pound and accounts for what is already saved', () => {
    const p = proposeGoal({ ...sam, name: 'Bike', target: 50000, saved: 10000, targetDate: '2027-03-01', today });
    expect(p.weeklyContribution).toBe(2500); // 40000 / 16
    const q = proposeGoal({ ...sam, name: 'Bike', target: 40100, targetDate: '2027-03-01', today });
    expect(q.weeklyContribution).toBe(2600); // 2506 -> 2600
  });

  it('no date: suggests 10% of the budget (min £1) and how long it takes', () => {
    const p = proposeGoal({ ...sam, name: 'Laptop', target: 80000, today });
    expect(p.suggested).toBe(true);
    expect(p.weeklyContribution).toBe(2300); // 10% of 23000
    expect(p.weeks).toBe(35); // ceil(80000 / 2300) = 34.8
    expect(p.targetDate).toBeUndefined();
    expect(p.budgetAfter).toBe(20700); // 23032 - 2300 = 20732 -> 20700
  });

  it('no date: 10% rounds up to the pound and has a £1 floor', () => {
    const p = proposeGoal({ ...sam, incomes: [income(26000)], name: 'X', target: 10000, today });
    // budget: 26000 - 23884 - 1300 = 816 -> 800 ; 10% = 80 -> ceil 100
    expect(p.budgetBefore).toBe(800);
    expect(p.weeklyContribution).toBe(100);
    expect(p.weeks).toBe(100);
    const q = proposeGoal({ ...sam, name: 'X', target: 1234, today });
    expect(q.weeklyContribution).toBe(2300);
    expect(q.weeks).toBe(1);
  });

  it('budgetBefore includes existing active goals only', () => {
    const goals: Goal[] = [
      { id: 'a', name: 'A', target: 1, saved: 0, weeklyContribution: 2000, status: 'active', createdAt: '' },
      { id: 'b', name: 'B', target: 1, saved: 0, weeklyContribution: 9000, status: 'paused', createdAt: '' },
    ];
    const p = proposeGoal({ ...sam, goals, name: 'Holiday', target: 40000, targetDate: '2027-03-01', today });
    expect(p.budgetBefore).toBe(21000);
    expect(p.budgetAfter).toBe(18500);
  });

  it('budgetAfter agrees with planWeek once the goal is active', () => {
    const p = proposeGoal({ ...sam, name: 'Holiday', target: 40000, targetDate: '2027-03-01', today });
    const goal = activateGoal(p, 'g1', '2026-11-09T09:00:00.000Z');
    const plan = planWeek({ incomes: sam.incomes, obligations: sam.obligations, goals: [goal], today, usualWeek: sam.usualWeek });
    expect(plan.budget).toBe(p.budgetAfter);
  });

  it('too tight: budget after the goal under 50% of usual, offers a later date and weekly amount', () => {
    const p = proposeGoal({ ...sam, usualWeek: 40000, name: 'Holiday', target: 40000, targetDate: '2027-03-01', today });
    // budgetAfter 20500 >= 20000: not tight at 40000
    expect(p.tooTight).toBe(false);
    const t = proposeGoal({ ...sam, usualWeek: 44000, name: 'Holiday', target: 40000, targetDate: '2027-03-01', today });
    // 20500 < 22000
    expect(t.tooTight).toBe(true);
    expect(t.laterDate).toBeDefined();
    expect(t.laterWeekly).toBeDefined();
    expect(t.laterWeekly as number).toBeLessThan(t.weeklyContribution);
    // later date is whole weeks beyond the requested date
    expect(t.laterDate as string > '2027-03-01').toBe(true);
    // the later amount keeps budgetAfter >= 50% of usual: 23032 - w >= 22000 -> w <= 1032 -> floor to 1000 budget
    const check = proposeGoal({ ...sam, usualWeek: 44000, name: 'Holiday', target: 40000, targetDate: t.laterDate, today });
    expect(check.weeklyContribution).toBe(t.laterWeekly);
    expect(check.tooTight).toBe(false);
    // and it is the earliest such date: one week sooner is still too tight
    const sooner = proposeGoal({ ...sam, usualWeek: 44000, name: 'Holiday', target: 40000, targetDate: '2027-03-01', today });
    expect(sooner.tooTight).toBe(true);
  });

  it('too tight with no later date inside five years', () => {
    // budget before goal is already under 50% of usual, and any contribution keeps it there
    const p = proposeGoal({ ...sam, usualWeek: 100000, name: 'Holiday', target: 4000000, targetDate: '2027-03-01', today });
    expect(p.tooTight).toBe(true);
    expect(p.laterDate).toBeUndefined();
    expect(p.laterWeekly).toBeUndefined();
  });

  it('usualWeek 0 is never too tight', () => {
    const p = proposeGoal({ ...sam, usualWeek: 0, name: 'Holiday', target: 4000000, targetDate: '2027-03-01', today });
    expect(p.tooTight).toBe(false);
  });

  it('a goal already fully saved asks for nothing', () => {
    const p = proposeGoal({ ...sam, name: 'Done', target: 10000, saved: 10000, targetDate: '2027-03-01', today });
    expect(p.weeklyContribution).toBe(0);
    expect(p.budgetAfter).toBe(p.budgetBefore);
  });
});

describe('activateGoal', () => {
  it('turns a proposal into an active goal', () => {
    const p = proposeGoal({ ...sam, name: 'Holiday', target: 40000, targetDate: '2027-03-01', today });
    expect(activateGoal(p, 'g1', '2026-11-09T09:00:00.000Z')).toEqual({
      id: 'g1', name: 'Holiday', target: 40000, saved: 0, targetDate: '2027-03-01',
      weeklyContribution: 2500, status: 'active', createdAt: '2026-11-09T09:00:00.000Z',
    });
  });
  it('hardening C2 (MON-7): a target already saved in full is done, never active', () => {
    const p = proposeGoal({ ...sam, name: 'Car', target: 500000, saved: 600000, today });
    expect(activateGoal(p, 'g3', '2026-11-09T09:00:00.000Z').status).toBe('done');
  });
  it('has no targetDate when the proposal had none', () => {
    const p = proposeGoal({ ...sam, name: 'Laptop', target: 80000, today });
    expect('targetDate' in activateGoal(p, 'g2', '2026-11-09T09:00:00.000Z')).toBe(false);
  });
});

describe('addToGoal', () => {
  const g: Goal = { id: 'g1', name: 'Holiday', target: 40000, saved: 5000, weeklyContribution: 2500, status: 'active', createdAt: '' };
  it('adds the amount and stays active under target', () => {
    const r = addToGoal(g, 2500);
    expect(r.saved).toBe(7500);
    expect(r.status).toBe('active');
    expect(g.saved).toBe(5000); // no mutation
  });
  it('is done when saved reaches or passes the target', () => {
    expect(addToGoal(g, 35000).status).toBe('done');
    expect(addToGoal(g, 40000).saved).toBe(45000);
    expect(addToGoal(g, 40000).status).toBe('done');
  });
  it('keeps a paused goal paused while under target', () => {
    expect(addToGoal({ ...g, status: 'paused' }, 100).status).toBe('paused');
  });
});
