// P4 audit: the recovery reply every S6.4 notice names ("Not you? Reply NOT ME."). PASSKEY_ENABLED=1 only: unset, nothing here is read
// or written (brain/lockTurn.ts notMeTurn returns false before reading anything, and HELP is exactly as before).
//
// Why it exists: without it, whoever holds the unlocked phone (or a forwarded "add face id" link) could add THEIR passkey to an account
// that has none (the create ceremony is unsigned: the server cannot tell whose phone made it). The owner could not remove it ("remove face
// id" needs a check with that very passkey), and after PASSKEY_TRUST_MS it passes every STRONG_ACTION (lock/strength.ts): new payback
// details at once, the export, a private-mode reveal, private mode off. 'private_on' is not strong, so the same person could also turn
// private mode on at once and lock the owner out of their own figures.
//
// What NOT ME does. It only ever CANCELS or UNDOES what is not yet in force; it never applies, shows or reveals anything:
//   - a waiting payback change is discarded (lock/payeeChange.ts undoPayeeChange; confirmed details are never touched);
//   - every live verify link of the person ends, with any challenge issued for it (so a link already handed to someone else is dead);
//   - every passkey that is NOT strong now (lock/strength.ts strongCredential: younger than PASSKEY_TRUST_MS and not added from the
//     bank-link page, or with an unreadable time) is removed. A strong passkey is never removed.
//   - send money (security audit 16 Nov; SEND_MONEY_ENABLED=1 too, unset: nothing of it is read or written): a send waiting for its YES
//     is dropped, and every saved person to pay younger than PASSKEY_TRUST_MS (sendPayees[].at; brain/sendMoneyTurn.ts names each new one
//     with "A new person to pay was saved. Not you? Reply NOT ME.") is removed: the same window in which a new Face ID is not yet in
//     force. An older payee, or one with no readable time (saved before this), is never removed, and a payment already handed to the bank
//     is never touched or claimed stopped (only the person's bank can stop that). The reply then names people to pay (NOT_ME_DONE_SEND).
// What it deliberately does NOT do:
//   - turn private mode off. With the young passkeys gone, private mode stays reachable: a reveal or "private mode off" link for someone
//     with no passkey adds one on the page, and once that passkey is PASSKEY_TRUST_MS old it passes (the same wait any new Face ID has).
//     So private mode is never left unreachable, and turning it off here would hand the phone holder the owner's figures (below).
//   - anything to a strong passkey, confirmed payback details, the dormancy, the bank, the export count or the record's existence.
//
// THE ABUSE DIRECTION, and the trade-off accepted (owner question): NOT ME is a text from the number, so the phone holder can send it too.
// What they gain: they can strip the owner's OWN passkey while it is younger than PASSKEY_TRUST_MS (one made from a chat "add face id" or
// on a risky link), discard the owner's waiting payback change, and end the owner's open links. None of those moves money or shows data:
// a young passkey cannot pass a strong action anyway, the old confirmed payback details stay in force, and the owner asks for a new link.
// The one real cost: once the owner's young passkey is gone the account has no passkey, so the holder could add theirs without a step-up.
// That passkey is itself young, the owner is told ("Face ID was added... Reply NOT ME."), and the owner's NOT ME removes it again, at any
// time inside the same PASSKEY_TRUST_MS in which it could not yet do anything. Without NOT ME the holder's passkey simply wins after 12
// hours with no way back, so the reply is the better side of the trade. A passkey from the bank-link page ('bank_link', the bank's own
// sign-in had just proved the person) is strong at once and is never stripped, so that is the way to be safe from the first minute.
// Send money adds one more thing the holder can strip: a person to pay the OWNER saved in the last PASSKEY_TRUST_MS. That moves no money
// and shows nothing; the cost is the owner typing that payee's details again at their next send. In return the holder's own "Mum" (or
// "Мum") pointing at their account, saved after one YES on the unlocked phone, can be removed by the owner for the same 12 hours.
// Accepted limit: once a holder's passkey is older than PASSKEY_TRUST_MS NOT ME cannot remove it (a strong passkey is never removed by a
// text, or the holder could strip the owner's strong one just as easily). Getting out of that needs a stronger proof than a text (the
// bank's own sign-in): an owner question, not built here.
//
// Rate limit: the cancelling always runs (FAIL-SAFE: holding it back would let a phone holder use up the owner's recovery), but the reply
// line is sent at most NOT_ME_REPLIES_PER_DAY times in a rolling 24 hours; past that the text is handled with no reply, so a script
// sending NOT ME cannot make Stash send without limit.
import type { IsoTime, UserState } from '../types';
import { sendMoneyOn } from '../features';
import { passkeyOn } from './config';
import { PASSKEY_TRUST_MS, strongCredential } from './strength';
import { undoPayeeChange } from './payeeChange';
import * as copy from '../copy/security';
import { bookingsCancelled } from '../copy/sendMoney';
import { bookedChanged } from '../brain/sendWhen';

type Env = Record<string, string | undefined>;

const HOUR = 60 * 60 * 1000;
/** How long after a notice HELP gains the NOT ME line (and a bare NOT ME is read as the reply even with nothing left to cancel). */
export const NOT_ME_WINDOW_MS = 24 * HOUR;
/** Replies to NOT ME in a rolling 24 hours; past this the cancelling still runs, with no reply. */
export const NOT_ME_REPLIES_PER_DAY = 3;
const NOT_ME_RATE_WINDOW_MS = 24 * HOUR;

