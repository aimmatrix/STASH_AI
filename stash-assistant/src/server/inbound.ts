// One inbound text from any app, before the brain sees it.
import { handleInbound } from '../brain/router';
import { hasHeld, type Sender } from '../transport';
import { recordInbound } from '../transport/outbox';
import { isDeleteAskText, isOptOutInput, isStopText } from '../brain/stop';
import { betaOpen, founderList, isFounder, type FounderEnv, type FounderProfile } from '../billing/founders';
import { signUpFirst, waitlistFirst } from '../copy/replies';
import { imessageAllowList } from '../transport/loopmessage';
import { allowList } from '../transport/twilio';
import { allowListAdmits, type AllowList } from '../transport/trust';
import type { Deps, InboundMessage, Store } from '../types';
import { waitlistMode } from '../waitlist/holding';

/**
 * Someone's first text ("Hi Stash") releases the sign-up messages held for them since sign-up (the welcome and first
 * question, or the intro and bank link): it is their way of starting, not a question for the brain, and it is also what
 * makes their number trusted (recordInbound stamps it; transport/trust.ts). Everything else goes to the brain as usual.
 * If nothing could be sent (the app the held messages wait on is not set up for them), the text is read as normal.
 */
/**
 * Texts from one person are handled one at a time, in the order they arrived: two first texts at once ("Hi", "Stash") cannot both
 * release the held welcome, and a reply never overtakes the welcome. (flushHeld also claims what it sends, so this is a second lock.)
 */
const lanes = new WeakMap<object, Map<string, Promise<void>>>();

export function receiveInbound(
  deps: Deps,
  send: Pick<Sender, 'flushHeld'>,
  i: { userId?: string; phone?: string; text: string; channel: InboundMessage['channel'] },
): Promise<void> {
  const id = i.userId ?? (i.phone ? deps.store.findByPhone(i.phone)?.profile.userId : undefined);
  if (!id) return handleOne(deps, send, i);
  let lane = lanes.get(deps.store);
  if (!lane) { lane = new Map(); lanes.set(deps.store, lane); }
  const mine = lane;
  const run = (mine.get(id) ?? Promise.resolve()).catch(() => {}).then(() => handleOne(deps, send, i));
  mine.set(id, run);
  const clear = () => { if (mine.get(id) === run) mine.delete(id); };
  run.then(clear, clear);
  return run;
}

async function handleOne(
  deps: Deps,
  send: Pick<Sender, 'flushHeld'>,
  i: { userId?: string; phone?: string; text: string; channel: InboundMessage['channel'] },
): Promise<void> {
  const real = i.channel === 'imessage' || i.channel === 'whatsapp';
  const held = real && i.phone ? deps.store.findByPhone(i.phone) : undefined;
  // STOP and "delete my data" (and everything from someone who has stopped) are never the "first text" that releases held sign-up
  // messages: they go to the brain's first step, which drops the held messages instead (task 5.1).
  if (held && hasHeld(held) && !isOptOutInput(held, i.text)) {
    recordInbound(deps.store, deps.clock, held.profile.userId, i.text, i.channel);
    if ((await send.flushHeld(held.profile.userId)) > 0) return;
    await handleInbound(deps, { ...i, alreadyRecorded: true });
    return;
  }
  await handleInbound(deps, i);
}

// ---- who may come in (task 8.2) ------------------------------------------------------------------------------------------------------

/**
 * What happens to a text from `phone` on a real app, decided BEFORE the replay check, the rate limit and the brain:
 *  - 'brain'          read it as today;
 *  - 'signup_line'    no account: at most one short line a day with the sign-up address, nothing else (no account is made);
 *  - 'waitlist_line'  the beta is on and this is not a founder: at most one short line a day with the waitlist address, nothing else;
 *  - 'ignore'         nothing at all (an empty 200), as an unlisted number is today;
 *  - 'holding'        WAITLIST_MODE=1 (task 8.9): the holding path only (waitlist/holding.ts), for every number, never the brain.
 */
export type InboundDoor = 'brain' | 'signup_line' | 'waitlist_line' | 'ignore' | 'holding';

const E164 = /^\+\d{8,15}$/;

/** The app's allow-list (ALLOWED_WHATSAPP_NUMBERS or ALLOWED_IMESSAGE_NUMBERS; `*` opens it, transport/trust.ts). */
export function appAllowList(env: FounderEnv, app: 'whatsapp' | 'imessage'): AllowList {
  return app === 'imessage' ? imessageAllowList(env) : allowList(env);
}

