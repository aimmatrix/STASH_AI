// Security run S4.4: private mode, opt-in, for people who want more. It exists only with PASSKEY_ENABLED=1 (it needs Face ID); unset,
// privateModeOn is false for everyone and nothing here is read or written.
//
//   "private mode on"   -> one glance (brain/privateTurn.ts; Face ID is added on the spot when they have none: adding counts, S4.3)
//   "private mode off"  -> a risky action (lock/risky.ts 'private_off'): a check first
// While it is on:
//   - LOCKED_TOPICS are answered with one line and a /verify link; the answer the person would have got is sealed in that link's payload
//     (inside their encrypted record, single use, gone with the link) and shown on the page only after the check (revealLine).
//     WHICH replies are locked is decided by the router from WHO produced the answer (brain/router.ts sayLocked: the balance turn, the
//     bank list, a list of single payments, the "how did you work that out" money-in breakdown), never by reading the final text and
//     never by a model. A model reply is built from a context with the locked figures left out (brain/context.ts, brain/prompt.ts).
//   - proactive messages go in the hidden form (lock/hiddenForm.ts). The real message is held here (sealed in the record) and the
//     person's next text inside HIDDEN_REPLY_WINDOW_MS releases it as a reply: the open parts in chat, a locked part as one link line.
//
//   - a question Stash asks about one of their payments (every Question: income, one-off, merchant, subscription, split check...) names
//     the payer or shop and the amount, so in chat it is one line and a link ("Quick one about one of your payments..."); the person
//     reads it on the page and answers in chat as usual. The answer's acknowledgement drops its note (which names the payer).
// FAIL-SAFE (showing data: when unsure, do not show it): a reply whose content the router cannot classify for a person in private mode
// goes behind the link ('unclassified'); no link can be made -> PRIVATE_LOCKED_LATER, never the answer; a held message whose time cannot
// be read is dropped, never released. A dormant number (S4.5) is answered by brain/dormantTurn.ts before any of this: it never gets a
// release, only the verify line.
import type { Deps, IsoTime, OutboundKind, PrivateHeld, SendOptions, UserState, VerifyLinkRecord } from '../types';
import type { PartKind } from '../scheduler/proactive';
import { passkeyOn } from './config';
import { createVerifyLink, pruneVerifyLinks } from './verifyLink';
import { hiddenFormText, hiddenTemplateFor } from './hiddenForm';
import * as copy from '../copy/security';

type Env = Record<string, string | undefined>;

/**
 * S4.4's one named list (owner question C1 / D5 cover it). Default, as the brief names them:
 *   balance       the bank balance
 *   payments      a list of individual bank payments (shop and amount rows, as opposed to totals)
 *   income        pay and income amounts
 *   payee_details stored payback details in full
 *   bank_list     the linked bank list
 * Still answered in chat (not here, on purpose): what is left to spend, week and category totals, goals, logging a spend, bills.
 */
export const LOCKED_TOPICS = ['balance', 'payments', 'income', 'payee_details', 'bank_list'] as const;
export type LockedTopic = (typeof LOCKED_TOPICS)[number];
/** A reply the router marks as locked: one of LOCKED_TOPICS, or one it cannot classify (FAIL-SAFE: behind the link). */
export type ReplyLock = LockedTopic | 'unclassified' | 'question';

/**
 * Proactive kinds that ARE a question about one of their payments: held as a question (released as copy.privateQuestion's line), so
 * the person can still answer it in chat. FAIL-SAFE: every Question names a payer or shop and an amount, so all of them are treated so.
 */
export const QUESTION_KINDS: ReadonlySet<OutboundKind> = new Set<OutboundKind>(['question', 'split_check']);

/** How long after the hidden form the person's next text still releases the held message. */
export const HIDDEN_REPLY_WINDOW_MS = 12 * 60 * 60 * 1000;
/** The most held messages kept at once (the day's one message plus urgent notes); a new one past this drops the oldest. */
export const PRIVATE_HELD_MAX = 5;
/** The most live reveal links at once, so a burst of locked questions never pushes out a risky action's link (VERIFY_LINKS_MAX is 5). */
export const REVEAL_LINKS_MAX = 3;

/** Proactive kinds that are a locked topic as a whole (events.ts, urgent.ts and single-kind scheduler sends). */
export const LOCKED_KINDS: Partial<Record<OutboundKind, LockedTopic>> = {
  income_landed: 'income',   // "Your pay of £1,840 from ACME landed"
  large_payment: 'payments', // "£240 went to Currys today"
  split_check: 'payments',   // "£30 came in from A SMITH. Is this from Max?": one bank row
  money_in: 'payments',      // "£50 came in from Junaid Dikko.": one bank row (NOTIFY_PREFS_ENABLED=1)
};

/** Parts of the day's composed message that are a locked topic (scheduler/proactive.ts PartKind). */
export const LOCKED_PARTS: Partial<Record<PartKind, LockedTopic>> = {
  income: 'income',
  large_payment: 'payments',
};

/** Is private mode on for this person? Never with PASSKEY_ENABLED unset (then the page that would show a locked answer does not exist). */
export function privateModeOn(state: UserState, env: Env = process.env): boolean {
  return passkeyOn(env) && typeof state.lock?.privateSince === 'string' && state.lock.privateSince !== '';
}

