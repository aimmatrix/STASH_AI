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
import { dormantOn, isDormant, DORMANT_FRESH_START_MS } from '../lock/dormant';
import { passkeysOf } from '../lock/passkey';
import { createVerifyLink } from '../lock/verifyLink';
import { ensureLockHooks } from '../lock/hooks';
import { relinkUrl } from './linking';
import { removeUser } from './identity';
import { normaliseText } from './rules';
import * as copy from '../copy/security';
import { help } from '../copy/replies';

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
  if (Number.isFinite(asked) && c.now.getTime() - asked >= 0 && c.now.getTime() - asked <= DORMANT_FRESH_START_MS && YES_RE.test(t)) {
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
  lock.freshStartAskedAt = c.now.toISOString() as IsoTime;
  await c.say('reply', copy.DORMANT_FRESH_START_ASK);
  return true;
}
