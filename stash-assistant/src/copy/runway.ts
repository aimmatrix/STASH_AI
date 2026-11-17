// "This has to last until..." wording (task 13.2). Pure functions: every figure and day comes in as an argument from the engine
// (engine/runway.ts); the amount in the questions is the one the person typed. One sentence for the answer, one short question (one
// '?') plus how to say it for each ask. Kind, plain words; none of the shame or jargon words in format.ts BANNED_WORDS.
//
// Callers wrap these in withCurrency (money() reads the current user's currency); brain/runwayTurn.ts does.
import type { IsoDay, Pence } from '../types';
import { formatDayMonth } from '../clock';
import { exampleMoney, money, plural, shortWeekday } from './format';
import { formatExact, threshold } from '../money';
import type { RunwayAnswer } from '../engine/runway';

/**
 * The full date an answer used: 'Sat 5 Dec' (run 8, question 168: every runway answer names the full date, the month always shown, so a
 * day rolled to next month is plain to see), with the year too when it is not today's year ('Sun 3 Jan 2027').
 */
export function runwayDayLabel(endDay: IsoDay, today: IsoDay): string {
  const base = `${shortWeekday(endDay)} ${formatDayMonth(endDay)}`;
  return endDay.slice(0, 4) === today.slice(0, 4) ? base : `${base} ${endDay.slice(0, 4)}`;
}

/** Said after the daily amount: nothing was saved and the week's budget is as it was. */
export const SUM_ONLY = 'Your weekly amount stays as it is.';

/**
 * The one-line answer: "That's about £20 a day until Sun 15 Nov (6 days)."
 * Today counts, and so does the end day (engine/runway.ts), and the count is shown so the person can see how it was worked out. A
 * one-day answer names the day too: "That's about £40 for today, Tue 10 Nov."
 */
export function runwayLine(a: RunwayAnswer, today: IsoDay): string {
  const when = runwayDayLabel(a.endDay, today);
  if (a.days === 1) return `That's about ${money(a.perDay)} for today, ${when}.`;
  const days = plural(a.days, 'day', 'days');
  // Owner test, 16 Nov 2026: the next "what can I spend today" gave the usual budget with no word on the £120. It is a sum only
  // (question 167), so the answer says so.
  if (a.perDay <= 0) return `That's under ${money(threshold('round_step'))} a day until ${when} (${days}). ${SUM_ONLY}`;
  return `That's about ${money(a.perDay)} a day until ${when} (${days}). ${SUM_ONLY}`;
}

/**
 * The sentence every ask quotes. It MUST be a shape runwayTurn reads (brain/runwayTurn.ts): a bare "£120 until the 15th" is not one, and
 * the router would then read it as a spend. test/runway.spec.ts feeds each quoted example back through runwayTurn.
 */
function example(shown: string): string {
  return `Say it like "I've got ${shown} until the 15th".`;
}

/** No date, or one Stash cannot be sure of (a bare "Friday" on a Friday, a 31st in a 30-day month). Nothing is stored: say it all at once. */
export function runwayAskDate(amount: Pence): string {
  return `Until which day should the ${formatExact(amount)} last? ${example(formatExact(amount))}`;
}

/** A day that has already gone. */
export function runwayAskPast(amount: Pence): string {
  return `That day has already passed. Which day should the ${formatExact(amount)} last until? ${example(formatExact(amount))}`;
}

/** The amount could not be read for certain. The example uses a typical amount for the currency (no amount of theirs was read). */
export function runwayAskAmount(): string {
  return `I couldn't read that amount. How much do you have, and until which day? ${example(exampleMoney('weekly'))}`;
}
