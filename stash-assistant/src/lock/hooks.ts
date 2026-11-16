// Security run S4.2, S4.3, S4.5: what happens once a verify link passes its check (lock/verifyLink.ts onVerified), and the S6.4 notice
// that says so in one line, sent at once as the reply to the person's own action (kind 'reply': never the day's proactive message).
//
//   enrol          -> (the passkey was added by the check itself) "Face ID was added to your Stash. Not you? Reply HELP."
//   remove_passkey -> every passkey removed, only after a USED passkey ('verified'), then the notice
//   payee_change   -> the waiting details applied at once (a passkey used, or one added: S4.3 "adding it counts as the check"), the notice
//   dormant        -> the dormancy ends, only after a USED passkey: adding one proves nothing about who holds the number now
//
// ensureLockHooks registers them; calling it again changes nothing (onVerified keeps each hook once). Every link maker in this run
// calls it before making a link, and server/linkRoutes.ts calls it at start-up, so a link can never pass with no hook behind it.
// FAIL-SAFE: a payload that no longer matches (a newer change, an undo) does nothing; a hook that cannot apply its action leaves the
// record as it was.
import type { IsoTime, UserState } from '../types';
import { onVerified, type VerifiedContext } from './verifyLink';
import { applyPayeeChange } from '../split/payback';
import { endDormancy } from './dormant';
import * as copy from '../copy/security';

/** A passkey was USED (not added): the person's proof time, for S4.5. Mutates `state`. */
export function noteProved(state: UserState, now: Date): void {
  state.lock = { ...(state.lock ?? {}), provedAt: now.toISOString() as IsoTime };
}

async function notice(ctx: VerifiedContext, text: string): Promise<void> {
  ctx.deps.store.put(ctx.state);
  await ctx.deps.send(ctx.state.profile.userId, 'reply', text);
}

/** Every hook proves the person when a passkey was used. */
function proved(ctx: VerifiedContext): void {
  if (ctx.how === 'verified') noteProved(ctx.state, ctx.deps.clock.now());
}

const onEnrol = async (ctx: VerifiedContext): Promise<void> => {
  proved(ctx);
  await notice(ctx, copy.NOTICE_FACE_ID_ADDED);
};

const onRemove = async (ctx: VerifiedContext): Promise<void> => {
  if (ctx.how !== 'verified') { ctx.deps.store.put(ctx.state); return; }
  proved(ctx);
  delete ctx.state.passkey;
  await notice(ctx, copy.NOTICE_FACE_ID_REMOVED);
};

const onPayeeChange = async (ctx: VerifiedContext): Promise<void> => {
  proved(ctx);
  const change = ctx.state.payeeChange;
  if (!change || change.id !== ctx.payload?.id || !applyPayeeChange(ctx.state)) { ctx.deps.store.put(ctx.state); return; }
  await notice(ctx, copy.NOTICE_PAYEE_CHANGED);
};

const onDormant = async (ctx: VerifiedContext): Promise<void> => {
  if (ctx.how !== 'verified') { ctx.deps.store.put(ctx.state); return; }
  proved(ctx);
  endDormancy(ctx.state);
  await notice(ctx, copy.NOTICE_DORMANT_VERIFIED);
};

/** Registers this run's hooks (idempotent). */
export function ensureLockHooks(): void {
  onVerified('enrol', onEnrol);
  onVerified('remove_passkey', onRemove);
  onVerified('payee_change', onPayeeChange);
  onVerified('dormant', onDormant);
}
