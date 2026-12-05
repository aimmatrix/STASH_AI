// THE daily rule for every proactive message (task 1.3). Pure: nothing here reads a clock, a store or
// a transport.
//
//   - At most ONE proactive message a day per user. Everything that is due that day (the trial
//     notice or pay link, the Sunday review, the event text, the 20:30 rebalance, bill heads-ups,
//     the subscription reminder, a pay-landed text) is handed to composeProactive, which turns it
//     into that one message: the first part leads and names the message, the others ride on it as
//     extra lines. sendProactive (scheduler.ts) is the only place a proactive message is sent;
//     the reactive texts in brain/events.ts hold back when a promised message is still to come.
//   - Never inside the user's quiet hours (21:30 to 08:00 local).
//   - Not counted: over-budget alerts (the one exception, they never come through here) and the
//     opt-in daily reminder WHEN it carries something important (CAP_EXEMPT + Part.important, decided by
//     reminderImportance below; task 8.5). A reminder with nothing important in it is that day's one
//     message: it uses up the day, and when the day is already used it does not go.
//   - Short: the message keeps the length limit of the kind that leads it (copy/format.ts). The
//     lowest-priority riding parts that do not fit are dropped. A PROMISED part (trial, event,
//     subscription reminder) is never dropped for room: the leading text is shortened to make room
//     (a review can be), and a promised part that still cannot ride stays owed and goes at the
//     next allowed time (the scheduler keeps it: see Part.unsent).
//
//   - WhatsApp outside the 24-hour window (task 8.1, transport/templates.ts): nothing can be glued together. The day's
//     message is the template of the first part (in this order) that has one, carrying that part only
//     (OUTSIDE_WINDOW_CARRIES); every other part stays owed or waits, as it would for a full day (templateLead).
//
// Every figure in a message is already in the part's text, made by the engine and the copy files.
// This file only decides which parts go together and which go at all.
import type { DayState, IsoDay, OutboundKind, Pence, TemplateCall } from '../types';
import { checkMessage, limitFor } from '../copy/format';
import { addDays, isQuietHours } from '../clock';

/**
 * What can be due. The order is the priority: the first part due leads the message, the rest ride on it,
 * and when there is not room the ones at the end are dropped first (promised parts are never dropped).
 */
export const PART_ORDER = ['reminder', 'review', 'eod', 'trial', 'event', 'sub_reminder', 'heads_up', 'income'] as const;
/**
 * Parts that rank after all of PART_ORDER (kept out of that list on purpose: it is the documented priority order).
 * 'relink': the one text that tells a user their bank link has ended (task 2.1). It rides on the day's message or,
 * when it is the only thing due, it is the day's message; it stays owed (BankSync.relinkOwed) until it is sent once.
 * 'billing': a payment that did not go through, or a subscription that ended (task 5.2, billing/notes.ts). Derived from the stored subscription,
 * so a note that does not fit or cannot go today is simply still due at the next allowed time. Not in PROMISED (that list is fixed by a test).
 */
// 'large_payment': run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 only; never due with it unset), the big payment note (brain/largePaymentTurn.ts).
// 'noticed': NOTICING_ENABLED=1 only (never due with it unset), a habit Stash spotted in their payments (brain/noticingTurn.ts): the last
// in line, so it rides whatever else is due and is the day's message only when nothing else is.
export const LAST_PARTS = ['relink', 'billing', 'large_payment', 'noticed'] as const;
/**
 * Parts that rank before all of PART_ORDER (kept out of that list, which a test fixes). 'week_start': SAFE_TO_SPEND_ENABLED=1 only, the
 * Monday 09:00 week message (scheduler.ts weekStart): it leads the day's message, and what is owed that morning rides on it.
 */
export const FIRST_PARTS = ['week_start'] as const;
export type PartKind = (typeof PART_ORDER)[number] | (typeof LAST_PARTS)[number] | (typeof FIRST_PARTS)[number];

/** Where a part sits in the order: FIRST_PARTS, then PART_ORDER, then LAST_PARTS. */
const rankOf = (k: PartKind): number => {
  const f = (FIRST_PARTS as readonly string[]).indexOf(k);
  if (f >= 0) return f - FIRST_PARTS.length;
  const i = (PART_ORDER as readonly string[]).indexOf(k);
  return i >= 0 ? i : PART_ORDER.length + (LAST_PARTS as readonly string[]).indexOf(k);
};

