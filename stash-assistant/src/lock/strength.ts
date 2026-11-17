// Security final-review rework: which passkey checks are strong enough for the actions that redirect money or show data.
//
// A verify link alone is NOT proof: it can be forwarded or seen over a shoulder. Whoever opens it with no passkey on the account would be
// offered to ADD one, and adding one proves only that they hold some phone. So for STRONG_ACTIONS (replacing payback details, the export,
// a private-mode reveal, turning private mode off) the check passes only when an EXISTING passkey is used and that passkey is either
//   - older than PASSKEY_TRUST_MS (a new one, made from a chat "add face id" or on a risky link, waits like the payback hold does), or
//   - was added from the bank-link success page ('bank_link': the bank's own sign-in had just proved the person).
// Adding a first passkey on such a link is still saved, but does not pass the action (the payback hold keeps running; the export and a
// reveal answer that Face ID is set up and the action can be made after the waiting time).
// FAIL-SAFE (when unsure whether a check passed, it did not): an unreadable added time, an unknown credential or no passkey is weak.
import type { PasskeyCredential, UserState } from '../types';
import type { VerifyAction } from './risky';

/** A passkey this young cannot pass a STRONG_ACTION unless it came from the bank-link page. Equal to PAYEE_CHANGE_HOLD_MS (12 hours). */
export const PASSKEY_TRUST_MS = 12 * 60 * 60 * 1000;

/** The actions that need a strong check (owner question: is this list right?). private_on, enrol, remove_passkey and dormant do not. */
export const STRONG_ACTIONS: readonly VerifyAction[] = ['payee_change', 'export', 'reveal', 'private_off'];

export const needsStrong = (action: string): boolean => (STRONG_ACTIONS as readonly string[]).includes(action);

/** Where a passkey was added (recorded at enrol by server/verifyRoutes.ts). */
export type PasskeyOrigin = 'bank_link' | 'chat' | 'risky_link';

/** The verify-link payload key the bank-link page sets on its "add" link. */
export const FROM_KEY = 'from';
export const FROM_BANK_LINK = 'bank_link';

/** This passkey, used now, is a strong check. */
export function strongCredential(cred: PasskeyCredential | undefined, now: Date): boolean {
  if (!cred) return false;
  if (cred.origin === 'bank_link') return true;
  const at = Date.parse(cred.addedAt);
  return Number.isFinite(at) && now.getTime() - at >= PASSKEY_TRUST_MS;
}

/** The person has at least one passkey that would be a strong check now. */
export function hasStrongPasskey(state: UserState, now: Date): boolean {
  return (state.passkey?.creds ?? []).some((c) => strongCredential(c, now));
}
