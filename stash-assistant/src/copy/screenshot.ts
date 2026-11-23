// The words for a bank-app screenshot (task 13.1). One or two short sentences, kind and plain, at most one '?' each. Every amount comes
// in as an argument (the rows the screen printed, or the engine's own figure line) and is written by the money formatter in the person's
// own currency (the caller runs these inside withCurrency).
import type { CurrencyCode, IsoDay, Pence } from '../types';
import { addDays } from '../clock';
import { formatExact, withCurrency } from '../money';
import { exampleAmount } from './format';
import type { LeftOut } from '../receipts/screenshot';

const payments = (n: number): string => `${n} ${n === 1 ? 'payment' : 'payments'}`;
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = (day: IsoDay): string => WEEKDAY[new Date(`${day}T12:00:00Z`).getUTCDay()];

/** "today", "yesterday", "yesterday and today", or "Mon to Wed" for the days the rows were spent on. */
export function daysWords(days: readonly IsoDay[], today: IsoDay): string {
  const sorted = [...new Set(days)].sort();
  const name = (d: IsoDay): string => (d === today ? 'today' : d === addDays(today, -1) ? 'yesterday' : weekday(d));
  if (sorted.length === 0) return 'today';
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first === last) return name(first);
  if (first === addDays(today, -1) && last === today) return 'yesterday and today';
  return `${weekday(first)} to ${weekday(last)}`;
}

const andList = (parts: string[]): string => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);

export interface LeftOutCounts {
  /** Rows matching a payment already counted (same shop and amount within 3 days). */
  counted: number;
  /** Of those, matched only by amount to a log that names no shop: said as "may already be counted". */
  maybe: number;
  left: Record<LeftOut, number>;
  savings: boolean;
}

/** "2 already counted, 1 from another day and money coming in", or '' when nothing was left out. */
export function leftOutWords(i: LeftOutCounts): string {
  const parts: string[] = [];
  const counted = i.counted + i.left.repeat;
  if (counted > 0) parts.push(i.maybe > 0 || i.left.repeat > 0 ? `${counted} that may already be counted` : `${counted} already counted`);
  if (i.left.other_day > 0) parts.push(i.left.other_day === 1 ? '1 from another day' : `${i.left.other_day} from other days`);
  if (i.left.bill > 0) {
    const what = i.savings ? (i.left.bill === 1 ? 'bill or saving' : 'bills or savings') : i.left.bill === 1 ? 'bill' : 'bills';
    parts.push(`${i.left.bill} ${what}`);
  }
  if (i.left.unclear > 0) parts.push(`${i.left.unclear} I couldn't read clearly`);
  if (i.left.money_in > 0) parts.push('money coming in');
  return andList(parts);
}

/** The one question: "I read 6 payments, £84.20, yesterday and today. I left out 2 already counted. Add them?" Nothing is added without the yes. */
export function screenshotAsk(i: { count: number; total: Pence; days: readonly IsoDay[]; today: IsoDay; leftOut: string }): string {
  const read = `I read ${payments(i.count)}, ${formatExact(i.total)}, ${daysWords(i.days, i.today)}.`;
  const left = i.leftOut ? ` I left out ${i.leftOut}.` : '';
  return `${read}${left} Add ${i.count === 1 ? 'it' : 'them'}?`;
}

/** Nothing on the screen can be added (all left out): one line, no question. */
export function screenshotNothingNew(i: { leftOut: string }): string {
  return i.leftOut ? `There's nothing new to add from that screen. I left out ${i.leftOut}.` : SCREENSHOT_EMPTY_LINE;
}

/** A banking screen with no payments that could be read at all. Nothing is added. */
export const SCREENSHOT_EMPTY_LINE = "I couldn't read any payments on that screen. Could you send a clearer one, or type what you spent?";

/** A person whose bank is linked: the bank sends these already, so nothing is added (status 'ok'). */
export const SCREENSHOT_LINKED_LINE = "Your bank already sends me these payments, so I haven't added anything.";

/** A person whose bank link has ended: the payments come back from the bank once they link again, so nothing is added. */
export const SCREENSHOT_RELINK_LINE = "Your bank sends me these payments once it's linked again, so I haven't added anything.";