/** The message kind a part gives the message when it leads. */
export const MESSAGE_KIND: Record<PartKind, OutboundKind> = {
  week_start: 'daily_reminder', // the Monday morning figure: the same kind of message as the morning reminder
  reminder: 'daily_reminder',
  review: 'weekly_review',
  eod: 'eod_rebalance',
  trial: 'trial',
  event: 'event_eve',
  sub_reminder: 'sub_reminder',
  heads_up: 'bill_heads_up',
  income: 'income_landed',
  relink: 'link',
  billing: 'billing',
  large_payment: 'large_payment',
  noticed: 'noticed',
};

/**
 * Parts that MAY skip the day's cap: the opt-in daily reminder (over alerts never come through here). Only when it is important
 * (Part.important, set from reminderImportance): see capExempt. Owner decision 9 / assumption E (task 8.5).
 */
export const CAP_EXEMPT: ReadonlySet<PartKind> = new Set<PartKind>(['reminder']);

/**
 * Does this part skip the day's cap? Only a CAP_EXEMPT kind that is marked important. FAIL-SAFE: a part not marked (unsure) counts,
 * so the day keeps its one message. Quiet hours hold every part either way (proactiveAllowed).
 */
export const capExempt = (p: Pick<Part, 'kind' | 'important'>): boolean => CAP_EXEMPT.has(p.kind) && p.important === true;

// ---------------------------------------------------------------------------
// The morning reminder: is there something important in it? (task 8.5, owner decision 9: "remind people when it is important, and say why")
// ---------------------------------------------------------------------------

/**
 * The week is "about to be over" when what is left of it is at most this share of the week's amount (the engine's plan.available),
 * and more than nothing (nothing or less is "already over"). A share, so it reads the same in pounds and naira.
 */
export const WEEK_NEARLY_GONE_SHARE = 0.1;

/** Why a morning reminder matters today. The reminder's first sentence says it (copy/messages.ts reminderWhy). */
export type ReminderReason =
  | { kind: 'bill'; label: string; amount: Pence; due: IsoDay }
  | { kind: 'week_over' }
  | { kind: 'week_nearly_gone' }
  | { kind: 'pay_not_counted'; label: string; amount: Pence }
  | { kind: 'free_ending'; when: 'today' | 'tomorrow'; founder: boolean }
  | { kind: 'event_today'; label: string };

/** What reminderImportance looks at, all from the engine and the stored state (the scheduler gathers it; nothing here reads a store). */
export interface ReminderFacts {
  today: IsoDay;
  /** Counted bills going out today or tomorrow (engine obligations). */
  billsSoon: readonly { label: string; amount: Pence; due: IsoDay }[];
  /** Today's figures (engine dayState). */
  day: DayState;
  /** The week's amount the day's figures are counted against (engine plan.available). */
  weekAmount: Pence;
  /** Money in that landed yesterday or today from a payer Stash has not counted (an income stream not counted and not ruled out). */
  payNotCounted: readonly { label: string; amount: Pence }[];
  /** Their free period ends today or tomorrow (unpaid, with a price to pay), else null. */
  freeEnds: { when: 'today' | 'tomorrow'; founder: boolean } | null;
  /** Plans they told Stash about that are today and whose promised text has not gone yet (brain/memory.ts eventsOwed). */
  eventsToday: readonly { label: string }[];
}

/**
 * THE rule for "is today's morning reminder important?" (task 8.5). Returns the reason, or null for not important.
 * Important, checked in this order (the first that applies is the one the reminder says, in its first sentence):
 *   1. a counted bill goes out today or tomorrow                            ('bill', the soonest, then the biggest);
 *   2. the week is already over: nothing or less is left of it              ('week_over');
 *   3. the week is about to be over: at most WEEK_NEARLY_GONE_SHARE is left ('week_nearly_gone');
 *   4. pay landed (yesterday or today) and is not counted yet               ('pay_not_counted');
 *   5. the free period ends today or tomorrow                               ('free_ending');
 *   6. a plan they told Stash about is today and its promised text is owed  ('event_today').
 * Anything else: not important, so the reminder is the day's one message.
 * FAIL-SAFE (the safe direction is "not important": one message a day): a fact that is missing, zero or odd is not a reason. A week
 * whose amount is nothing (bills come to more than the money in) is never "over" or "nearly over" here: there is nothing new to say.
 */