/** The check passed: private mode is on from now. Mutates `state` (the caller saves it). */
export function turnPrivateOn(state: UserState, now: Date): void {
  state.lock = { ...(state.lock ?? {}), privateSince: now.toISOString() as IsoTime };
}

/** The check passed: private mode is off. Messages already held stay held: the person's next text still releases them. */
export function turnPrivateOff(state: UserState): void {
  if (state.lock) delete state.lock.privateSince;
}

/**
 * The one chat line for a locked answer: `text` (what the person would have been told) is sealed in a new reveal link's payload and
 * shown only on the page after the check. Mutates `state` (the caller saves it). FAIL-SAFE: no link -> PRIVATE_LOCKED_LATER.
 */
export function revealLine(
  deps: Pick<Deps, 'clock' | 'baseUrl'>, state: UserState, text: string, line: (url: string) => string = copy.privateLocked, env: Env = process.env,
): string {
  pruneVerifyLinks(state, deps.clock.now());
  const reveals = (state.verifyLinks ?? []).filter((l) => l.action === 'reveal');
  while (reveals.length >= REVEAL_LINKS_MAX) {
    const old = reveals.shift();
    state.verifyLinks = (state.verifyLinks ?? []).filter((l) => l !== old);
  }
  const url = createVerifyLink(deps, state, 'reveal', { text }, env);
  return url ? line(url) : copy.PRIVATE_LOCKED_LATER;
}

/** The sealed answer a reveal link carries, or null (any other link, or none sealed). */
export function revealTextOf(link: Pick<VerifyLinkRecord, 'action' | 'payload'>): string | null {
  const text = link.action === 'reveal' ? link.payload?.text : undefined;
  return typeof text === 'string' && text !== '' ? text : null;
}

// ---- proactive messages ------------------------------------------------------------------------------------------------------------

/** A message as it would have gone, split into what may be said in chat and what is a locked topic. */
export interface HeldParts { open?: string; locked?: string; question?: string }

/** A single-kind message: a question (QUESTION_KINDS), all of it locked (LOCKED_KINDS), or all of it open. */
export function heldOfKind(kind: OutboundKind, text: string): HeldParts {
  if (QUESTION_KINDS.has(kind)) return { question: text };
  return LOCKED_KINDS[kind] ? { locked: text } : { open: text };
}

export interface HiddenSend {
  /** The hidden line to send instead. */
  text: string;
  /** Outside WhatsApp's window: the hidden template (none when the kind has no template form: then it is not sent, no_window). */
  opts?: SendOptions;
  /** Keep the real message for release. Call only when the hidden form was really sent (not refused or not tried). */
  hold: () => void;
}

/**
 * The hidden form of a proactive message for a person in private mode, or null (private mode off: send as before). `held` is the real
 * message; it is kept only once `hold` is called. The hidden form IS the day's message: the caller's one-a-day and quiet-hours rules
 * are unchanged.
 */
export function privateProactive(
  state: UserState, now: Date, kind: OutboundKind, held: HeldParts, opts?: SendOptions, env: Env = process.env,
): HiddenSend | null {
  if (!privateModeOn(state, env)) return null;
  const template = opts?.template ? hiddenTemplateFor(kind) : null;
  return {
    text: hiddenFormText(kind),
    ...(template ? { opts: { template } } : {}),
    hold: () => holdMessage(state, now, kind, held),
  };
}

const liveHeld = (h: PrivateHeld, now: Date): boolean => {
  const at = Date.parse(h.at);
  return Number.isFinite(at) && now.getTime() - at >= 0 && now.getTime() - at <= HIDDEN_REPLY_WINDOW_MS;
};

/**
 * A held message that is dropped unread (too old, or pushed out): a question it carried was marked asked when the hidden form went, but
 * the person never saw it, so it goes back to the queue (asked again on a later message) instead of being skipped as unanswered.
 */
function requeueUnseen(state: UserState, h: PrivateHeld): void {
  if (!h.question) return;
  for (const q of state.questions ?? []) {
    if (q.status === 'asked' && q.askedAt === h.at) { q.status = 'queued'; delete q.askedAt; }
  }
}

function holdMessage(state: UserState, now: Date, kind: OutboundKind, held: HeldParts): void {
  if (!held.open && !held.locked && !held.question) return;
  const lock = (state.lock ??= {});
  const list = (lock.privateHeld ?? []).filter((h) => liveHeld(h, now) || (requeueUnseen(state, h), false));
  list.push({
    at: now.toISOString() as IsoTime, kind, ...(held.open ? { open: held.open } : {}), ...(held.locked ? { locked: held.locked } : {}),
    ...(held.question ? { question: held.question } : {}),
  });
  while (list.length > PRIVATE_HELD_MAX) requeueUnseen(state, list.shift()!);
  lock.privateHeld = list;
}

/** The held messages still inside HIDDEN_REPLY_WINDOW_MS, oldest first; all of them (and any expired) are removed. Mutates `state`. */
export function takeHeld(state: UserState, now: Date): PrivateHeld[] {
  const list = state.lock?.privateHeld;
  if (!list) return [];
  delete state.lock!.privateHeld;
  const live = list.filter((h) => liveHeld(h, now));
  for (const h of list) if (!live.includes(h)) requeueUnseen(state, h);
  return live;
}
