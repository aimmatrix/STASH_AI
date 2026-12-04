// Goals in chat (PLAN.md section 2, "Goals"). Pure: today is always passed in.
import { addDays, diffDays, weekdayOf } from '../clock';
import { ceilToPound, threshold } from '../money';
import type { Goal, GoalProposal, IncomeStream, IsoDay, IsoTime, Obligation, Pence } from '../types';
import { activeGoalsWeekly, weeklyBudgetFigures } from './budget';

const MAX_WEEKS = 260; // 5 years

/**
 * Production readiness (R4-5): the weeks a goal is really paid into before its date. Goal money is added at each Sunday review
 * (scheduler.ts weeklyReviewParts), so this counts the Sundays from today up to, not on, the target date. The proposal (proposeGoal),
 * the pace (brain/openChat.ts goalPace) and the weeks the model is told all use this one count, so a goal Stash has just proposed is
 * never "off track" the next day.
 */
export function goalReviewsBefore(today: IsoDay, targetDate: IsoDay): number {
  if (targetDate <= today) return 0;
  const firstSunday = addDays(today, (7 - weekdayOf(today)) % 7);
  if (firstSunday >= targetDate) return 0;
  return Math.floor((diffDays(firstSunday, targetDate) - 1) / 7) + 1;
}

/** The weeks a dated goal is spread over: its Sunday reviews before the date (goalReviewsBefore), never less than 1. */
export function weeksUntil(today: IsoDay, targetDate: IsoDay): number {
  return Math.max(1, goalReviewsBefore(today, targetDate));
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

// ---------------------------------------------------------------------------
// GOAL_PLAN_ENABLED (owner request, 4 Dec 2026): a goal inside the week
// ---------------------------------------------------------------------------

/** The goals a week puts money into, in the order they are paid: a goal with a date first (the soonest), then the rest, oldest first. */
export function goalsInOrder(goals: readonly Goal[]): Goal[] {
  return goals
    .filter((g) => g.status === 'active' && g.weeklyContribution > 0 && g.saved < g.target)
    .sort((a, b) => {
      if (a.targetDate && b.targetDate && a.targetDate !== b.targetDate) return a.targetDate < b.targetDate ? -1 : 1;
      if (!!a.targetDate !== !!b.targetDate) return a.targetDate ? -1 : 1;
      return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
    });
}

/** What a goal is due this week: its weekly amount, never more than it still needs. */
export function goalDue(g: Pick<Goal, 'weeklyContribution' | 'target' | 'saved'>): Pence {
  return Math.max(0, Math.min(g.weeklyContribution, g.target - g.saved));
}

/** What one goal got at the week's end. `due`: what the week had set aside for it. `got`: what really went in. */
export interface GoalPaid { goalId: string; name: string; due: Pence; got: Pence; saved: Pence; target: Pence; done: boolean; targetDate?: IsoDay }

/**
 * The week's end. The goal money was set aside out of the week's amount, so a week that went over by `over` spent some of it: what is
 * left of the goal money (in whole pounds) goes in, the goal with the soonest date first. A week that held (`over` <= 0) pays every goal
 * in full. Never past a goal's target. Pure: the goals come back as they now stand, with what each one got.
 */
export function settleGoals(goals: readonly Goal[], over: Pence): { goals: Goal[]; paid: GoalPaid[] } {
  const order = goalsInOrder(goals);
  const total = order.reduce((s, g) => s + goalDue(g), 0);
  let kept = over > 0 ? Math.max(0, Math.floor((total - over) / 100) * 100) : total;
  const got = new Map<string, Pence>();
  for (const g of order) {
    const pay = Math.min(goalDue(g), kept);
    got.set(g.id, pay);
    kept -= pay;
  }
  const paid: GoalPaid[] = [];
  const after = goals.map((g) => {
    if (!got.has(g.id)) return g;
    const amount = got.get(g.id)!;
    const now = amount > 0 ? addToGoal(g, amount) : g;
    paid.push({ goalId: g.id, name: g.name, due: goalDue(g), got: amount, saved: now.saved, target: now.target, done: now.status === 'done', ...(g.targetDate ? { targetDate: g.targetDate } : {}) });
    return now;
  });
  paid.sort((a, b) => order.findIndex((g) => g.id === a.goalId) - order.findIndex((g) => g.id === b.goalId));
  return { goals: after, paid };
}
