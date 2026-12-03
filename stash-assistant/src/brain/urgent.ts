// Run 8 task 17.1 (owner question 147), URGENT_NOTES_ENABLED=1 only. Three kinds of message no longer wait to ride another message:
// "Max paid £30 for dinner." (split_paid), "£30 came in from A SMITH. Is this from Max? I'll mark it paid." (split_check), and an owed
// reminder (owe_reminder, task 17.3 adds its source to urgentDue). Each goes as its own message:
//   - inside the WhatsApp 24-hour window (or on any channel with no window): at once, as free text;
//   - in quiet hours: when quiet hours end (the first scheduler tick or slot after them);
//   - outside the window: only as its approved template (stash_split_paid, stash_split_check, stash_owe_reminder); until a template id
//     (SID) is set, or when today's one template has gone, it waits and goes first thing the next time the window opens;
//   - never dropped (SPLIT_NOTE_DAYS does not apply to them), at most URGENT_PER_DAY (3) a person a day; the rest wait a day.
// They are not proactive messages under the daily rule (they never use the day's one message), like an over-alert. A send that certainly
// did not go (deliveryNotSent) is not marked told, and the next try waits URGENT_RETRY_MS so a refusal never repeats every minute.
// Called after new transactions land (brain/events.ts afterNewTxns), at every scheduler slot and every real-clock tick (scheduler.ts).
// With the switch unset this returns at once and changes nothing.
// DECISION (task 17.3, accepted by the orchestrator in review round 1): owe reminders go on OWE_ENABLED=1 alone. The brief put the
// owed reminder under URGENT_NOTES_ENABLED, but then a "Remind you then?" yes would never be kept with that switch off.
// Run 8 task 17.3 (OWE_ENABLED=1): the owed reminder (owe_reminder) and "Looks like you paid Jay £20. Mark it done?" (a 'question', window
// only: no template) go through this sender too, so with OWE_ENABLED=1 it runs even when URGENT_NOTES_ENABLED is unset (then it sends
// the owe notes only; the split notes keep riding as in run 7). With both switches unset it returns at once and changes nothing.
//
// PRIVACY: nothing here logs a name, a payer, an amount or a key: a log line names the kind and the delivery status only.
import type { Deps, OutboundKind, OutboundMessage, TemplateCall, UserState } from '../types';
import { oweOn, urgentNotesOn } from '../features';
import { isQuietHours, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { deliveryNotSent, outsideDailyLimit, templateOpts } from '../transport/templates';
import { maskUserId } from '../log';
import { isLinking } from './linking';
import { updatesStopped } from './trial';
import { bankLocked } from './bankRequired';
import { splitUrgentDue } from './splitPaid';
import { oweUrgentDue } from './oweTurn';
import { largeNoteDue } from './largePaymentTurn';
import { isDormant } from '../lock/dormant';
import { hiddenFormText, hiddenTemplateFor } from '../lock/hiddenForm';
import { heldOfKind, privateModeOn, privateProactive } from '../lock/privateMode';

/** At most this many urgent notes a person a (local) day, all kinds together. */
export const URGENT_PER_DAY = 3;
/** After a send that certainly did not go (refused, no window and no template), the next try waits this long. */
export const URGENT_RETRY_MS = 60 * 60 * 1000;

export interface UrgentNote {
  kind: Extract<OutboundKind, 'split_paid' | 'split_check' | 'owe_reminder' | 'question' | 'large_payment'>;
  text: string;
  /** Its template outside the window, or null (then it only goes inside the window). */
  template: TemplateCall | null;
  /** The message went (or may have: a timeout counts as told): mark it told so it never goes twice. */
  sent: (m: OutboundMessage) => void;
}

/** Every urgent note due now, in the order they go. */
function urgentDue(deps: Deps, state: UserState, now: Date): UrgentNote[] {
  return [...(urgentNotesOn() ? splitUrgentDue(state, now, deps) : []), ...oweUrgentDue(state, now), ...(urgentNotesOn() ? largeUrgentDue(state, now) : [])];
}

/**
 * Run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 with URGENT_NOTES_ENABLED=1; either unset, nothing): the big payment note as its own message,
 * at once, under the rules above (quiet hours, STOP, pause, the lock, the free week, the window and its template, URGENT_PER_DAY).
 */
function largeUrgentDue(state: UserState, now: Date): UrgentNote[] {
  const note = largeNoteDue(state, now);
  return note ? [{ kind: 'large_payment', text: note.text, template: note.template, sent: () => note.done() }] : [];
}

/** Sends what is due (see the top), and returns the messages it sent. The caller saves the state. */
export async function sendUrgent(deps: Deps, state: UserState, now: Date): Promise<OutboundMessage[]> {
  if (!urgentNotesOn() && !oweOn()) return [];
  const { profile } = state;
  // Run 8 task 18.1 (BANK_REQUIRED=1 only; unset, bankLocked is never true): nothing goes after a broken link's grace period. An owed
  // reminder whose day passed meanwhile goes after the re-link (brain/oweTurn.ts oweUrgentDue: remindOn on or before today).
  if (profile.stopped || profile.paused || isLinking(state) || updatesStopped(profile, now) || bankLocked(state, now)) return [];
  const tz = timeZoneFor(profile);
  if (isQuietHours(now, tz)) return [];
  const flags = state.flags;
  const wait = flags.urgentWaitUntil ? Date.parse(flags.urgentWaitUntil) : NaN;
  if (Number.isFinite(wait) && wait > now.getTime()) return [];
  const today = toLocalIsoDay(now, tz);
  let count = flags.urgentDay === today ? Math.max(0, flags.urgentCount ?? 0) : 0;
  const out: OutboundMessage[] = [];
  while (count < URGENT_PER_DAY) {
    const route = deps.send.route?.(profile.userId) ?? { via: 'free' as const };
    // Outside the window: only its approved template, one a day. A note that cannot go now waits for the window (not tried, nothing
    // recorded) and is skipped, so it never holds back a later note that can go (task 17.3 review round 1, finding 2: a window-only
    // "Mark it done?" held back every owed reminder; a split note without its template held back the ones behind it).
    // Security S4.4 (private mode only): outside the window what goes is the hidden template, so that is the one that must be approved.
    const hiddenName = (n: UrgentNote): string | undefined => (privateModeOn(state) ? hiddenTemplateFor(n.kind)?.name : undefined);
    const canGo = (n: UrgentNote): boolean => {
      if (route.via !== 'template') return true;
      if (!n.template) return false;
      const name = hiddenName(n) ?? n.template.name;
      return (!route.usedToday || outsideDailyLimit(name)) && route.ready(name);
    };
    const note = urgentDue(deps, state, now).find(canGo);
    if (!note) break;
    // Security S4.5 (DORMANT_GUARD=1 only; unset, isDormant is false): a dormant number gets the hidden form and no template.
    const hidden = isDormant(state, now);
    let opts = hidden ? undefined : templateOpts(note.template);
    let text = hidden ? hiddenFormText(note.kind) : note.text;
    // Security S4.4 (private mode only; otherwise null): the hidden form, the real note held for the person's next text.
    const priv = hidden ? null : privateProactive(state, now, note.kind, heldOfKind(note.kind, note.text), opts);
    if (priv) { text = priv.text; opts = priv.opts; }
    const m = opts ? await deps.send(profile.userId, note.kind, text, opts) : await deps.send(profile.userId, note.kind, text);
    if (priv && !deliveryNotSent(m)) priv.hold();
    out.push(m);
    if (deliveryNotSent(m)) {
      flags.urgentWaitUntil = new Date(now.getTime() + URGENT_RETRY_MS).toISOString();
      deps.log?.(`${maskUserId(profile.userId)}: urgent ${note.kind} not sent (${m.delivery?.status}): kept`);
      break;
    }
    note.sent(m);
    count += 1;
    flags.urgentDay = today;
    flags.urgentCount = count;
  }
  return out;
}
