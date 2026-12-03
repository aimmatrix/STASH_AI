// NOTIFY_PREFS_ENABLED=1 only (owner request, 3 Dec 2026: "I want a notification every time money comes in"): the money-in note.
// With the switch unset, or for a person who has not asked for it, nothing here records, sends or reads anything.
//
// The note: "£50.00 came in from Junaid Dikko." Several since the last note are said together, largest first.
//   - Trigger: a payment IN that arrived in a bank sync (bank/sync.ts runSync calls noteSyncCredits with what was new) while the note was
//     on. Never from the history read at link or re-link time, nor from a silent catch-up read. A payment that was already in the
//     record when the person turned the note on is not news.
//   - Never a move between their own accounts or into savings: the engine's own reading decides (engine/moves.ts 'transfer_own',
//     the own-name rule in bank/sync.ts, a 'Savings' category), and never something they logged by text. A refund is said as a refund.
//   - Dated more than MONEY_IN_NEWS_DAYS back when it can go (a long pause, a late booking): dropped, it is not news any more.
//   - Told at most once ever (flags.moneyInTold: its id, the ids it replaced as a pending payment, and the bank's own reference).
//   - Delivery (sendMoneyIn): its own message, at once, like an over-the-day note: it does not use the day's one proactive message,
//     because the person asked for each one. Not in quiet hours (it goes when they end), not while paused, stopped, linking a bank,
//     locked out or after an unpaid free period, and at most MONEY_IN_PER_DAY a day (what waits is said together in the next one).
//     WhatsApp outside the 24-hour window: there is no approved template for it yet, so it waits for their next text and goes then.
//   - While the note is on the bank is read at 08:00, 18:00 and 20:30 as well as 13:00 (scheduler.ts moneyInReadDue), four reads a
//     day without the person present, so the note is a few hours behind at most. The words that turn it on say so.
// The name in the note is the one a payment list shows them (brain/openChat.ts personOf / shownName), which brain/context.ts masks in
// anything a model is sent. Private mode: the note is a bank row, a locked topic (lock/privateMode.ts LOCKED_KINDS).
//
// PRIVACY: nothing here logs a name or an amount: a log line names the kind and the delivery status only.
import type { Deps, IsoDay, OutboundMessage, TemplateCall, Txn, UserState } from '../types';
import { notifyPrefsOn } from '../features';
import { addDays, isQuietHours, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { deliveryNotSent, moneyInTemplate, outsideDailyLimit, templateOpts } from '../transport/templates';
import { maskUserId } from '../log';
import { isLinking } from './linking';
import { updatesStopped } from './trial';
import { bankLocked } from './bankRequired';
import { isDormant } from '../lock/dormant';
import { hiddenFormText, hiddenTemplateFor } from '../lock/hiddenForm';
import { heldOfKind, privateModeOn, privateProactive } from '../lock/privateMode';
import { formatExact } from '../money';
import { refresh } from './context';
import { personOf, shownName } from './openChat';
import { wants } from './notifyPrefs';
import * as copy from '../copy/moneyInNote';

/** A payment in dated more than this many days before today is not news. */
export const MONEY_IN_NEWS_DAYS = 3;
/** At most this many money-in notes a person a (local) day; what waits is said together in the next one. */
export const MONEY_IN_PER_DAY = 6;
/** After a send that certainly did not go, the next try waits this long. */
export const MONEY_IN_RETRY_MS = 60 * 60 * 1000;
/** A told payment is remembered this many days (only recent payments can be told, so a few days is plenty). */
const TOLD_KEEP_DAYS = 14;
/** At most this many waiting payments are kept. */
const MAX_FRESH = 50;

const told = (state: UserState, t: Txn): boolean => (state.flags.moneyInTold ?? []).some((n) => n.id === t.id
  || (t.supersedes ?? []).includes(n.id) || (!!n.ref && !!t.ref && n.ref === t.ref));

/**
 * Called by bank/sync.ts with the payments a sync has just landed. Keeps the ids of the payments in that may get the note; nothing is
 * decided or sent here. Not for a silent catch-up read (the ticker's first sight of someone, the read after START): data, not news.
 * The read made when they text ("what's my balance") is a sync like any other.
 */
export function noteSyncCredits(state: UserState, fresh: readonly Txn[], o: { reason: 'daily' | 'on_demand'; silent?: boolean }): void {
  if (fresh.length === 0 || !wants(state, 'money_in')) return;
  if (o.silent && o.reason !== 'on_demand') return;
  const ids = fresh.filter((t) => t.amount > 0 && t.type !== 'cash_manual' && !told(state, t)).map((t) => t.id);
  if (ids.length === 0) return;
  const have = state.flags.moneyInFresh ?? [];
  state.flags.moneyInFresh = [...have, ...ids.filter((id) => !have.includes(id))].slice(-MAX_FRESH);
}

/**
 * Another message has just told the person about this payment in (the "your pay landed" text, brain/events.ts): the money-in note never
 * says it a second time. Only for someone who asked for the note; nothing is kept for anyone else.
 */
export function moneyInAlreadyTold(state: UserState, t: Txn): void {
  if (!wants(state, 'money_in') || told(state, t)) return;
  state.flags.moneyInTold = [...(state.flags.moneyInTold ?? []), { id: t.id, ...(t.ref ? { ref: t.ref } : {}), day: t.date as IsoDay }].slice(-200);
}

export interface MoneyInNote {
  text: string;
  /** What it goes as on WhatsApp outside the 24-hour window, or null (then it waits for the window). */
  template: TemplateCall | null;
  /** The note went (or may have): every payment it covered is marked told, so none is told again. */
  done: () => void;
}

/** Who a payment in came from, as a payment list shows it; undefined when the bank gives nothing worth saying. */
function fromOf(t: Txn): string | undefined {
  const who = personOf(t) ?? shownName(t);
  const name = who.replace(/[*_`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40).trim();
  return name && name !== 'Bank transfer' ? name : undefined;
}

/**
 * The note due now, or null. Payments that can never be told (gone, too old, not money in, a move between their own accounts,
 * already told) are dropped from the waiting list here. Nothing is marked told until `done`.
 */
export function moneyInDue(state: UserState, now: Date): MoneyInNote | null {
  const flags = state.flags;
  const waiting = flags.moneyInFresh ?? [];
  if (waiting.length === 0) return null;
  // Turned off (or the switch): what waited is forgotten, so turning it back on never brings old payments up.
  if (!wants(state, 'money_in')) { delete flags.moneyInFresh; return null; }
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const oldest = addDays(today, -MONEY_IN_NEWS_DAYS);
  const byId = new Map(refresh(state, now).analysis.txns.map((t) => [t.id, t]));
  const due: Txn[] = [];
  const keep: string[] = [];
  for (const id of waiting) {
    const t = byId.get(id);
    if (!t || t.date < oldest) continue; // gone (its booked copy took its place), or too old to be news
    // FAIL-SAFE (a rule reading a bank payment): the engine's own reading decides what is money coming in.
    if (t.amount <= 0 || t.type === 'transfer_own' || t.type === 'cash_manual' || t.category === 'Savings' || told(state, t)) continue;
    keep.push(id);
    if (t.date <= today) due.push(t); // (dated ahead of the person's day, a clock oddity: it waits for its day)
  }
  if (keep.length === 0) delete flags.moneyInFresh;
  else if (keep.length !== waiting.length) flags.moneyInFresh = keep;
  if (due.length === 0) return null;
  due.sort((a, b) => b.amount - a.amount || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const text = copy.moneyInNote(due.map((t) => ({
    amount: t.amount, from: fromOf(t), refund: t.type === 'refund', day: t.date as IsoDay, pending: t.pending === true,
  })), today);
  // Owner, 3 Dec 2026: what it goes as on WhatsApp outside the 24-hour window (the same amounts to the penny, the same names).
  const template = moneyInTemplate(
    due.map((t) => ({ amount: formatExact(t.amount), from: fromOf(t), refund: t.type === 'refund' })),
    formatExact(due.reduce((s, t) => s + t.amount, 0)),
  );
  return {
    text,
    template,
    done: () => {
      const covered = new Set(due.map((t) => t.id));
      const recent = (flags.moneyInTold ?? []).filter((n) => n.day >= addDays(today, -TOLD_KEEP_DAYS));
      flags.moneyInTold = [...recent, ...due.map((t) => ({ id: t.id, ...(t.ref ? { ref: t.ref } : {}), day: t.date as IsoDay }))].slice(-200);
      const rest = (flags.moneyInFresh ?? []).filter((id) => !covered.has(id));
      if (rest.length > 0) flags.moneyInFresh = rest; else delete flags.moneyInFresh;
    },
  };
}

/** Sends the note when one is due and may go now (see the top), and returns what it sent. The caller saves the state. */
export async function sendMoneyIn(deps: Deps, state: UserState, now: Date): Promise<OutboundMessage[]> {
  if (!notifyPrefsOn()) return [];
  const flags = state.flags;
  if ((flags.moneyInFresh ?? []).length === 0) return []; // (every tick passes here: nothing is worked out unless something waits)
  const { profile } = state;
  if (profile.stopped || profile.paused || isLinking(state) || updatesStopped(profile, now) || bankLocked(state, now)) return [];
  const tz = timeZoneFor(profile);
  if (isQuietHours(now, tz)) return [];
  const wait = flags.moneyInWaitUntil ? Date.parse(flags.moneyInWaitUntil) : NaN;
  if (Number.isFinite(wait) && wait > now.getTime()) return [];
  const today = toLocalIsoDay(now, tz);
  const count = flags.moneyInDay === today ? Math.max(0, flags.moneyInCount ?? 0) : 0;
  if (count >= MONEY_IN_PER_DAY) return [];
  const route = deps.send.route?.(profile.userId) ?? { via: 'free' as const };
  // WhatsApp with the 24-hour window closed, for a dormant number: only its hidden form may go and that has no template. It waits (not tried).
  if (route.via === 'template' && isDormant(state, now)) return [];
  const note = moneyInDue(state, now);
  if (!note) return [];
  // Owner, 3 Dec 2026: WhatsApp with the window closed: it goes as its approved template, which is outside the one-a-day limit (they
  // asked to be told). In private mode what goes is the hidden template, under the daily limit. No template for these figures, no
  // approved id yet, or the day's limit: it waits for the window (not tried), as before.
  if (route.via === 'template') {
    const name = note.template ? (privateModeOn(state) ? hiddenTemplateFor('money_in')?.name : note.template.name) : undefined;
    if (!name || !route.ready(name) || (route.usedToday && !outsideDailyLimit(name))) return [];
  }
  // Security S4.5 (DORMANT_GUARD=1 only): a dormant number gets the hidden form. S4.4 (private mode only): the hidden form, and the
  // real note is held for the person's next text.
  const hidden = isDormant(state, now);
  const tplOpts = hidden ? undefined : templateOpts(note.template);
  const priv = hidden ? null : privateProactive(state, now, 'money_in', heldOfKind('money_in', note.text), tplOpts);
  const opts = priv ? priv.opts : tplOpts;
  const body = hidden ? hiddenFormText('money_in') : priv ? priv.text : note.text;
  const m = opts ? await deps.send(profile.userId, 'money_in', body, opts) : await deps.send(profile.userId, 'money_in', body);
  if (deliveryNotSent(m)) {
    flags.moneyInWaitUntil = new Date(now.getTime() + MONEY_IN_RETRY_MS).toISOString();
    deps.log?.(`${maskUserId(profile.userId)}: money_in not sent (${m.delivery?.status}): kept`);
    return [m];
  }
  if (priv) priv.hold();
  note.done();
  delete flags.moneyInWaitUntil;
  flags.moneyInDay = today;
  flags.moneyInCount = count + 1;
  return [m];
}
