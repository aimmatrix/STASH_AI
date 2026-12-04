// Copy for GOAL_PLAN_ENABLED (owner request, 4 Dec 2026; figures from brain/goalPlan.ts and engine/goals.ts): how to start a goal, the
// goal's line in the Monday message, the over-the-day note and the Sunday review. Same rules as every copy file: plain words, short,
// no '?' (each line rides a message that may end on a question), every figure the engine's, money through format.ts. Pure functions.
//
// The tone is copy/safeToSpend.ts's: a friend who has the numbers. A week that went over is said as what it did to the goal money,
// never as a telling-off, and "on track" is only said when the goal's own figures say so.
import type { Pence, WeekReview } from '../types';
import { formatDayMonth } from '../clock';
import { exampleAmount, money } from './format';
import type { GoalStanding } from '../brain/goalPlan';

const cap = (s: string, max = 24): string => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** The example every "how to start one" line uses: the words the goal flow reads. */
const startExample = (): string => `"save ${exampleAmount(50_000, 'goal')} for a holiday"`;

/** Sign-up's first look, for someone with no goal: one line, after the tip and before any question. */
export function invite(): string {
  return `To save for something, text ${startExample()} and I'll build it into your week.`;
}

/** HELP's line. */
export function helpLine(): string {
  return `Save for something: ${startExample()}, then "how's my goal doing" any time`;
}

/** After "Done, Holiday is on…": when the money goes in and where they will see it. */
export const STARTED_NEXT = "It goes in every Sunday, and I'll say where it stands each Monday.";

/** The plan read back at set-up: the new weekly amount as a day's, beside it. '' when a day's share is under a pound. */
export function dailyAside(perDay: Pence): string {
  return perDay > 0 ? ` (about ${money(perDay)} a day)` : '';
}

/**
 * Monday's goal line: "Holiday: £120 of £500 saved. £20 goes in on Sunday, on track for 1 Jun." `more`: other goals this week pays
 * into, counted, never listed (the message stays short; "my goals" lists them).
 */
export function mondayLine(s: GoalStanding, more = 0): string {
  const head = `${cap(s.name)}: ${money(s.saved)} of ${money(s.target)} saved.`;
  const others = more > 0 ? ` Plus ${more} more ${more === 1 ? 'goal' : 'goals'}.` : '';
  if (s.last) return `${head} The last ${money(s.nextIn)} goes in on Sunday 🎉${others}`;
  const goesIn = `${money(s.nextIn)} goes in on Sunday`;
  if (s.pace === 'on' && s.by) return `${head} ${goesIn}, on track for ${formatDayMonth(s.by)}.${others}`;
  if (s.pace === 'behind' && s.by && s.behindBy) {
    return `${head} ${goesIn}. It's ${money(s.behindBy)} behind for ${formatDayMonth(s.by)}, and a lighter week catches it up.${others}`;
  }
  return `${head} ${goesIn}.${others}`;
}

/**
 * The over-the-day note's goal line. While the week still holds, the goal money is untouched and that is said. Once the week itself is
 * over, the goal money is what covers it (engine/goals.ts settleGoals): what Sunday now pays in is said plainly, with no blame.
 * `name`: the goal, when the week pays into one only.
 */
export function overLine(i: { name?: string; total: Pence; got: Pence; overWeek: boolean }): string {
  const name = i.name ? cap(i.name) : undefined;
  if (!i.overWeek) return name ? `${name}'s ${money(i.total)} this week is still safe.` : `Your goal money this week (${money(i.total)}) is still safe.`;
  if (i.got > 0) {
    return name ? `Your goal money covers it: ${name} gets ${money(i.got)} on Sunday instead of ${money(i.total)}.`
      : `Your goal money covers it: ${money(i.got)} goes to your goals on Sunday instead of ${money(i.total)}.`;
  }
  return name ? `This week's ${money(i.total)} for ${name} goes towards it, so nothing goes in on Sunday.`
    : `This week's ${money(i.total)} of goal money goes towards it, so nothing goes in on Sunday.`;
}

type Paid = NonNullable<WeekReview['goalPaid']>[number];

/** One goal's line in the Sunday review: what went in this week, where it stands, and (paid in full, with a date) its pace. */
export function reviewLine(p: Paid, nameCap = 24): string {
  const name = cap(p.name, nameCap);
  if (p.done) return `${name} is fully saved: ${money(p.target)} 🎉`;
  const stands = `${money(p.saved)} of ${money(p.target)} saved.`;
  if (p.got <= 0) return `${name}: nothing in this week, as the week went over. ${stands}`;
  if (p.got < p.due) return `${name}: ${money(p.got)} in instead of ${money(p.due)}, as the week went over. ${stands}`;
  const pace = p.pace === 'on' && p.by ? ` On track for ${formatDayMonth(p.by)}.`
    : p.pace === 'behind' && p.by && p.behindBy ? ` ${money(p.behindBy)} behind for ${formatDayMonth(p.by)}.` : '';
  return `${name}: ${money(p.got)} in, ${stands}${pace}`;
}
