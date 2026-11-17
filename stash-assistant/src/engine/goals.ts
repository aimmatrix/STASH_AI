// Goals in chat (PLAN.md section 2, "Goals"). Pure: today is always passed in.
import { addDays, diffDays } from '../clock';
import { ceilToPound, threshold } from '../money';
import type { Goal, GoalProposal, IncomeStream, IsoDay, IsoTime, Obligation, Pence } from '../types';
import { activeGoalsWeekly, weeklyBudgetFigures } from './budget';

const MAX_WEEKS = 260; // 5 years

/** Whole weeks from today to the target date, rounded up, never less than 1. */
export function weeksUntil(today: IsoDay, targetDate: IsoDay): number {
  const days = diffDays(today, targetDate);
  return Math.max(1, Math.ceil(days / 7));
}

export function proposeGoal(i: {
  name: string; target: Pence; saved?: Pence; targetDate?: IsoDay; today: IsoDay;
  incomes: IncomeStream[]; obligations: Obligation[]; goals: Goal[]; usualWeek: Pence;
}): GoalProposal {
  const saved = i.saved ?? 0;
  const remaining = Math.max(0, i.target - saved);
  const existing = activeGoalsWeekly(i.goals);
  const budgetWith = (extra: Pence): Pence =>
    weeklyBudgetFigures({ incomes: i.incomes, obligations: i.obligations, goalsWeekly: existing + extra }).budget;
  const budgetBefore = budgetWith(0);

  let weeklyContribution: Pence;
  let weeks: number;
  let suggested = false;
  if (i.targetDate) {
    weeks = weeksUntil(i.today, i.targetDate);
    weeklyContribution = remaining === 0 ? 0 : ceilToPound(remaining / weeks);
  } else {
    suggested = true;
    weeklyContribution = Math.max(threshold('goal_min_weekly'), ceilToPound(budgetBefore * 0.1));
    weeks = Math.max(1, Math.ceil(remaining / weeklyContribution));
  }

  const budgetAfter = budgetWith(weeklyContribution);
  const tooTight = i.usualWeek > 0 && budgetAfter < 0.5 * i.usualWeek;

  const proposal: GoalProposal = {
    name: i.name, target: i.target, saved,
    ...(i.targetDate ? { targetDate: i.targetDate } : {}),
    weeklyContribution, weeks, suggested, budgetBefore, budgetAfter, tooTight,
  };

  if (tooTight && i.targetDate && remaining > 0) {
    for (let extra = 1; weeks + extra <= MAX_WEEKS; extra++) {
      const w = ceilToPound(remaining / (weeks + extra));
      if (budgetWith(w) >= 0.5 * i.usualWeek) {
        proposal.laterDate = addDays(i.targetDate, extra * 7);
        proposal.laterWeekly = w;
        break;
      }
    }
  }
  return proposal;
}

export function activateGoal(p: GoalProposal, id: string, createdAt: IsoTime): Goal {
  return {
    id, name: p.name, target: p.target, saved: p.saved,
    ...(p.targetDate ? { targetDate: p.targetDate } : {}),
    weeklyContribution: p.weeklyContribution,
    // Hardening C2 (MON-7): a goal whose target is already saved is never an active goal taking money from the week.
    status: p.target > 0 && p.saved >= p.target ? 'done' : 'active',
    createdAt,
  };
}

export function addToGoal(goal: Goal, amount: Pence): Goal {
  const saved = goal.saved + amount;
  return { ...goal, saved, status: saved >= goal.target ? 'done' : goal.status };
}