export function reminderImportance(f: ReminderFacts): ReminderReason | null {
  const tomorrow = addDays(f.today, 1);
  const bills = f.billsSoon
    .filter((b) => b.amount > 0 && (b.due === f.today || b.due === tomorrow))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : b.amount - a.amount));
  if (bills.length > 0) return { kind: 'bill', label: bills[0].label, amount: bills[0].amount, due: bills[0].due };
  if (Number.isFinite(f.weekAmount) && f.weekAmount > 0 && Number.isFinite(f.day.remainingWeek)) {
    if (f.day.overWeek || f.day.remainingWeek <= 0) return { kind: 'week_over' };
    if (f.day.remainingWeek <= WEEK_NEARLY_GONE_SHARE * f.weekAmount) return { kind: 'week_nearly_gone' };
  }
  const pay = f.payNotCounted.filter((p) => p.amount > 0 && p.label.trim().length > 0).sort((a, b) => b.amount - a.amount);
  if (pay.length > 0) return { kind: 'pay_not_counted', label: pay[0].label, amount: pay[0].amount };
  if (f.freeEnds) return { kind: 'free_ending', when: f.freeEnds.when, founder: f.freeEnds.founder };
  const event = f.eventsToday.find((e) => e.label.trim().length > 0);
  if (event) return { kind: 'event_today', label: event.label };
  return null;
}

/** Promised parts: Stash told the person it would send them (or they are a sale that must not slip). Never dropped for room. */
export const PROMISED: ReadonlySet<PartKind> = new Set<PartKind>(['review', 'trial', 'event', 'sub_reminder']);

/** Parts that may carry the day's queued question (when nothing in the message asks one already). */
export const MAY_CARRY_QUESTION: ReadonlySet<PartKind> = new Set<PartKind>(['reminder', 'review', 'eod', 'heads_up', 'week_start']);

/** Hour (user-local) from which the evening's parts are due (the evening-before event text, the trial messages). */
export const EVENT_TEXT_HOUR = 18;

export interface Part {
  kind: PartKind;
  /** The part as it reads on its own, or as the lead of a message. */
  lead: string;
  /** The same part in at most `max` characters, if it can be made shorter (a review can). Used when a promised part needs room. */
  fit?: (max: number) => string;
  /** The part as a line riding on another message. Default: lead. */
  rider?: string;
  /** The rider with no question in it, for a message that already asks one. Without it, such a rider stays behind. */
  plain?: string;
  /** The rider when the lead is the same kind of part ("And Netflix £12.99 goes out tomorrow."). */
  and?: string;
  /** If the message already says all of this, the part counts as told and adds no line. */
  covered?: string | readonly string[];
  /** The lead asks its own question (a leftover offer), so the queued question must not be added. */
  noQueuedQuestion?: boolean;
  /** The part is in the message that is about to go. Runs before the send. */
  done?: () => void;
  /** The part is due but is not in the message (the day's message had gone, or there was no room). It must keep itself owed if it was promised. */
  unsent?: () => void;
  /**
   * The part as an approved WhatsApp template, for when the person's 24-hour window has closed (transport/templates.ts builders: engine
   * figures only). Absent or null: the part only goes inside the window, and outside it simply waits.
   */
  template?: TemplateCall | null;
  /** The template went in place of the full text. Default: done. (The weekly review keeps its full text for after their reply.) */
  templateDone?: () => void;
  /** The full text after its template already went (and was counted as sent): it is not counted a second time. */
  followsTemplate?: true;
  /**
   * The reminder carries something important (reminderImportance): only then does a CAP_EXEMPT part skip the day's cap (capExempt).
   * Absent = not important (FAIL-SAFE).
   */
  important?: boolean;
  /** Called with the message once it has been handed to the sender, if this part was in it (to check it really went). */
  afterSend?: (m: import('../types').OutboundMessage) => void;
}

export interface Composed {
  kind: OutboundKind;
  text: string;
  /** The parts the message carries (the lead first), including ones it already said. */
  carried: Part[];
  /** Parts that did not fit (a length limit or a second question). */
  left: Part[];
  /** The lead part. */
  lead: Part;
}

