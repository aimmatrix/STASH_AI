import { describe, expect, it } from 'vitest';
import { planWeek, weeklyBudgetFigures } from '../src/engine/budget';
import { occurrencesBetween } from '../src/engine/week';
import { diffDays } from '../src/clock';
import type { Goal, IncomeStream, Obligation } from '../src/types';

function income(p: Partial<IncomeStream> & { weeklyEstimate: number }): IncomeStream {
  return {
    id: 'inc', key: 'ACME', label: 'Salary from ACME LTD', kind: 'salary', cadence: 'monthly', pattern: 'fixed',
    typicalAmount: 214000, txnIds: [], confidence: 0.95, status: 'confirmed', counted: true, reasons: [], ...p,
  };
}
function ob(label: string, weeklyEquivalent: number, p: Partial<Obligation> = {}): Obligation {
  return {
    id: label, key: label.toUpperCase(), label, kind: 'bill', category: 'Bills', cadence: 'monthly',
    amount: weeklyEquivalent * 4, weeklyEquivalent, txnIds: [], confidence: 0.95, status: 'confirmed', counted: true,
    reasons: [], ...p,
  };
}
function goal(weeklyContribution: number, status: Goal['status'] = 'active'): Goal {
  return { id: `g${weeklyContribution}`, name: 'Holiday', target: 100000, saved: 0, weeklyContribution, status, createdAt: '2026-11-01T09:00:00.000Z' };
}

// Sam: PLAN.md section 9 welcome numbers.
const samIncomes = [income({ weeklyEstimate: 49385 })];
const samObligations = [
  ob('Rent', 19615, { kind: 'housing', amount: 85000, dayOfMonth: 1, nextDue: '2026-12-01' }),
  ob('Council tax', 2723, { amount: 11800, dayOfMonth: 5, nextDue: '2026-11-05' }),
  ob('PureGym', 577, { kind: 'subscription', amount: 2500, dayOfMonth: 12, nextDue: '2026-11-12' }),
  ob('Three', 415, { amount: 1800, dayOfMonth: 11, nextDue: '2026-11-11' }),
  ob('Netflix', 300, { kind: 'subscription', amount: 1299, dayOfMonth: 15, nextDue: '2026-11-15' }),
  ob('Apple Music', 254, { kind: 'subscription', amount: 1099, dayOfMonth: 9, nextDue: '2026-11-09' }),
];

describe('weeklyBudgetFigures', () => {
  it("reproduces Sam's welcome numbers", () => {
    const f = weeklyBudgetFigures({ incomes: samIncomes, obligations: samObligations, goalsWeekly: 0 });
    expect(f.incomeWeekly).toBe(49385);
    expect(f.obligationsWeekly).toBe(23884);
    expect(f.buffer).toBe(2469);
    expect(f.budget).toBe(23000);
    expect(f.shortfall).toBe(false);
  });

  it('subtracts goals and floors to the pound', () => {
    const f = weeklyBudgetFigures({ incomes: samIncomes, obligations: samObligations, goalsWeekly: 2500 });
    expect(f.budget).toBe(20500);
  });

  it('only counts counted items', () => {
    const f = weeklyBudgetFigures({
      incomes: [...samIncomes, income({ id: 'js', weeklyEstimate: 4600, counted: false, status: 'needs_answer' })],
      obligations: [...samObligations, ob('Mystery', 5000, { counted: false, status: 'needs_answer' })],
      goalsWeekly: 0,
    });
    expect(f.incomeWeekly).toBe(49385);
    expect(f.obligationsWeekly).toBe(23884);
  });

  it('flags a shortfall and sets budget to 0 without going negative', () => {
    const f = weeklyBudgetFigures({ incomes: [income({ weeklyEstimate: 20000 })], obligations: [ob('Rent', 21000)], goalsWeekly: 0 });
    expect(f.shortfall).toBe(true);
    expect(f.budget).toBe(0);
  });

  it('budget 0 without shortfall when only the buffer pushes it under', () => {
    const f = weeklyBudgetFigures({ incomes: [income({ weeklyEstimate: 20000 })], obligations: [ob('Rent', 19500)], goalsWeekly: 0 });
    expect(f.shortfall).toBe(false);
    expect(f.buffer).toBe(1000);
    expect(f.budget).toBe(0);
  });

  it('goals alone can cause a shortfall', () => {
    const f = weeklyBudgetFigures({ incomes: [income({ weeklyEstimate: 20000 })], obligations: [ob('Rent', 15000)], goalsWeekly: 6000 });
    expect(f.shortfall).toBe(true);
    expect(f.budget).toBe(0);
  });
});

