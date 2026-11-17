// Security run S4.4, in the chat: private mode. PASSKEY_ENABLED=1 only: unset, privateTurn reads only its two commands (one fixed line).
//
//   the next text after a hidden-form message  -> the held message, released as a reply (never a second proactive message): the open
//                                                parts as they would have gone, a locked part as one link line (lock/privateMode.ts).
//                                                A text that only asks for it ("ok", "yes", "send it", 👍) ends there; anything else
//                                                is then answered as usual.
//   "private mode on"   (the whole message)    -> the link to turn it on (one glance; Face ID is added on the spot when they have none)
//   "private mode off"  (the whole message)    -> risky (lock/risky.ts 'private_off'): the link; it goes off only after the check
// The router calls this after dormantTurn (a dormant number never gets a release: only the verify line, S4.5) and before lockTurn.
// Stash never sends a proactive message about private mode; the two S6.4 notices answer the person's own check (lock/hooks.ts).
// FAIL-SAFE: no link can be made -> nothing changes (LOCK_UNAVAILABLE); a held message whose time cannot be read is dropped.
import type { Deps, OutboundKind, UserState } from '../types';
import { passkeyOn } from '../lock/config';
import { createVerifyLink, pruneVerifyLinks } from '../lock/verifyLink';
import { ensureLockHooks } from '../lock/hooks';
import { privateModeOn, revealLine, takeHeld } from '../lock/privateMode';
import { settlePayeeHold } from '../split/payback';
import { notMeTurn } from './lockTurn';
import { normaliseText } from './rules';
import * as copy from '../copy/security';
import { PRIVATE_MODE_NOT_YET } from '../copy/privacy';

type Env = Record<string, string | undefined>;

const ON_RE = /^(?:please )?(?:private mode on|turn on private mode|switch on private mode|turn private mode on|switch private mode on|enable private mode|start private mode)(?: please)?$/;
const OFF_RE = /^(?:please )?(?:private mode off|turn off private mode|switch off private mode|turn private mode off|switch private mode off|disable private mode|stop private mode)(?: please)?$/;
/** A text that only asks for the held message (an emoji alone normalises to nothing). */
const RELEASE_ONLY_RE = /^(?:|ok|okay|k|kk|yes|yeah|yep|yes please|sure|go on|go ahead|go|send|send it|send it please|send it over|ok send it|okay send it|show me|please|pls|thanks|thank you|ta|cheers)$/;

export interface PrivateTurnCtx {
  deps: Deps;
  now: Date;
  say: (kind: OutboundKind, text: string) => Promise<void>;
  /** Review finding 5: a bare answer EXACTLY inline-replying to an older Stash message. It still releases what was held, and then is read on. */
  answerElsewhere?: boolean;
}

export async function privateTurn(state: UserState, raw: string, c: PrivateTurnCtx, env: Env = process.env): Promise<boolean> {
  // Hardening round 3 (rig T5 SEC-5): with the switch off, "private mode on" was answered by a model ("Private mode's on now"), a claim
  // that was not true. The two commands now get one fixed line; nothing else is read.
  if (!passkeyOn(env)) {
    const t0 = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '');
    if (ON_RE.test(t0) || OFF_RE.test(t0)) { await c.say('reply', PRIVATE_MODE_NOT_YET); return true; }
    return false;
  }
  settlePayeeHold(state, c.now, env); // as lockTurn does: the chat and the split pages agree even when this turn ends here
  pruneVerifyLinks(state, c.now); // a dead link (and any answer sealed in it) leaves the record at the next text, not only at the next link
  // P4 audit: NOT ME first (it only cancels: lock/notMe.ts). Before the release, so it neither ends the release's own fresh links nor
  // uses up the held message: the next text still releases it.
  if (await notMeTurn(state, String(raw ?? ''), c, env)) return true;
  const t = normaliseText(String(raw ?? ''));

  // 1. The person's next text releases what the hidden form held back (any text, inside HIDDEN_REPLY_WINDOW_MS).
  const held = takeHeld(state, c.now);
  for (const h of held) {
    if (h.open) await c.say('reply', h.open);
    if (h.locked) await c.say('reply', revealLine(c.deps, state, h.locked, h.open ? copy.privateLockedRest : copy.privateLocked, env));
    if (h.question) {
      // The question was marked asked when the hidden form went (the same instant as h.at); the person sees it only now, so a bare
      // "1" or "yes" in the next OPEN_QUESTION_MS answers it, as it would have straight after a message they could read.
      for (const q of state.questions) if (q.status === 'asked' && q.askedAt === h.at) q.askedAt = c.now.toISOString();
      await c.say('question', revealLine(c.deps, state, h.question, copy.privateQuestion, env));
    }
  }
  if (held.length > 0 && RELEASE_ONLY_RE.test(t) && !c.answerElsewhere) return true;

  // 2. The two commands, whole message only.
  const on = ON_RE.test(t);
  if (!on && !OFF_RE.test(t)) return false;
  const isOn = privateModeOn(state, env);
  if (on && isOn) { await c.say('reply', copy.PRIVATE_ALREADY_ON); return true; }
  if (on && state.onboarding && state.onboarding.step !== 'done') { await c.say('reply', copy.PRIVATE_AFTER_SETUP); return true; } // FAIL-SAFE
  if (!on && !isOn) { await c.say('reply', copy.PRIVATE_ALREADY_OFF); return true; }
  ensureLockHooks();
  const url = createVerifyLink(c.deps, state, on ? 'private_on' : 'private_off', undefined, env);
  if (!url) { await c.say('reply', copy.LOCK_UNAVAILABLE); return true; }
  await c.say('reply', on ? copy.privateOnLink(url) : copy.privateOffLink(url));
  return true;
}
