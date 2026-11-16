// Security run S4.3, rework 1: "confirmed payback details existed" is remembered (lock.payeeSetAt) even after they are forgotten, so
// "forget my bank details" then new details is still a CHANGE (a check or the hold), never first-time details. A tiny module of its own
// so brain/knowledge.ts (the forget paths) can stamp it without importing the rest of the lock code. PASSKEY_ENABLED=1 only: unset,
// nothing is written.
// FAIL-SAFE (payback details: unsure which are current -> the older ones win): any confirmed details at forget time count, including
// ones saved before the switch went on.
import type { IsoTime, UserState } from '../types';
import { passkeyOn } from './config';

type Env = Record<string, string | undefined>;

/** Confirmed details (the main one or a pay link) exist now. */
export const hasConfirmedPayback = (state: UserState): boolean =>
  !!state.payee?.confirmedAt || (state.payLinks ?? []).some((l) => !!l.confirmedAt);

/** Called just BEFORE details are forgotten: stamps lock.payeeSetAt when there were confirmed ones. Mutates `state`. */
export function stampPayeeSet(state: UserState, now: Date, env: Env = process.env): void {
  if (!passkeyOn(env) || !hasConfirmedPayback(state) || state.lock?.payeeSetAt) return;
  state.lock = { ...(state.lock ?? {}), payeeSetAt: now.toISOString() as IsoTime };
}
