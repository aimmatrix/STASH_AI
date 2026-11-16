// Security run S4.3: replacing confirmed payback details or a pay link is the one way to redirect money (friends would pay the wrong
// account), so it is the first of the risky moments. PASSKEY_ENABLED=1 only: unset, holdPayeeChange returns null before reading anything
// and the new details are kept exactly as before (brain/payeeTurn.ts keepPayee).
//
//   first-time details (nothing confirmed, ever)   -> applied at once, no step (nothing to steal yet)
//   the same details again                         -> applied at once (nothing changes)
//   a change, with Face ID                         -> one line with a /verify link; applied at once after the check, never before
//   a change, without a Face ID that can pass      -> the hold line at once, with NO link (final-review rework: a forwarded or seen link
//     (none, or one newer than PASSKEY_TRUST_MS       is not proof, and a passkey added on it proves only "some phone"); it switches
//      not from the bank-link page: lock/strength.ts) over after PAYEE_CHANGE_HOLD_MS. Every split page shows the OLD details until then.
//   "undo change" while it waits                   -> discarded (brain/lockTurn.ts)
//
// "Ever" (lock.payeeSetAt): once confirmed details existed with the switch on, forgetting them ("forget my bank details") and adding new
// ones is still a change, so "forget, then add" cannot skip the check.
// FAIL-SAFE: when unsure whether a check passed, it did not; when unsure which details are current, the older confirmed ones stay.
import { randomBytes } from 'node:crypto';
import type { Deps, IsoTime, PayeeDetails, UserState } from '../types';
import { passkeyOn } from './config';
import { hasStrongPasskey } from './strength';
import { createVerifyLink } from './verifyLink';
import { ensureLockHooks } from './hooks';
import { paybackHash, savedPayback, type Payback } from '../split/payback';
import { timeZoneFor } from '../bank/countries';
import * as copy from '../copy/security';

type Env = Record<string, string | undefined>;

/** How long new payback details wait when no Face ID check was made (S4.3). */
export const PAYEE_CHANGE_HOLD_MS = 12 * 60 * 60 * 1000;

const confirmed = (p: Payback): Payback => ({
  payee: p.payee?.confirmedAt ? p.payee : undefined,
  payLinks: (p.payLinks ?? []).filter((l) => !!l.confirmedAt),
});
const hasAny = (p: Payback): boolean => !!p.payee || (p.payLinks?.length ?? 0) > 0;
/** The details without their save times: the same account or link given again is not a change. */
const shape = (p: Payback): string => JSON.stringify([p.payee ? strip(p.payee) : null, (p.payLinks ?? []).map(strip)]);
function strip(d: PayeeDetails): Record<string, unknown> {
  const { savedAt: _s, confirmedAt: _c, source: _src, ...rest } = d as PayeeDetails & { source?: string };
  return rest;
}

/** "9pm", "9:30am", "9pm tomorrow": the person's own local time of `at`, said against `now`. */
export function localWhen(state: UserState, at: Date, now: Date): string {
  const tz = timeZoneFor(state.profile);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(at);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const half = (parts.find((p) => p.type === 'dayPeriod')?.value ?? '').toLowerCase().replace(/\./g, '').replace(/\s/g, '');
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const time = `${hour}${minute === '00' ? '' : `:${minute}`}${half}`;
  return day(at) === day(now) ? time : `${time} tomorrow`;
}

/**
 * The new details `after` (what keepPayee would leave) are about to be saved. Null: apply them as before (the switch is off, they are
 * first-time details, or nothing changes). Otherwise they are kept aside in state.payeeChange and the returned line is the whole reply.
 * Mutates `state` (the caller saves it).
 */
export function holdPayeeChange(deps: Pick<Deps, 'clock' | 'baseUrl'>, state: UserState, after: Payback, now: Date, env: Env = process.env): string | null {
  if (!passkeyOn(env)) return null;
  const before = confirmed(savedPayback(state));
  const next = confirmed(after);
  // Rework 1: confirmed details now, or ever (lock.payeeSetAt, stamped here and by every forget path: lock/payeeSet.ts), mean a change.
  const firstTime = !hasAny(before) && !state.lock?.payeeSetAt;
  if (firstTime || shape(before) === shape(next)) {
    // In force from now on: later replacements are changes, even after a "forget".
    if (hasAny(next)) state.lock = { ...(state.lock ?? {}), payeeSetAt: now.toISOString() as IsoTime };
    delete state.payeeChange; // anything still waiting is superseded by what the person just confirmed
    return null;
  }
  const id = randomBytes(9).toString('base64url');
  // Final-review rework (lock/strength.ts): only a passkey that can pass the check now (old enough, or from the bank-link page) skips
  // the hold. Otherwise (none, or only a new one) the hold runs and the line carries NO link: a link alone is not proof.
  const withFaceId = hasStrongPasskey(state, now);
  // A new change replaces any waiting one (its link stops working: the payload no longer matches).
  state.payeeChange = {
    id, at: now.toISOString() as IsoTime, base: paybackHash(savedPayback(state)),
    ...(after.payee ? { payee: after.payee } : {}), ...(after.payLinks?.length ? { payLinks: after.payLinks } : {}),
    ...(withFaceId ? {} : { until: new Date(now.getTime() + PAYEE_CHANGE_HOLD_MS).toISOString() as IsoTime }),
  };
  if (withFaceId) {
    ensureLockHooks();
    const url = createVerifyLink(deps, state, 'payee_change', { id }, env);
    if (url) return copy.payeeChangeVerify(url);
    delete state.payeeChange; // FAIL-SAFE: no check can be made, so nothing changes
    return copy.PAYEE_CHANGE_KEPT;
  }
  return copy.payeeChangeHeld(localWhen(state, new Date(state.payeeChange.until!), now), null);
}

/** "undo change": the waiting change and its verify link are gone. False when nothing waits. Mutates `state`. */
export function undoPayeeChange(state: UserState): boolean {
  const change = state.payeeChange;
  if (!change) return false;
  delete state.payeeChange;
  if (state.verifyLinks) {
    state.verifyLinks = state.verifyLinks.filter((l) => !(l.action === 'payee_change' && l.payload?.id === change.id));
    if (state.verifyLinks.length === 0) delete state.verifyLinks;
  }
  return true;
}