const questions = (text: string) => (text.match(/\?/g) ?? []).length;

/** The parts in priority order (PART_ORDER, then LAST_PARTS; ties keep the order given). */
const byRank = (parts: readonly Part[]): Part[] => parts
  .map((p, i) => ({ p, i }))
  .sort((a, b) => rankOf(a.p.kind) - rankOf(b.p.kind) || a.i - b.i)
  .map((x) => x.p);

/**
 * WhatsApp outside the 24-hour window: the part whose template is the day's one message, the first in priority order that has one.
 * Null when none has (then nothing goes until the window opens). It goes ALONE: the others stay owed or wait (OUTSIDE_WINDOW_CARRIES).
 */
export function templateLead(parts: readonly Part[]): Part | null {
  return byRank(parts).find((p) => p.template) ?? null;
}
const isPromised = (p: Part) => PROMISED.has(p.kind);
const marks = (p: Part): readonly string[] => (p.covered === undefined ? [] : typeof p.covered === 'string' ? [p.covered] : p.covered);

/**
 * Turns the parts that are due into the one message. Returns null when nothing is due. The part first
 * in PART_ORDER leads; each of the others rides as an extra line, in priority order, unless it would
 * push the message past the length limit of the leading kind, add a second question, or trip a house
 * rule (banned words and so on). Promised parts get their room first (the lead is shortened for them,
 * if it can be); the others take what is left, highest priority first. Parts that do not ride are
 * returned in `left`.
 */
export function composeProactive(parts: readonly Part[]): Composed | null {
  if (parts.length === 0) return null;
  const [lead, ...riders] = byRank(parts);
  const kind = MESSAGE_KIND[lead.kind];
  const limit = limitFor(kind);

  /** The message with these riders in it (priority order), or null when one of them cannot be given a line. */
  const assemble = (leadText: string, included: ReadonlySet<Part>): { text: string; carried: Part[] } | null => {
    let text = leadText;
    const carried: Part[] = [lead];
    for (const p of riders) {
      if (!included.has(p)) continue;
      const m = marks(p);
      if (m.length > 0 && m.every((x) => text.includes(x))) { carried.push(p); continue; }
      let line = p.kind === lead.kind && p.and !== undefined ? p.and : (p.rider ?? p.lead);
      if (questions(text) > 0 && questions(line) > 0) {
        if (p.plain === undefined) return null;
        line = p.plain;
      }
      text = `${text}${p.kind === lead.kind && p.and !== undefined ? '\n' : '\n\n'}${line}`;
      carried.push(p);
    }
    return { text, carried };
  };
  const fits = (text: string) => text.length <= limit && checkMessage(text, kind).filter((x) => !x.startsWith('too long')).length === 0;

  // Promised riders first: give them their room, shortening the lead if it can be.
  let leadText = lead.lead;
  const promisedRiders = riders.filter(isPromised);
  const withPromised = assemble(leadText, new Set(promisedRiders));
  if (lead.fit && withPromised && withPromised.text.length > limit) {
    const room = limit - (withPromised.text.length - leadText.length);
    leadText = lead.fit(Math.max(0, room));
  }
  const included = new Set<Part>();
  const order = [...promisedRiders, ...riders.filter((p) => !isPromised(p))];
  for (const p of order) {
    const trial = assemble(leadText, new Set([...included, p]));
    if (trial && fits(trial.text)) included.add(p);
  }
  const done = assemble(leadText, included)!;
  return { kind, text: done.text, carried: done.carried, left: riders.filter((p) => !included.has(p)), lead };
}

/**
 * Does the day's cap leave room? A proactive message may go when it is outside the user's quiet hours
 * and no other proactive message has gone on their local day. (The cap is one a day; the day is the
 * user's own, passed in as `day`.) Parts in CAP_EXEMPT are only held back by quiet hours.
 */
export function proactiveAllowed(o: { lastProactiveDay: IsoDay | undefined; day: IsoDay; now: Date; tz: string; exempt?: boolean }): boolean {
  if (isQuietHours(o.now, o.tz)) return false;
  return o.exempt === true || o.lastProactiveDay !== o.day;
}