const CURRENCY_WORD: Record<CurrencyCode, string> = { GBP: 'pounds', NGN: 'naira', CAD: 'Canadian dollars', USD: 'US dollars' };

/** A screen in a currency Stash does not keep at all ('EUR', 'USD'). (GBP against NGN gets the existing currency line, afford.ts.) */
export function screenshotOtherCurrency(i: { code: string; mine: CurrencyCode }): string {
  return `That screen is in ${i.code} and your Stash is in ${CURRENCY_WORD[i.mine]}, so I haven't added anything.`;
}

/** Words beside the screenshot that name another spend ("also £4 coffee"): only the screen was read. No question mark. */
export function screenshotCaptionNotRead(i: { amounts: Pence[] }): string {
  return i.amounts.length === 1
    ? `I've only read the screen. Send the ${formatExact(i.amounts[0])} on its own and I'll add it.`
    : "I've only read the screen. Send the other spends on their own and I'll add them.";
}

/** "1 was counted since and 2 are from another day now", each reason only for the rows it is true of. */
function sinceWords(i: { countedSince: number; otherDay: number }): string {
  const parts: string[] = [];
  if (i.countedSince > 0) parts.push(`${i.countedSince} ${i.countedSince === 1 ? 'was' : 'were'} counted since`);
  if (i.otherDay > 0) parts.push(`${i.otherDay} ${i.otherDay === 1 ? 'is' : 'are'} from another day now`);
  return parts.join(' and ');
}

/**
 * The yes: what was added, then where today stands (the engine's line). `countedSince`: rows matched by a payment counted since the
 * question; `otherDay`: rows whose day can no longer be logged (the day turned). Each is said as what it is.
 */
export function screenshotAdded(i: { count: number; total: Pence; countedSince: number; otherDay: number; figure: string }): string {
  const n = i.countedSince + i.otherDay;
  const also = n > 0 ? ` ${sinceWords(i)}, so I left ${n === 1 ? 'it' : 'them'} out.` : '';
  return `Added ${payments(i.count)}, ${formatExact(i.total)}.${also} ${i.figure}`;
}

/** The yes, but every row has been counted since: nothing added. */
export const SCREENSHOT_NOTHING_LEFT_LINE = "Those are already counted now, so I haven't added anything.";

/** The yes, but no row can be added now: counted since, or from a day Stash no longer adds to. Said as what it is. */
export function screenshotNothingLeft(i: { countedSince: number; otherDay: number }): string {
  if (i.otherDay === 0) return SCREENSHOT_NOTHING_LEFT_LINE;
  if (i.countedSince === 0) {
    const one = i.otherDay === 1;
    return `${one ? "That one's" : "Those are"} from another day now, so I haven't added ${one ? 'it' : 'them'}. I only add today's and yesterday's spending.`;
  }
  return `${sinceWords(i)}, so I haven't added anything.`.replace(/^./, (ch) => ch.toUpperCase());
}

/** The no. */
export const SCREENSHOT_NOT_ADDED_LINE = "Okay, I haven't added them.";

/** Undo of the whole batch: "Removed the 6 payments from your screenshot, £84.20." then where today stands. */
export function screenshotUndone(i: { count: number; total: Pence; figure: string }): string {
  return `Removed the ${i.count === 1 ? 'payment' : payments(i.count)} from your screenshot, ${formatExact(i.total)}. ${i.figure}`;
}

// ---- run 10 task 26.2 (PHOTO_SPLIT_ENABLED=1): a screenshot with split words ----------------------------------------------------------

/** No linked bank and one payment of several split: the rest of the screen is not added (one question per message, owner question 4). */
export const SCREENSHOT_SPLIT_OTHERS_LINE = "I haven't added the other payments on the screen.";

/** Split words beside a screen with no clear payment out in the account's currency (money in only, or too unsure). Nothing saved. */
export const screenshotSplitNoneLine = (): string => `I couldn't see a payment out on that screenshot to split. Say it with the amount, like "split ${exampleAmount(6_000, 'jacket')} with Jay".`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const SCREENSHOT_SPLIT_NONE_LINE = withCurrency('GBP', screenshotSplitNoneLine);
