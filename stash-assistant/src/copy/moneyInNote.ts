// Words for the money-in note (brain/moneyInNote.ts, NOTIFY_PREFS_ENABLED=1 only): "£50 came in from Junaid Dikko." Every amount is the
// bank's own, to the penny (formatExact); the name is the one their banking app shows. No question mark, no advice: it says what
// landed and nothing else.
import type { IsoDay, Pence } from '../types';
import { formatExact } from '../money';
import { addDays, formatDayShort } from '../clock';

/** One payment in, as the note says it. */
export interface MoneyInItem {
  amount: Pence;
  /** Who or what it came from ("Junaid Dikko", "Bigcorp Ltd"); absent when the bank gives no name worth saying. */
  from?: string;
  /** Money back for something bought. */
  refund: boolean;
  day: IsoDay;
  pending: boolean;
}

/** At most this many payments are named in one note; the rest are counted in its last line. */
export const MONEY_IN_MAX_NAMED = 4;

/** "", " yesterday" or " on Mon 30 Nov". */
const whenOf = (day: IsoDay, today: IsoDay): string => (day >= today ? '' : day === addDays(today, -1) ? ' yesterday' : ` on ${formatDayShort(day)}`);
const pendingOf = (i: MoneyInItem): string => (i.pending ? ' (pending)' : '');

/** One payment: "£50.00 came in from Junaid Dikko." / "A £22.75 refund came in from Trainline yesterday." / "£50.00 came in." */
function one(i: MoneyInItem, today: IsoDay): string {
  const from = i.from ? ` from ${i.from}` : '';
  const when = whenOf(i.day, today);
  return i.refund
    ? `A ${formatExact(i.amount)} refund came in${from}${when}${pendingOf(i)}.`
    : `${formatExact(i.amount)} came in${from}${when}${pendingOf(i)}.`;
}

/** A line of the list: "£50.00 from Junaid Dikko" / "£22.75 refund from Trainline, yesterday". */
function line(i: MoneyInItem, today: IsoDay): string {
  const when = whenOf(i.day, today).trim();
  return `${formatExact(i.amount)}${i.refund ? ' refund' : ''}${i.from ? ` from ${i.from}` : ''}${when ? `, ${when}` : ''}${pendingOf(i)}`;
}

/** The note for everything that came in since the last one, largest first. */
export function moneyInNote(items: readonly MoneyInItem[], today: IsoDay): string {
  if (items.length === 1) return one(items[0], today);
  const total = items.reduce((s, i) => s + i.amount, 0);
  const shown = items.slice(0, MONEY_IN_MAX_NAMED);
  const rest = items.slice(MONEY_IN_MAX_NAMED);
  const more = rest.length > 0 ? `\n+ ${rest.length} more (${formatExact(rest.reduce((s, i) => s + i.amount, 0))})` : '';
  return `${items.length} payments came in, ${formatExact(total)} in all:\n${shown.map((i) => line(i, today)).join('\n')}${more}`;
}
