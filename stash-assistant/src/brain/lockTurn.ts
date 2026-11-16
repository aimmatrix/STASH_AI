// Security run S4.2 / S4.3, in the chat. PASSKEY_ENABLED=1 only: unset, lockTurn returns false before reading anything.
//
//   "add face id"      -> the link to add one (the page uses the phone's own sheet). Never offered unasked: Stash sends no proactive
//                         message about Face ID, and "Not now" on the bank-link page is never asked about again in chat.
//   "remove face id"   -> risky (lock/risky.ts): a check first; the passkeys go only after it passes (lock/hooks.ts).
//   "undo change"      -> while new payback details wait for their check or hold (lock/payeeChange.ts), they are discarded. With
//                         nothing waiting the text is read as usual (the general "undo").
//   "not me"           -> P4 audit (notMeTurn, called from brain/privateTurn.ts): cancels what is not yet in force (lock/notMe.ts).
// Every text first settles a payback hold that has run out (split/payback.ts settlePayeeHold), so the chat and the pages agree.
// Whole-message commands only: "add face id" inside a sentence is read as usual.
import type { Deps, OutboundKind, UserState } from '../types';
import { passkeyOn, PASSKEYS_MAX } from '../lock/config';
import { passkeysOf } from '../lock/passkey';
import { createVerifyLink } from '../lock/verifyLink';
import { ensureLockHooks } from '../lock/hooks';
import { undoPayeeChange } from '../lock/payeeChange';
import { settlePayeeHold } from '../split/payback';
import { notMe } from '../lock/notMe';
import { normaliseText } from './rules';
import * as copy from '../copy/security';

type Env = Record<string, string | undefined>;

const FACE = String.raw`(?:face ?id|faceid|fingerprint|touch ?id|passkey|a passkey|my passkey|my face ?id|my fingerprint)`;
const ADD_RE = new RegExp(`^(?:please )?(?:add|set ?up|turn on|switch on|enable) ${FACE}(?: please)?$`);
const REMOVE_RE = new RegExp(`^(?:please )?(?:remove|delete|turn off|switch off|disable) ${FACE}(?: please)?$`);
const UNDO_CHANGE_RE = /^(?:please )?undo (?:the |that |my )?change(?: please)?$/;

export interface LockTurnCtx {
  deps: Deps;
  now: Date;
  say: (kind: OutboundKind, text: string) => Promise<void>;
}

/**
 * P4 audit: NOT ME, the reply every S6.4 notice names (lock/notMe.ts says what it cancels, what it never touches, and the trade-off).
 * Called by brain/privateTurn.ts FIRST (after the dormancy check, before a held message is released, so the release's fresh links are not
 * ended by it). True when the text was NOT ME for this person; a reply past the rate limit is handled with no line.
 */
export async function notMeTurn(state: UserState, raw: string, c: LockTurnCtx, env: Env = process.env): Promise<boolean> {
  if (!passkeyOn(env) || !raw) return false;
  const r = notMe(state, normaliseText(raw), c.now, env);
  if (!r.handled) return false;
  if (r.reply) await c.say('reply', r.reply);
  return true;
}

export async function lockTurn(state: UserState, raw: string, c: LockTurnCtx, env: Env = process.env): Promise<boolean> {
  if (!passkeyOn(env)) return false;
  settlePayeeHold(state, c.now, env);
  if (!raw) return false;
  const t = normaliseText(raw);
  if (UNDO_CHANGE_RE.test(t)) {
    if (!undoPayeeChange(state)) return false;
    await c.say('reply', copy.PAYEE_CHANGE_UNDONE);
    return true;
  }
  const add = ADD_RE.test(t);
  const remove = !add && REMOVE_RE.test(t);
  if (!add && !remove) return false;
  ensureLockHooks();
  const have = passkeysOf(state).length;
  if (add && have >= PASSKEYS_MAX) { await c.say('reply', copy.FACE_ID_FULL); return true; }
  if (remove && have === 0) { await c.say('reply', copy.FACE_ID_NONE); return true; }
  const url = createVerifyLink(c.deps, state, add ? 'enrol' : 'remove_passkey', undefined, env);
  if (!url) { await c.say('reply', copy.LOCK_UNAVAILABLE); return true; }
  await c.say('reply', add ? copy.faceIdAddLink(url) : copy.faceIdRemoveLink(url));
  return true;
}
