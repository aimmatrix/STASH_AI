// Words for "I owe Jay £20" (run 8 task 17.3, OWE_ENABLED=1). Every figure comes from the engine (engine/owe.ts) and the record; the
// amount owed is shown to the penny (it is typed into a bank app). One '?' at most per message; kind, plain words (copy/format.ts
// checkMessage). Names are first names as the person typed them. Stash never pays anyone: every line tells the person, who pays in
// their own bank app (rule C).
import type { CurrencyCode, IsoDay, Pence } from '../types';
import { pageAmount } from '../split/page';
import { diffDays, formatDayShort, weekdayName } from '../clock';
import { formatIn } from '../money';
import { exampleAmount } from './format';
import { SPLIT_MAX_MINOR } from '../engine/split';
import { OWE_MAX_OPEN, type PayDayChoice } from '../engine/owe';

const amt = (p: Pence, currency: CurrencyCode): string => pageAmount(p, currency);
const week = (p: Pence, currency: CurrencyCode): string => formatIn(currency, p);
const NO_ARTICLE = /^(?:dinner|lunch|breakfast|brunch|supper|tea|drinks|food|coffee|coffees|takeaway|groceries|shopping|petrol|fuel|rent|bills)$/;
const forLabel = (label?: string): string => (!label ? '' : NO_ARTICLE.test(label.toLowerCase()) ? ` for ${label}` : ` for the ${label}`);

/** "Friday" within the coming week, else "Fri 21 Nov". */
export function dayWord(day: IsoDay, today: IsoDay): string {
  const n = diffDays(today, day);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return n > 1 && n <= 6 ? weekdayName(day) : formatDayShort(day);
}

export const WHEN_QUESTION = (name: string): string => `When does ${name} need it: today, this week, or no rush?`;

/** The read-back and its one question: "Got it: you owe Jay £20 for dinner. When does Jay need it: today, this week, or no rush?" */
export function readBack(i: { name: string; amount: Pence; label?: string; currency: CurrencyCode }): string {
  return `Got it: you owe ${i.name} ${amt(i.amount, i.currency)}${forLabel(i.label)}. ${WHEN_QUESTION(i.name)}`;
}

/** "Remind you Friday?", "Remind you tomorrow?", "Remind you on Fri 20 Nov?". */
export function remindAsk(day: IsoDay, today: IsoDay): string {
  const w = dayWord(day, today);
  return w === 'tomorrow' || diffDays(today, day) <= 6 ? `Remind you ${w}?` : `Remind you on ${w}?`;
}

const capFirst = (s: string): string => `${s.charAt(0).toLocaleUpperCase('en-GB')}${s.slice(1)}`;

/** The best day (engine/owe.ts bestPayDay). `asks` = the line ends with "Remind you ...?". */
export function dayLine(c: PayDayChoice, i: { name: string; amount: Pence; currency: CurrencyCode; today: IsoDay }): { text: string; asks: boolean } {
  const owed = amt(i.amount, i.currency);
  switch (c.kind) {
    case 'today_fits':
      // Owner test, 16 Nov 2026: after "no rush", "You can pay Priya £15 today" read as if today mattered.
      if (c.need === 'no_rush') return { text: `No rush then. Paying ${i.name} ${owed} today would still leave ${week(c.left, i.currency)} for the week. Pay in your own bank app, then say "paid ${i.name}".`, asks: false };
      return { text: `You can pay ${i.name} ${owed} today and still have ${week(c.left, i.currency)} for the week. Pay in your own bank app, then say "paid ${i.name}".`, asks: false };
    case 'today_over':
      return c.need === 'today'
        ? { text: `Paying ${i.name} ${owed} today puts you ${week(c.over, i.currency)} over this week, so the rest of the week is tighter. Say "paid ${i.name}" once it's done.`, asks: false }
        // ("this week" said on its last day: today is the only day left. N2, review round 2.)
        : { text: `Paying ${i.name} ${owed} today puts you ${week(c.over, i.currency)} over this week. Say "paid ${i.name}" once it's done.`, asks: false };
    case 'later': {
      const when = dayWord(c.day, i.today);
      const day = `${when.charAt(0).toLocaleUpperCase('en-GB')}${when.slice(1)}${c.payday ? ' (payday)' : ''}`;
      if (c.big) {
        return { text: `Paying today puts you ${week(c.over, i.currency)} over this week, and ${owed} is more than a whole week's money. ${day} is the easiest day. Remind you then?`, asks: true };
      }
      return { text: `Paying today puts you ${week(c.over, i.currency)} over this week. ${day} is better. Remind you then?`, asks: true };
    }
    case 'week_over': {
      // Review round 1, finding 5: the week figure is the same whichever day, so payday is offered because the money is there then,
      // never as if it took the week back under.
      const when = dayWord(c.day, i.today);
      const why = c.payday ? ` ${capFirst(when)} is payday, so you'll have the money then.` : '';
      return { text: `Paying ${i.name} ${owed} this week puts you ${week(c.over, i.currency)} over, whichever day you pay.${why} ${remindAsk(c.day, i.today)}`, asks: true };
    }
    case 'by': {
      const when = dayWord(c.day, i.today);
      const payday = c.payday ? ` (payday)` : '';
      if (c.left >= 0) {
        const room = c.sameWeek ? `you'll still have ${week(c.left, i.currency)} for the week` : 'that week has room for it';
        return { text: `${capFirst(when)}${payday} works: ${room}. ${remindAsk(c.day, i.today)}`, asks: true };
      }
      const over = week(-c.left, i.currency);
      const text = c.sameWeek
        ? `Paying ${i.name} ${owed} by ${when}${payday} puts you ${over} over this week.`
        : `${owed} is more than a whole week's money, so paying on ${when}${payday} puts you ${over} over that week.`;
      return { text: `${text} ${remindAsk(c.day, i.today)}`, asks: true };
    }
  }
}