describe('planWeek', () => {
  const base = { incomes: samIncomes, obligations: samObligations, goals: [] as Goal[], usualWeek: 30000 };

  it("builds Sam's full week on a Monday: £230 budget, £32 a day", () => {
    const plan = planWeek({ ...base, today: '2026-11-09' });
    expect(plan.weekStart).toBe('2026-11-09');
    expect(plan.weekEnd).toBe('2026-11-15');
    expect(plan.budget).toBe(23000);
    expect(plan.available).toBe(23000);
    expect(plan.prorated).toBe(false);
    expect(plan.countFrom).toBe('2026-11-09');
    expect(plan.tight).toBe(false);
    expect(plan.shortfall).toBe(false);
    expect(Math.floor(plan.available / 7 / 100) * 100).toBe(3200);
  });

  it('plans the same week from any day inside it', () => {
    expect(planWeek({ ...base, today: '2026-11-13' }).weekStart).toBe('2026-11-09');
    expect(planWeek({ ...base, today: '2026-11-15' }).weekEnd).toBe('2026-11-15');
  });

  it('counts only active goals', () => {
    const plan = planWeek({ ...base, today: '2026-11-09', goals: [goal(2500), goal(900, 'pending_confirm'), goal(700, 'paused'), goal(300, 'done')] });
    expect(plan.goalsWeekly).toBe(2500);
    expect(plan.budget).toBe(20500);
  });

  it('prorates a Wednesday joiner to 5/7 and counts from Wednesday', () => {
    const plan = planWeek({ ...base, today: '2026-11-11', joinedOn: '2026-11-11' });
    expect(plan.prorated).toBe(true);
    expect(plan.countFrom).toBe('2026-11-11');
    expect(plan.budget).toBe(23000);
    expect(plan.available).toBe(16400); // floor(23000 * 5 / 7) = 16428 -> 16400
  });

  it('does not prorate when joined on the Monday, before the week, or after it', () => {
    expect(planWeek({ ...base, today: '2026-11-09', joinedOn: '2026-11-09' }).prorated).toBe(false);
    expect(planWeek({ ...base, today: '2026-11-11', joinedOn: '2026-10-01' }).prorated).toBe(false);
    const p = planWeek({ ...base, today: '2026-11-11', joinedOn: '2026-11-20' });
    expect(p.prorated).toBe(false);
    expect(p.countFrom).toBe('2026-11-09');
  });

  it('prorates a Sunday joiner to 1/7', () => {
    const plan = planWeek({ ...base, today: '2026-11-15', joinedOn: '2026-11-15' });
    expect(plan.available).toBe(3200);
    expect(plan.countFrom).toBe('2026-11-15');
  });

  it('is tight when budget is under 60% of the usual week', () => {
    expect(planWeek({ ...base, today: '2026-11-09', usualWeek: 40000 }).tight).toBe(true); // 23000 < 24000
    expect(planWeek({ ...base, today: '2026-11-09', usualWeek: 38000 }).tight).toBe(false); // 23000 >= 22800
    expect(planWeek({ ...base, today: '2026-11-09', usualWeek: 0 }).tight).toBe(false);
  });

  it('reports a shortfall with budget and available at 0', () => {
    const plan = planWeek({ ...base, today: '2026-11-09', incomes: [income({ weeklyEstimate: 20000 })] });
    expect(plan.shortfall).toBe(true);
    expect(plan.budget).toBe(0);
    expect(plan.available).toBe(0);
  });

  it('lists uncounted incomes and needs_answer obligations, never excluded or confirmed ones', () => {
    const plan = planWeek({
      ...base, today: '2026-11-09',
      incomes: [
        ...samIncomes,
        income({ id: 'js', label: 'J SMITH', typicalAmount: 20000, weeklyEstimate: 4600, counted: false, status: 'needs_answer', reasons: ['person to person'] }),
        income({ id: 'x', label: 'Gift', typicalAmount: 5000, weeklyEstimate: 0, counted: false, status: 'excluded' }),
        income({ id: 'y', label: 'Odd', typicalAmount: 3000, weeklyEstimate: 0, counted: false, status: 'assumed' }),
      ],
      obligations: [
        ...samObligations,
        ob('J SMITH out', 3000, { amount: 65000, counted: false, status: 'needs_answer', reasons: ['monthly payment to a person'] }),
        ob('Old sub', 100, { counted: false, status: 'excluded' }),
      ],
    });
    expect(plan.notCounted).toEqual([
      { label: 'J SMITH', amount: 20000, why: 'person to person' },
      { label: 'Odd', amount: 3000, why: 'not sure what it is yet' },
      { label: 'J SMITH out', amount: 65000, why: 'monthly payment to a person' },
    ]);
  });

  it('lists bills due this week sorted by date, counted only', () => {
    const plan = planWeek({ ...base, today: '2026-11-09', obligations: [...samObligations, ob('Skip', 100, { counted: false, status: 'needs_answer', nextDue: '2026-11-10' })] });
    expect(plan.billsThisWeek).toEqual([
      { label: 'Apple Music', amount: 1099, due: '2026-11-09' },
      { label: 'Three', amount: 1800, due: '2026-11-11' },
      { label: 'PureGym', amount: 2500, due: '2026-11-12' },
      { label: 'Netflix', amount: 1299, due: '2026-11-15' },
    ]);
  });

  it('quarterly rent: sets aside the given weekly equivalent and bills only in the due week', () => {
    const rent = ob('Rent', 12692, { kind: 'housing', cadence: 'quarterly', amount: 165000, dayOfMonth: 1, nextDue: '2026-12-01' });
    const common = { incomes: [income({ weeklyEstimate: 60000 })], obligations: [rent], goals: [] as Goal[], usualWeek: 20000 };
    const quiet = planWeek({ ...common, today: '2026-11-09' });
    expect(quiet.obligationsWeekly).toBe(12692);
    expect(quiet.billsThisWeek).toEqual([]);
    const due = planWeek({ ...common, today: '2026-12-02' });
    expect(due.obligationsWeekly).toBe(12692);
    expect(due.billsThisWeek).toEqual([{ label: 'Rent', amount: 165000, due: '2026-12-01' }]);
    // three months on and three months back it lands in the matching weeks too
    expect(planWeek({ ...common, today: '2027-03-01' }).billsThisWeek).toHaveLength(1);
    expect(planWeek({ ...common, today: '2026-09-01' }).billsThisWeek).toHaveLength(1);
    expect(planWeek({ ...common, today: '2027-01-12' }).billsThisWeek).toHaveLength(0);
    expect(occurrencesBetween(rent, '2026-12-01', '2027-12-31')).toEqual(['2026-12-01', '2027-03-01', '2027-06-01', '2027-09-01', '2027-12-01']);
  });

  it('keeps 7-day weeks across the clock change (Sun 25 Oct 2026)', () => {
    const before = planWeek({ ...base, today: '2026-10-21' });
    expect(before.weekStart).toBe('2026-10-19');
    expect(before.weekEnd).toBe('2026-10-25');
    expect(diffDays(before.weekStart, before.weekEnd)).toBe(6);
    const after = planWeek({ ...base, today: '2026-10-26' });
    expect(after.weekStart).toBe('2026-10-26');
    expect(after.weekEnd).toBe('2026-11-01');
    expect(diffDays(after.weekStart, after.weekEnd)).toBe(6);
    // joining Wednesday of the DST week still leaves exactly 5 of 7 days
    const joined = planWeek({ ...base, today: '2026-10-21', joinedOn: '2026-10-21' });
    expect(joined.available).toBe(16400);
  });

  it('a monthly bill due Sat 31 Oct 2026 appears in the week of 26 Oct', () => {
    const rentLike = ob('Gas', 1000, { amount: 4300, dayOfMonth: 31, nextDue: '2026-10-31' });
    const plan = planWeek({ ...base, today: '2026-10-26', obligations: [rentLike] });
    expect(plan.billsThisWeek).toEqual([{ label: 'Gas', amount: 4300, due: '2026-10-31' }]);
  });
});
