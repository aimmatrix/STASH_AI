// Security run S4.3: the ONE way any reader gets the person's payback details (split pages, and the chat once a turn settles the hold).
//
// New details that REPLACE confirmed ones are kept aside in UserState.payeeChange (lock/payeeChange.ts) and do not reach any split page
// until a Face ID check passes, or (no Face ID) until PAYEE_CHANGE_HOLD_MS has passed. So:
//   currentPayback(state, now) -> the details a split page shows right now: the old ones during the hold, the new ones after it.
//   settlePayeeHold(state, now) -> moves a hold that has run out into UserState.payee / payLinks (the router does this at each text).
// With PASSKEY_ENABLED unset nothing is ever kept aside and currentPayback returns state.payee and state.payLinks exactly, as before.
//
// FAIL-SAFE (unsure which details are current: show the older confirmed ones): a hold with an unreadable time never switches over; a hold
// made over details that have changed since (forgotten, replaced) is dropped, never applied; with the switch turned off again a waiting
// change is ignored and the old details stay.
import { createHash } from 'node:crypto';
import type { PayeeDetails, UserState } from '../types';
import { passkeyOn } from '../lock/config';

type Env = Record<string, string | undefined>;
type Links = Extract<PayeeDetails, { kind: 'link' }>[];

export interface Payback {
  payee?: PayeeDetails;
  payLinks?: Links;
}

/** A hash of the details in force (main and extra links), to tell whether they changed since a change was made. Never stored in clear. */
export function paybackHash(p: Payback): string {
  return createHash('sha256').update(JSON.stringify([p.payee ?? null, p.payLinks ?? []])).digest('base64url');
}

/** The details as they are saved now (no hold applied). */
export const savedPayback = (state: UserState): Payback => ({ payee: state.payee, payLinks: state.payLinks });

/** True when a hold (no Face ID) has run out. An unreadable time never has (FAIL-SAFE: the old details stay). */
function holdOver(state: UserState, now: Date): boolean {
  const until = state.payeeChange?.until;
  if (!until) return false;
  const t = Date.parse(until);
  return Number.isFinite(t) && now.getTime() >= t;
}

/** The change still applies on top of what is saved now (nothing changed the details since it was made). */
const sameBase = (state: UserState): boolean => !!state.payeeChange && state.payeeChange.base === paybackHash(savedPayback(state));

/** The details any split page shows at `now`. Every reader of payback details for a page goes through here. */
export function currentPayback(state: UserState, now: Date, env: Env = process.env): Payback {
  const change = state.payeeChange;
  if (!change || !passkeyOn(env) || !holdOver(state, now) || !sameBase(state)) return savedPayback(state);
  return { payee: change.payee, payLinks: change.payLinks };
}

/** Puts the waiting change in force (after a passed check, or once its hold ran out). False when it no longer applies (then it is dropped). */
export function applyPayeeChange(state: UserState): boolean {
  const change = state.payeeChange;
  if (!change) return false;
  const ok = sameBase(state);
  delete state.payeeChange;
  if (!ok) return false;
  if (change.payee) state.payee = change.payee; else delete state.payee;
  if (change.payLinks?.length) state.payLinks = change.payLinks; else delete state.payLinks;
  return true;
}

/** A hold that has run out is applied; a change made over details that changed since is dropped. Mutates `state` (the caller saves it). */
export function settlePayeeHold(state: UserState, now: Date, env: Env = process.env): boolean {
  if (!state.payeeChange || !passkeyOn(env)) return false;
  if (!sameBase(state)) { delete state.payeeChange; return true; }
  if (!holdOver(state, now)) return false;
  return applyPayeeChange(state);
}