export function remindSet(day: IsoDay, today: IsoDay): string {
  return `Done, I'll remind you ${dayWord(day, today) === 'tomorrow' ? 'tomorrow' : `on ${dayWord(day, today)}`}.`;
}

export function noReminder(name: string): string {
  return `OK, no reminder. Say "paid ${name}" when it's done.`;
}

/** The reminder on the chosen day (free text inside the window; outside it, templates.ts oweReminderTemplate with the same words). */
export function reminder(i: { name: string; amount: Pence; currency: CurrencyCode }): string {
  return `Reminder: you said you owe ${i.name} ${amt(i.amount, i.currency)}. Pay them in your own bank app, then tell me and I'll tick it off.`;
}

/** A bank payment out to a matching name and amount: asked, never assumed. */
export function checkAsk(i: { name: string; amount: Pence; currency: CurrencyCode }): string {
  return `Looks like you paid ${i.name} ${amt(i.amount, i.currency)}. Mark it done?`;
}

/** Follow-up C1: a bank payment that may be a part they told Stash about: "Looks like a £10 payment to Jay went through. Was that the £10 you told me about today?" */
export function toldPartAsk(i: { name: string; amount: Pence; currency: CurrencyCode; toldDay: IsoDay; today: IsoDay }): string {
  const a = amt(i.amount, i.currency);
  const n = diffDays(i.toldDay, i.today);
  const when = n === 0 ? 'today' : n === 1 ? 'yesterday' : `on ${formatDayShort(i.toldDay)}`;
  return `Looks like a ${a} payment to ${i.name} went through. Was that the ${a} you told me about ${when}?`;
}

/** The yes to toldPartAsk: nothing more is counted as paid. */
export function toldPartLinked(i: { name: string; amount: Pence; left: Pence; currency: CurrencyCode }): string {
  const rest = i.left > 0 ? ` You still owe ${i.name} ${amt(i.left, i.currency)}.` : '';
  return `Thanks, that's the ${amt(i.amount, i.currency)} you told me about.${rest}`;
}

export function checkNo(name: string): string {
  return `OK, it stays open. Say "paid ${name}" when it's done.`;
}

export function paidAll(i: { name: string; amount: Pence; label?: string; currency: CurrencyCode }): string {
  return `Ticked off: you've paid ${i.name} ${amt(i.amount, i.currency)}${forLabel(i.label)}.`;
}

export function paidPart(i: { name: string; amount: Pence; left: Pence; currency: CurrencyCode }): string {
  return `Noted ${amt(i.amount, i.currency)} paid to ${i.name}. You still owe ${amt(i.left, i.currency)}.`;
}

export function paidTooMuch(i: { name: string; left: Pence; currency: CurrencyCode }): string {
  return `You only owe ${i.name} ${amt(i.left, i.currency)}. Say "paid ${i.name}" when it's all paid.`;
}

export function which(name: string, labels: string[]): string {
  const named = labels.filter(Boolean);
  const eg = named[0] ? `"paid ${name} for ${named[0]}"` : `"paid ${name} 10"`;
  return `You owe ${name} for more than one thing. Say which, like ${eg}.`;
}