/** Is the number written in the app's list by hand (not only let in by `*`)? Those are the owner's own picks and skip the beta gate. */
export function listedByHand(list: AllowList, phone: string): boolean {
  return list.indexOf(phone) >= 0;
}

/**
 * May this person in through the OPEN allow-list (`*`) right now? From LAUNCH_DATE on, anyone. While the beta is on (billing/founders.ts
 * betaOpen), only a founder: a paid-waitlist buyer matched EXACTLY by phone (by email only if FOUNDER_MATCH_BY_EMAIL), or someone with
 * `paidAt` only (isFounder).
 * Assumption F: a buyer is let in the moment they sign up or text in; Stash never messages them first.
 * FAIL-SAFE: unsure (no list, a read error keeps the last list, an odd LAUNCH_DATE keeps the beta on) means not a founder unless matched.
 */
export function openDoorLetsIn(env: FounderEnv, now: Date, who: FounderProfile): boolean {
  if (!betaOpen(now, env)) return true;
  return isFounder(who, founderList(env, now.getTime()));
}

/**
 * The door for one inbound text. With the app's list unset or a plain list of numbers this is exactly today's rule (listed: the brain;
 * not listed: ignored). Only `*` adds the two one-line answers, and only a number that is not listed by hand meets the beta gate.
 * A person who has texted STOP is never sent a line (their texts go to the brain only when they are let in, which handles START).
 * FAIL-SAFE: a number that is not a whole E.164 number is ignored; when unsure, nothing is created and nothing is sent.
 */
export function admitInbound(o: { env: FounderEnv; store: Store; now: Date; app: 'whatsapp' | 'imessage'; phone: string; text?: string }): InboundDoor {
  if (!E164.test(o.phone)) return 'ignore';
  // Task 8.9: in waitlist holding mode every whole number gets the same treatment, buyer or not, listed or not (the reply never shows
  // whether a number is on the waitlist). FAIL-SAFE: nothing reaches the brain; holding.ts sends at most one line per number, ever.
  if (waitlistMode(o.env)) return 'holding';
  const list = appAllowList(o.env, o.app);
  if (listedByHand(list, o.phone)) return 'brain';
  if (!list.all) return 'ignore';
  const account = o.store.findByPhone(o.phone);
  if (account) {
    if (allowListAdmits(o.env, list, o.phone, account.profile, o.now)) return 'brain';
    // STOP, START after a STOP, "delete my data" and its confirmation ALWAYS reach the brain from an existing account, let in or not:
    // opting out must never be swallowed (the brain records it; the sender lets only its 'optout' answer through to a number not let in).
    if (o.text !== undefined && isOptOutInput(account, o.text)) return 'brain';
    return account.profile.stopped ? 'ignore' : 'waitlist_line';
  }
  return openDoorLetsIn(o.env, o.now, { phone: o.phone }) ? 'signup_line' : 'waitlist_line';
}

/** A sign-up or waitlist address from env: an absolute http(s) URL, or null (FAIL-SAFE: no address = the line is not sent). */
function pageUrl(raw: string | undefined): string | null {
  const s = raw?.trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch { return null; }
}

/** SIGNUP_PAGE_URL: the public sign-up form (the marketing site). Unset = a number with no account gets no line at all. */
export function signupPageUrl(env: FounderEnv): string | null {
  return pageUrl(env.SIGNUP_PAGE_URL);
}

/** WAITLIST_PAGE_URL, else this server's own /waitlist page under PUBLIC_BASE_URL; null when neither is set. */
export function waitlistPageUrl(env: FounderEnv): string | null {
  const own = env.PUBLIC_BASE_URL?.trim() ? `${env.PUBLIC_BASE_URL.trim().replace(/\/+$/, '')}/waitlist` : undefined;
  return pageUrl(env.WAITLIST_PAGE_URL) ?? pageUrl(own);
}

/**
 * The one line for a door, or null when nothing should go. A user's sentence decides nothing here except one thing, and the safe
 * direction is silence: a STOP or "delete my data" text from someone without access gets no line at all.
 */
export function doorLine(env: FounderEnv, door: InboundDoor, text: string): string | null {
  if (door !== 'signup_line' && door !== 'waitlist_line') return null;
  if (isStopText(text) || isDeleteAskText(text)) return null;
  const url = door === 'signup_line' ? signupPageUrl(env) : waitlistPageUrl(env);
  if (!url) return null;
  return door === 'signup_line' ? signUpFirst(url) : waitlistFirst(url);
}
