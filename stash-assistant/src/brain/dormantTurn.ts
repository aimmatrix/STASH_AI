// Security run S4.5, in the chat: the first text (and every text after it) from a number that went quiet gets no figure, name or stored
// detail, only "It's been a while. Confirm it's you to carry on: <link>" until the person proves it is them. DORMANT_GUARD=1 only: unset,
// dormantTurn returns false before reading anything.
//
// The link is the Face ID check when they have a passkey (one glance), otherwise the bank's own sign-in again (the re-link step). Passing
// either ends the dormancy (lock/hooks.ts onDormant, server/linkRoutes.ts noteBankProved). With neither, nothing can prove it is them: they
// are offered a fresh start, and a YES removes the old record with removeUser (owner question D2); nothing of it is shown.
//
// STOP, START and "delete my data" are answered before this (brain/stop.ts handleOptOut, router.ts handleInbound), and HELP gets its
// usual one line (copy/replies.ts help), said here so nothing else in the routing (a waiting question) can add to it. The router calls
// this first in routeAll, so CANCEL / BILLING (the billing portal), the ended-trial reply, memory, splits and the model are never
// reached by a dormant number.
// FAIL-SAFE (showing data): an unreadable time counts as dormant (lock/dormant.ts); a passkey that cannot be checked just now is not
// replaced by a weaker proof.
import type { Deps, IsoTime, OutboundKind, UserState } from '../types';
import { strictYesRaw } from './replyRead';
import { dormantOn, isDormant, DORMANT_FRESH_START_MS } from '../lock/dormant';
import { passkeysOf } from '../lock/passkey';
import { createVerifyLink } from '../lock/verifyLink';
import { ensureLockHooks } from '../lock/hooks';
import { relinkUrl } from './linking';
import { removeUser } from './identity';
import { normaliseText } from './rules';
import * as copy from '../copy/security';
import { help } from '../copy/replies';
import { accessOf } from '../billing/subscription';

type Env = Record<string, string | undefined>;

/** HELP still gets its usual line (brain/stop.ts HELP_RE: the whole message). */
const HELP_RE = /^(?:help|info)$/;
/** The fresh-start offer's answer: a plain yes, nothing else. */
const YES_RE = /^(?:yes|yes please|yeah|yep)$/;

export interface DormantTurnCtx {
  deps: Deps;
  now: Date;
  say: (kind: OutboundKind, text: string) => Promise<void>;
  /** The old record was removed this turn (the router must not save it back). */
  removed: () => void;
  /**
   * Review finding 5: the text is a bare answer EXACTLY inline-replying to an older Stash message, not the fresh-start offer: its "yes"
   * belongs to that message and never starts fresh (removeUser). The offer is let go and the usual dormant line goes instead.
   */
  yesElsewhere?: boolean;
}

export async function dormantTurn(state: UserState, raw: string, c: DormantTurnCtx, env: Env = process.env): Promise<boolean> {
  if (!dormantOn(env)) return false;
  if (!isDormant(state, c.now, { reading: true }, env)) return false;
  const lock = (state.lock ??= {});
  if (!lock.dormantSince) lock.dormantSince = c.now.toISOString() as IsoTime;
  const t = normaliseText(String(raw ?? ''));
  // HELP gets its usual one line, said here: passed on to the usual routing it could re-ask a waiting question that names someone.
  if (HELP_RE.test(t)) { await c.say('reply', help()); return true; }

  const asked = Date.parse(lock.freshStartAskedAt ?? '');
  // Rework 1: a record with any billing (a subscription record, a payment on file, or founder months) is never removed by a fresh start:
  // unsure counts as keep (FAIL-SAFE, deleting to save keeping). It gets the try-later line instead; nothing of it is shown.
  // (Merge M6, MR3a finding 10: a fresh start removes everything, so it takes the strict YES on the raw text, replyRead.ts strictYesRaw:
  // "yes 👎", "yes..", "yes?" are not it.)
  const yes = YES_RE.test(t) && strictYesRaw(String(raw ?? ''), YES_RE) && !c.yesElsewhere;
  if (Number.isFinite(asked) && yes && billingHeld(state, c.now)) { delete lock.freshStartAskedAt; await c.say('reply', copy.DORMANT_TRY_LATER); return true; }
  if (Number.isFinite(asked) && c.now.getTime() - asked >= 0 && c.now.getTime() - asked <= DORMANT_FRESH_START_MS && yes) {
    await c.say('reply', copy.DORMANT_FRESH_START_DONE);
    removeUser(c.deps, state.profile.userId);
    c.removed();
    return true;
  }
  delete lock.freshStartAskedAt;

  if (passkeysOf(state).length > 0) {
    ensureLockHooks();
    const url = createVerifyLink(c.deps, state, 'dormant', undefined, env);
    await c.say('reply', url ? copy.dormantVerify(url) : copy.DORMANT_TRY_LATER);
    return true;
  }
  if (state.bank) {
    await c.say('reply', copy.dormantVerify(relinkUrl(c.deps, state)));
    return true;
  }
  if (billingHeld(state, c.now)) { await c.say('reply', copy.DORMANT_TRY_LATER); return true; }
  lock.freshStartAskedAt = c.now.toISOString() as IsoTime;
  await c.say('reply', copy.DORMANT_FRESH_START_ASK);
  return true;
}

/**
 * Rework 1: the record holds billing a fresh start must not drop without the cancel-then-remove path of "delete my data": any
 * subscription record (whatever its status), a payment on file (paidAt), or founder months. FAIL-SAFE: any of them means keep.
 */
export function billingHeld(state: UserState, now: Date): boolean {
  const p = state.profile;
  return !!p.subscription || !!p.paidAt || accessOf(p, now).state === 'founder';
}