export interface OweRow { name: string; leftMinor: Pence; label?: string; payOn?: IsoDay; need?: 'today' | 'week' | 'no_rush' | 'day' }

/**
 * Owner test, 16 Nov 2026: a "no rush" debt was listed as "(today)" (the best day to pay), which read as a deadline. The bracket now
 * says when the friend needs it; a best day later than today is named as that ("best on Friday").
 */
function whenWord(r: OweRow, today: IsoDay): string {
  if (r.payOn && r.payOn > today) return r.need === 'day' ? ` (${dayWord(r.payOn, today)})` : ` (best on ${dayWord(r.payOn, today)})`;
  if (r.need === 'today' || (r.need === 'day' && r.payOn === today)) return ' (today)';
  if (r.need === 'week') return ' (this week)';
  if (r.need === 'no_rush') return ' (no rush)';
  return r.payOn && r.payOn >= today ? ` (${dayWord(r.payOn, today)})` : '';
}

/** "what do I owe" when everything owed has been paid or taken off. */
export function nothingOwed(): string {
  return "You don't owe anyone right now.";
}

/** "do I owe Jay" when what was owed to Jay is paid or taken off. */
export function nothingOwedNow(name: string): string {
  return `You don't owe ${name} anything right now.`;
}

/** "do I owe anyone" from someone who has never told Stash about money they owe: none, and how to. */
export function nothingOwedYet(): string {
  return `You don't owe anyone that I know of. When you do, tell me, like "I owe Jay ${exampleAmount(2_000, 'lunch')}", and I'll remind you to pay.`;
}

/** "You owe: Jay £20 for dinner (Friday), Sam £5." */
export function list(rows: OweRow[], currency: CurrencyCode, today: IsoDay): string {
  const shown = rows.slice(0, OWE_MAX_OPEN).map((r) => `${r.name} ${amt(r.leftMinor, currency)}${forLabel(r.label)}${whenWord(r, today)}`);
  return `You owe: ${shown.join(', ')}. Say "paid ${rows[0]?.name ?? 'Jay'}" when one is done.`;
}

/** Hardening round 5 (rig R4-T3 OWE-4): "cancel what I owe Jay" with nothing owed to Jay on the list. Nothing changes. */
export function nothingOwedTo(name: string): string {
  return `You don't owe ${name} anything that I know of. Say "what do I owe" to see your list.`;
}

export function cancelled(i: { name: string; amount: Pence; currency: CurrencyCode }): string {
  return `Done, I've taken the ${amt(i.amount, i.currency)} you owe ${i.name} off your list.`;
}

export function tooMany(): string {
  return `You've got ${OWE_MAX_OPEN} things owed already. Tick one off first, like "paid Jay".`;
}

export function tooBig(currency: CurrencyCode): string {
  return `I can only keep track of amounts up to ${amt(SPLIT_MAX_MINOR[currency], currency)}.`;
}

/** Undo of a yes that only linked a bank payment to a part already told (nothing paid changed). */
export function unlinked(i: { name: string; left: Pence; currency: CurrencyCode }): string {
  return `OK, I've unlinked that payment. You still owe ${i.name} ${amt(i.left, i.currency)}.`;
}

export function undone(i: { what: 'new' | 'paid' | 'cancel'; name: string; amount: Pence; currency: CurrencyCode; gone: boolean }): string {
  if (i.gone) return `Removed the ${amt(i.amount, i.currency)} you owe ${i.name}.`;
  return `You owe ${i.name} ${amt(i.amount, i.currency)} again.`;
}

/**
 * How an owe change is named in "Do you mean...?" and matched by a named undo. `say` is a form rules.ts parseCorrection reads ("undo the £20
 * I owe Jay": the amount and the words "i", "owe", "jay"), so the suggestion works when typed.
 */
export function changeName(i: { what: 'new' | 'paid' | 'cancel'; name: string; amount: Pence; currency: CurrencyCode }): { what: string; say: string; amount: Pence; text: string } {
  const who = i.name.toLowerCase();
  const a = amt(i.amount, i.currency);
  if (i.what === 'new') return { what: `the ${a} you owe ${i.name}`, say: `undo the ${a} I owe ${i.name}`, amount: i.amount, text: `i owe ${who}` };
  if (i.what === 'paid') return { what: `paying ${i.name} ${a}`, say: `undo the ${a} I paid ${i.name}`, amount: i.amount, text: `i paid ${who} owe` };
  return { what: `cancelling the ${a} you owe ${i.name}`, say: `undo the ${a} I owe ${i.name}`, amount: i.amount, text: `i owe ${who} cancel cancelling` };
}
