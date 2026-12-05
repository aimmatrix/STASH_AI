// A number is trusted on an app only once its owner has texted Stash first on that app (task 3.2).
//
// Anyone can type anyone's number into a sign-up form, so a sign-up alone never lets Stash text that number. The proof is
// an inbound message from the number, which only the owner's phone can send: recordInbound (transport/outbox.ts) stamps
// lastInboundAt (WhatsApp) or lastIMessageAt (iMessage) for exactly those, and nothing else sets them. So "has texted first"
// is "that stamp exists". Accounts saved before this rule keep working the same way: whoever has texted has a stamp.
import type { Channel, OutboundKind, UserState } from '../types';
import { betaOpen, founderList, isFounder, type FounderEnv, type FounderProfile } from '../billing/founders';

export function hasTextedFirst(state: UserState, channel: Channel): boolean {
  return Boolean(channel === 'imessage' ? state.flags.lastIMessageAt : state.flags.lastInboundAt);
}

/** SECOND_APP_NOTICE_ENABLED: on only when exactly '1' (security review, 5 Dec 2026). */
export function secondAppNoticeOn(env: Record<string, string | undefined> = process.env): boolean {
  return env.SECOND_APP_NOTICE_ENABLED === '1';
}

/**
 * Security review, 5 Dec 2026: the app this number already texts Stash on, when a text now arriving on `channel` would be its FIRST on
 * that app; otherwise null (the simulator, an app it has texted on before, or a number that has texted on neither). Call it before
 * recordInbound stamps the text. FAIL-SAFE: unsure means null (nothing is said).
 */
export function firstAppOf(state: UserState, channel: Channel | 'simulator'): Channel | null {
  if (channel !== 'whatsapp' && channel !== 'imessage') return null;
  if (hasTextedFirst(state, channel)) return null;
  const other: Channel = channel === 'imessage' ? 'whatsapp' : 'imessage';
  return hasTextedFirst(state, other) ? other : null;
}

/**
 * The messages a new sign-up queues up (the welcome and the first question, or the intro and the bank link). To a number that has
 * not texted yet they are HELD and go the moment it does. Every other kind (alerts, reviews, reminders, pay links, replies)
 * is not sent at all to such a number: nothing proactive ever reaches a number that has not texted first.
 */
export const SIGN_UP_KINDS: ReadonlySet<OutboundKind> = new Set<OutboundKind>(['welcome', 'question', 'intro', 'link']);

/** The value in ALLOWED_WHATSAPP_NUMBERS / ALLOWED_IMESSAGE_NUMBERS that opens the app to everyone who has signed up (task 8.2). */
export const ALLOW_ALL = '*';
const E164 = /^\+\d{8,15}$/;

/**
 * An app's allow-list. It is the listed numbers (an array, as before, so every `allowList(env).includes(phone)` keeps working), plus `all`:
 * true when the setting holds the single entry `*`, alone or among numbers. With `all`, `includes` is true for any full international number,
 * so the allow-list no longer narrows who may be texted; what still stands is everything else on the way out: an account must exist (a
 * send is always to a user id), the number must have texted Stash first (trust above), STOP, quiet hours and the daily rule. Who may be
 * ANSWERED when they text in, and who may sign up, is decided at those two doors (server/inbound.ts admitInbound, the sign-up route), which
 * also apply the beta gate.
 * FAIL-SAFE: only the exact entry `*` opens the list; `**`, `all`, `+*` or an empty value do not (unset = nobody, as before), and `includes`
 * never matches something that is not a whole E.164 number.
 */
export class AllowList extends Array<string> {
  // Private, so it is not an own key: a list without `*` still equals the plain array of its numbers.
  #all = false;
  /** True when the setting holds `*`. */
  get all(): boolean { return this.#all; }
  /** Only parseAllowList calls this. */
  openToAll(): void { this.#all = true; }
  override includes(phone: string, fromIndex?: number): boolean {
    if (this.#all && typeof phone === 'string' && E164.test(phone)) return true;
    return super.includes(phone, fromIndex);
  }
}

/** A comma list ("07700 900123, +14155550100, *") into an AllowList, each entry normalised with `normalise`. */
export function parseAllowList(raw: string | undefined, normalise: (s: string) => string): AllowList {
  const list = new AllowList();
  for (const part of (raw ?? '').split(',')) {
    const s = part.trim();
    if (s === ALLOW_ALL) { list.openToAll(); continue; }
    const p = normalise(s);
    if (p.length > 0) list.push(p);
  }
  return list;
}

/**
 * THE admission rule (task 8.2), one function for both directions: a text coming in (server/inbound.ts admitInbound, the sign-up route)
 * and every message going out (transport/index.ts, the last gate). A number written in the list by hand: yes (the owner's pick). `*`:
 * from LAUNCH_DATE anyone; while the beta is on (betaOpen) only a founder (isFounder: by phone, and by email only if
 * FOUNDER_MATCH_BY_EMAIL). Otherwise no.
 * FAIL-SAFE: unsure (no buyers list, an odd LAUNCH_DATE keeps the beta on) means not let in; a number inbound would not let in is never
 * texted proactively either.
 */
export function allowListAdmits(env: FounderEnv, list: AllowList, phone: string, who: FounderProfile, now: Date): boolean {
  if (list.indexOf(phone) >= 0) return true;
  if (!list.all || !E164.test(phone)) return false;
  if (!betaOpen(now, env)) return true;
  return isFounder(who, founderList(env, now.getTime()));
}
