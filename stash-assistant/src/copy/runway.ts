// "This has to last until..." wording (task 13.2). Pure functions: every figure and day comes in as an argument from the engine
// (engine/runway.ts); the amount in the questions is the one the person typed. One sentence for the answer, one short question (one
// '?') plus how to say it for each ask. Kind, plain words; none of the shame or jargon words in format.ts BANNED_WORDS.
//
// Callers wrap these in withCurrency (money() reads the current user's currency); brain/runwayTurn.ts does.
import type { IsoDay, Pence } from '../types';
import { formatDayMonth } from '../clock';
import { money, ordinal, plural, shortWeekday } from './format';
import { threshold } from '../money';
import type { RunwayAnswer } from '../engine/runway';

/** 'Fri 15th' for a day in the same month as today, 'Thu 3rd Dec' otherwise (the month shows whenever it differs, or the year does). */
export function runwayDayLabel(endDay: IsoDay, today: IsoDay): string {
  const dom = Number(endDay.slice(8, 10));
  const sameMonth = endDay.slice(0, 7) === today.slice(0, 7);
  const base = `${shortWeekday(endDay)} ${ordinal(dom)}`;
  if (sameMonth) return base;
  const month = formatDayMonth(endDay).split(' ')[1];
  return endDay.slice(0, 4) === today.slice(0, 4) ? `${base} ${month}` : `${base} ${month} ${endDay.slice(0, 4)}`;
}

/**
 * The one-line answer: "That's about £20 a day until Fri 15th (6 days)."
 * Today counts, and so does the end day (engine/runway.ts), and the count is shown so the person can see how it was worked out.
 */
export function runwayLine(a: RunwayAnswer, today: IsoDay): string {
  if (a.days === 1) return `That's about ${money(a.perDay)} for today.`;
  const days = plural(a.days, 'day', 'days');
  const when = runwayDayLabel(a.endDay, today);
  if (a.perDay <= 0) return `That's under ${money(threshold('round_step'))} a day until ${when} (${days}).`;
  return `That's about ${money(a.perDay)} a day until ${when} (${days}).`;
}

/** No date, or one Stash cannot be sure of (a bare "Friday" on a Friday, a 31st in a 30-day month). Nothing is stored: say it all at once. */
export function runwayAskDate(amount: Pence): string {
  return `Until which day should the ${money(amount)} last? Say it like "${money(amount)} until the 15th".`;
}

/** A day that has already gone. */
export function runwayAskPast(amount: Pence): string {
  return `That day has already passed. Which day should the ${money(amount)} last until? Say it like "${money(amount)} until the 15th".`;
}

/** The amount could not be read for certain. */
export function runwayAskAmount(): string {
  return `I couldn't read that amount. How much do you have, and until which day?`;
}
