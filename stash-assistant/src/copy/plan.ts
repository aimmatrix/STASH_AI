// The budget by category in the chat (task 12.2). Pure functions: every figure comes in as an argument, and every argument is an
// engine figure (engine/categoryPlan.ts targets, spentByPlanCategory, overByMinor, weeksNeeded; engine/week.ts for the review) or a
// difference of two of them made in brain/planTurn.ts. No model writes any of this. One '?' at most (the proposal's "Use this?"). Kind,
// plain words; none of the shame or jargon words in format.ts BANNED_WORDS.
//
// Callers wrap these in withCurrency (money() reads the current user's currency): the router already does.
import type { PlanCategory, Pence } from '../types';
import { threshold } from '../money';
import { money, plural } from './format';

/** "Everything else" mid-sentence reads as "everything else". */
const inLine = (c: PlanCategory): string => (c === 'Everything else' ? 'everything else' : c);

/**
 * The read-back before a yes: the top categories, then everything else (with the spare named), then "Use this?".
 *   Here's your £230 week by category, from your last 8 weeks of spending:
 *   Food: £52
 *   Transport: £32
 *   Shopping: £26
 *   Everything else: £120 (£84 of it spare)
 *   Use this?
 */
export function planProposal(i: {
  weeklyFigure: Pence; weeks: number; top: { category: PlanCategory; amount: Pence }[]; rest?: { amount: Pence; spare?: Pence };
}): string {
  const lines = [`Here's your ${money(i.weeklyFigure)} week by category, from your last ${plural(i.weeks, 'week', 'weeks')} of spending:`];
  for (const t of i.top) lines.push(`${t.category}: ${money(t.amount)}`);
  if (i.rest && i.rest.amount > 0) {
    const spare = i.rest.spare && i.rest.spare > 0 ? ` (${money(i.rest.spare)} of it spare)` : '';
    lines.push(`Everything else: ${money(i.rest.amount)}${spare}`);
  }
  lines.push('Use this?');
  return lines.join('\n');
}

/** Status 'need_more_history': one line saying how many more weeks. */
export function planNeedMoreWeeks(weeks: number): string {
  return `I need ${plural(weeks, 'more week', 'more weeks')} of your spending before I can build a budget by category.`;
}

/** Status 'no_history'. */
export function planNoHistory(): string {
  return "I can't see any everyday spending to build from yet, so I can't make a budget by category.";
}

/** Status 'over': said plainly with the amount over; no targets are offered (nothing invented). */
export function planOver(i: { overBy: Pence; weeklyFigure: Pence }): string {
  return `Even with some trims, a usual week of your spending comes to ${money(i.overBy)} more than your ${money(i.weeklyFigure)} week, so I can't split it by category yet.`;
}

/** The yes. `example` is a category word planTurn reads ("how's food" must be a sentence the turn answers: the spec checks it). */
export function planSaved(example: string): string {
  return `Done, I'll use that. Ask "how's ${example}" any time to see where it stands.`;
}

/** The no. */
export function planKept(): string {
  return "Okay, I won't use it.";
}

/**
 * "how's food", "what's left for going out": that plan category this week against its target.
 *  - `asked`: the category the person named, when it has no target of its own and is counted in everything else;
 *  - `limit` 0 or less: no target to compare with (everything else is only spare, or there is none): what is spent so far;
 *  - `spare`: said for everything else only (it is held in that target, never shown as part of its limit); the caller passes only
 *    what is really free this week (brain/planTurn.ts spareThisWeek), and nothing when that is 0.
 */
export function categoryStatus(i: { category: PlanCategory; asked?: string; spent: Pence; limit: Pence; spare?: Pence }): string {
  const spareLine = i.spare && i.spare > 0 ? ` Your week also has ${money(i.spare)} spare.` : '';
  const name = i.asked ?? i.category;
  if (i.limit <= 0) return `${name} has no target of its own: ${money(i.spent)} so far this week.${spareLine}`;
  const lead = i.asked ? `${i.asked} is part of ${inLine(i.category)}` : `${i.category}`;
  const of = `${money(i.spent)} of ${money(i.limit)} this week`;
  if (i.spent < i.limit) return `${lead}: ${of}, ${money(i.limit - i.spent)} left.${spareLine}`;
  if (i.spent === i.limit) return `${lead}: ${of}, all of it used.${spareLine}`;
  return `${lead}: ${of}, ${money(i.spent - i.limit)} over. No stress.${spareLine}`;
}

/** Undo of a saved plan. */
export function undonePlan(restored: boolean): string {
  return restored ? 'Put your earlier budget by category back.' : 'Removed your budget by category.';
}

/** Undo of a plan that has changed since it was saved: nothing changes. */
export function planChangedSince(): string {
  return "Your budget by category has changed since then, so I've left it as it is.";
}

/** The Sunday review's category line when the category has its own target (engine/week.ts topCategory.target). */
export function reviewTargetLine(i: { category: PlanCategory; spent: Pence; target: Pence }): string {
  const band = threshold('about_usual_band');
  const diff = i.spent - i.target;
  const cmp = diff > band ? `${money(diff)} more than its ${money(i.target)} target`
    : diff < -band ? `${money(-diff)} under its ${money(i.target)} target`
      : `about its ${money(i.target)} target`;
  return `${i.category} was ${money(i.spent)}, ${cmp}.`;
}

/** The plan category of the payment that tipped the day over: its week so far and its own target (brain/planTurn.ts overAlertCategory). */
export interface OverAlertCategory { category: PlanCategory; spent: Pence; limit: Pence }

export function overAlertCategoryLine(c: OverAlertCategory): string {
  return `That last payment was ${inLine(c.category)}: ${money(c.spent)} of its ${money(c.limit)} this week.`;
}
