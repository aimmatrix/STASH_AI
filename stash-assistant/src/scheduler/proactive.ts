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
//     opt-in daily reminder (CAP_EXEMPT; the person asked for a text every morning).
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
import type { IsoDay, OutboundKind, TemplateCall } from '../types';
import { checkMessage, limitFor } from '../copy/format';
import { isQuietHours } from '../clock';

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
export const LAST_PARTS = ['relink', 'billing'] as const;
export type PartKind = (typeof PART_ORDER)[number] | (typeof LAST_PARTS)[number];

/** Where a part sits in the order: PART_ORDER first, then LAST_PARTS. */
const rankOf = (k: PartKind): number => {
  const i = (PART_ORDER as readonly string[]).indexOf(k);
  return i >= 0 ? i : PART_ORDER.length + (LAST_PARTS as readonly string[]).indexOf(k);
};

/** The message kind a part gives the message when it leads. */
export const MESSAGE_KIND: Record<PartKind, OutboundKind> = {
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
};

/** Parts that do not use up the day: the opt-in daily reminder (over alerts never come through here). OWNER QUESTION: keep exempt? */
export const CAP_EXEMPT: ReadonlySet<PartKind> = new Set<PartKind>(['reminder']);

/** Promised parts: Stash told the person it would send them (or they are a sale that must not slip). Never dropped for room. */
export const PROMISED: ReadonlySet<PartKind> = new Set<PartKind>(['review', 'trial', 'event', 'sub_reminder']);

/** Parts that may carry the day's queued question (when nothing in the message asks one already). */
export const MAY_CARRY_QUESTION: ReadonlySet<PartKind> = new Set<PartKind>(['reminder', 'review', 'eod', 'heads_up']);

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