/** The whole message, as brain/rules.ts normaliseText leaves it: "NOT ME", "not me!", "that wasn't me", "it wasnt me". */
const NOT_ME_RE = /^(?:not me|(?:that|it|this) (?:wasn'?t|was not) me|wasn'?t me|it'?s not me|that'?s not me)$/;

export const isNotMeText = (normalised: string): boolean => NOT_ME_RE.test(normalised);

const within = (iso: string | undefined, now: Date, ms: number): boolean => {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) && now.getTime() - t >= 0 && now.getTime() - t <= ms;
};

/**
 * A notice naming NOT ME went to this person in the last NOT_ME_WINDOW_MS. Read from the person's own outbox: every such notice is one of
 * this run's fixed lines ending with copy.NOTICE_NOT_YOU's words (copy/security.ts), so this compares Stash's own words, never theirs.
 */
export function recentNotice(state: UserState, now: Date): boolean {
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    const m = state.outbox[i]!;
    if (m.kind === 'reply' && within(m.at, now, NOT_ME_WINDOW_MS) && m.text.endsWith(copy.NOTICE_NOT_YOU)) return true;
  }
  return false;
}

/**
 * A saved person to pay is young: saved less than PASSKEY_TRUST_MS ago (a time ahead of now counts as young). No time, or one that does
 * not read, is old: entries saved before the time was kept are never removed.
 */
export function youngPayee(p: { at?: string }, now: Date): boolean {
  const t = Date.parse(p.at ?? '');
  return Number.isFinite(t) && now.getTime() - t < PASSKEY_TRUST_MS;
}

/**
 * Something NOT ME could cancel is there now: a waiting payback change, a passkey that is not strong, or (SEND_MONEY_ENABLED=1) a young
 * saved person to pay.
 */
export function somethingToCancel(state: UserState, now: Date, env: Env = process.env): boolean {
  return !!state.payeeChange || (state.passkey?.creds ?? []).some((c) => !strongCredential(c, now))
    || (sendMoneyOn(env) && (state.sendPayees ?? []).some((p) => youngPayee(p, now)));
}

export interface NotMeResult {
  /** The text is the NOT ME reply for this person (false: read it as usual). */
  handled: boolean;
  /** The one line to send, or null (the rate limit was reached: handled with no reply). */
  reply: string | null;
}

/**
 * The NOT ME reply. Read as the reply only when a notice went out in the window or there is something to cancel (otherwise "not me" is
 * an ordinary message, read as usual, so an everyday flow is untouched). Mutates `state` (the caller saves it).
 */
export function notMe(state: UserState, normalised: string, now: Date, env: Env = process.env): NotMeResult {
  if (!passkeyOn(env) || !isNotMeText(normalised)) return { handled: false, reply: null };
  if (!recentNotice(state, now) && !somethingToCancel(state, now, env)) return { handled: false, reply: null };
  undoPayeeChange(state);
  // Security audit (16 Nov, send money): a send waiting for its YES is not in force (nothing exists at Plaid before the YES), so it goes
  // too. A payment already handed to the bank is never touched or claimed stopped: only the person's bank can stop that.
  if (state.flow?.type === 'send_money') state.flow = undefined;
  // The same audit (SEND_MONEY_ENABLED=1 only): people to pay saved in the last PASSKEY_TRUST_MS go; an older one is never touched.
  const send = sendMoneyOn(env);
  if (send && state.sendPayees) {
    state.sendPayees = state.sendPayees.filter((p) => !youngPayee(p, now));
    if (state.sendPayees.length === 0) delete state.sendPayees;
  }
  // Production readiness (R2-4): payments booked for later (whoever booked them) are cancelled too, and the reply says how many.
  let booked = 0;
  for (const b of state.scheduledSends ?? []) if (b.status === 'waiting') { b.status = 'cancelled'; booked += 1; }
  if (booked > 0) bookedChanged();
  delete state.verifyLinks;
  if (state.passkey) {
    delete state.passkey.challenge;
    state.passkey.creds = state.passkey.creds.filter((c) => strongCredential(c, now));
    // No passkey left: the record goes as "remove face id" leaves it (a later "add face id" makes a fresh user handle).
    if (state.passkey.creds.length === 0) delete state.passkey;
  }
  const lock = (state.lock ??= {});
  const recent = (lock.notMeAt ?? []).filter((a) => within(a, now, NOT_ME_RATE_WINDOW_MS));
  const done = send ? copy.NOT_ME_DONE_SEND : copy.NOT_ME_DONE;
  const reply = recent.length < NOT_ME_REPLIES_PER_DAY ? (booked > 0 ? `${done}\n${bookingsCancelled(booked)}` : done) : null;
  lock.notMeAt = [...recent, now.toISOString() as IsoTime].slice(-NOT_ME_REPLIES_PER_DAY);
  return { handled: true, reply };
}

/** HELP's usual reply, with one last line naming NOT ME while a notice went out in the window. PASSKEY_ENABLED unset: `help` exactly. */
export function helpWithNotMe(state: UserState, help: string, now: Date, env: Env = process.env): string {
  if (!passkeyOn(env) || !recentNotice(state, now)) return help;
  return `${help}\n${copy.NOT_ME_HELP_LINE}`;
}
