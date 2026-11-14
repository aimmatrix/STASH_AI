// Weekly budget (PLAN.md section 2, "The week"). Pure: today is always passed in.
import { diffDays, weekEndOf, weekStartOf } from '../clock';
import { floorToPound } from '../money';
import type { Goal, IncomeStream, IsoDay, Obligation, Pence, WeekPlan } from '../types';
import { occurrencesBetween } from './week';

/** The core sums. Callers pass the already-selected goals total (active goals only). */
export function weeklyBudgetFigures(i: {
  incomes: IncomeStream[]; obligations: Obligation[]; goalsWeekly: Pence;
}): { incomeWeekly: Pence; obligationsWeekly: Pence; buffer: Pence; budget: Pence; shortfall: boolean } {
  let incomeWeekly = 0;
  for (const s of i.incomes) if (s.counted) incomeWeekly += s.weeklyEstimate;
  let obligationsWeekly = 0;
  for (const o of i.obligations) if (o.counted) obligationsWeekly += o.weeklyEquivalent;
  const buffer = Math.round(incomeWeekly * 0.05);
  const budget = Math.max(0, floorToPound(incomeWeekly - obligationsWeekly - i.goalsWeekly - buffer));
  const shortfall = obligationsWeekly + i.goalsWeekly > incomeWeekly;
  return { incomeWeekly, obligationsWeekly, buffer, budget: shortfall ? 0 : budget, shortfall };
}

/** Sum of weekly contributions of active goals. */
export function activeGoalsWeekly(goals: Goal[]): Pence {
  let total = 0;
  for (const g of goals) if (g.status === 'active') total += g.weeklyContribution;
  return total;
}

export function planWeek(i: {
  incomes: IncomeStream[]; obligations: Obligation[]; goals: Goal[];
  today: IsoDay;
  joinedOn?: IsoDay;
  usualWeek: Pence;
}): WeekPlan {
  const weekStart = weekStartOf(i.today);
  const weekEnd = weekEndOf(i.today);
  const goalsWeekly = activeGoalsWeekly(i.goals);
  const f = weeklyBudgetFigures({ incomes: i.incomes, obligations: i.obligations, goalsWeekly });

  const prorated = i.joinedOn !== undefined && i.joinedOn > weekStart && i.joinedOn <= weekEnd;
  const countFrom = prorated ? (i.joinedOn as IsoDay) : weekStart;
  const available = prorated
    ? floorToPound((f.budget * (diffDays(countFrom, weekEnd) + 1)) / 7)
    : f.budget;

  const notCounted: WeekPlan['notCounted'] = [];
  for (const s of i.incomes) {
    if (!s.counted && s.status !== 'excluded') {
      notCounted.push({ label: s.label, amount: s.typicalAmount, why: s.reasons[0] ?? 'not sure what it is yet' });
    }
  }
  // Orchestrator decision: notCounted is money IN we left out (the welcome's
  // "I haven't counted the £200 from J SMITH yet" line). Uncertain bill-like
  // outgoings are counted (set aside); a stopped payment that isn't counted is
  // raised by its missing_payment question instead of this line.

  const billsThisWeek: WeekPlan['billsThisWeek'] = [];
  for (const o of i.obligations) {
    if (!o.counted) continue;
    for (const due of occurrencesBetween(o, weekStart, weekEnd)) {
      billsThisWeek.push({ label: o.label, amount: o.amount, due });
    }
  }
  billsThisWeek.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.label.localeCompare(b.label)));

  return {
    weekStart, weekEnd,
    incomeWeekly: f.incomeWeekly,
    obligationsWeekly: f.obligationsWeekly,
    goalsWeekly,
    buffer: f.buffer,
    budget: f.budget,
    available,
    prorated,
    countFrom,
    notCounted,
    billsThisWeek,
    tight: i.usualWeek > 0 && f.budget < 0.6 * i.usualWeek,
    shortfall: f.shortfall,
  };
}
