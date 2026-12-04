// GOAL_PLAN_ENABLED (owner request, 4 Dec 2026): a saving goal as a plan inside the week. The figures behind the goal lines of the
// Monday message, the over-the-day note and the Sunday review.
//
//   goalStanding   one goal now: what is saved, what goes in this Sunday, and whether its weekly amount reaches the target by its date
//   weekGoals      the goals this week pays into (the soonest date first) and what the week set aside for them
//   goalAfterOver  what going over the week leaves of that money (engine/goals.ts settleGoals, the rule Sunday uses)
//
// Pure: every figure is the engine's; nothing here reads a clock, a store or a model. The words are in copy/goalPlan.ts.
import type { Goal, IsoDay, Pence } from '../types';
import { goalDue, goalsInOrder, settleGoals, type GoalPaid } from '../engine/goals';
import { goalPace } from './openChat';

export interface GoalStanding {
  name: string;
  saved: Pence;
  target: Pence;
  /** What goes in at this week's Sunday review: the weekly amount, never more than the goal still needs. */
  nextIn: Pence;
  /** That payment finishes the goal. */
  last: boolean;
  /** Its date, when it has one that is still ahead. */
  by?: IsoDay;
  /** 'on': the weekly amount reaches the target by the date. 'behind': it does not. 'none': no date (or it has passed), so no track to be on. */
  pace: 'on' | 'behind' | 'none';
  /** 'behind' only: how far short of the target the weekly amount lands on the date. */
  behindBy?: Pence;
}

/** How a goal stands on `today`. The pace is the engine's own count of Sunday reviews before the date (brain/openChat.ts goalPace). */
export function goalStanding(g: Goal, today: IsoDay): GoalStanding {
  const nextIn = goalDue(g);
  const base = { name: g.name, saved: g.saved, target: g.target, nextIn, last: nextIn > 0 && g.saved + nextIn >= g.target };
  if (!g.targetDate || g.targetDate <= today) return { ...base, pace: 'none' };
  const pace = goalPace(g, today);
  if (!pace) return { ...base, pace: 'none' };
  if (pace.onTrack) return { ...base, by: g.targetDate, pace: 'on' };
  return { ...base, by: g.targetDate, pace: 'behind', behindBy: Math.max(0, g.target - pace.projected) };
}

/** The goals this week pays into, the first to be paid first, and the week's goal money in all. */
export function weekGoals(goals: readonly Goal[]): { goals: Goal[]; total: Pence } {
  const order = goalsInOrder(goals);
  return { goals: order, total: order.reduce((s, g) => s + goalDue(g), 0) };
}

/** What Sunday would pay in when the week is `over` its amount by now: the rule Sunday itself uses, on a copy. */
export function goalAfterOver(goals: readonly Goal[], over: Pence): { total: Pence; got: Pence; paid: GoalPaid[] } {
  const { paid } = settleGoals(goals, over);
  return { total: paid.reduce((s, p) => s + p.due, 0), got: paid.reduce((s, p) => s + p.got, 0), paid };
}
