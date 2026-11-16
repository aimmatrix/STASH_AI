// Security run S4.2, S4.3, S4.5: what happens once a verify link passes its check (lock/verifyLink.ts onVerified), and the S6.4 notice
// that says so in one line, sent at once as the reply to the person's own action (kind 'reply': never the day's proactive message).
//
//   enrol          -> (the passkey was added by the check itself) "Face ID was added to your Stash. Not you? Reply NOT ME."
//   remove_passkey -> every passkey removed, only after a USED passkey ('verified'), then the notice
//   payee_change   -> the waiting details applied at once (a passkey used, or one added: S4.3 "adding it counts as the check"), the notice
//   dormant        -> the dormancy ends, only after a USED passkey: adding one proves nothing about who holds the number now
//   private_on     -> S4.4: private mode on (a passkey used, or one added on the spot: S4.3 "adding it counts"), then the notice
//   private_off    -> S4.4: private mode off (a risky action; the page USES a passkey whenever the person has one), then the notice
//   reveal         -> S4.4: nothing to change: the route shows the sealed answer on the page (lock/privateMode.ts revealTextOf)
//   export         -> S6.1: the person is proved; the route then hands over the one file and sends the notice (lock/export.ts
//                     deliverExport), so the file goes only in the page's own answer
//
// ensureLockHooks registers them; calling it again changes nothing (onVerified keeps each hook once). Every link maker in this run
// calls it before making a link, and server/linkRoutes.ts calls it at start-up, so a link can never pass with no hook behind it.
// FAIL-SAFE: a payload that no longer matches (a newer change, an undo) does nothing; a hook that cannot apply its action leaves the
// record as it was.
import type { IsoTime, UserState } from '../types';
import { onVerified, type VerifiedContext } from './verifyLink';
import { applyPayeeChange } from '../split/payback';
import { endDormancy } from './dormant';
import { turnPrivateOff, turnPrivateOn } from './privateMode';
import { dataViewOn } from './export';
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
  // Final-review fix: in private mode removal also turns it off, so only a strong check (lock/strength.ts) does it.
  if (ctx.state.lock?.privateSince && ctx.strong !== true) { ctx.deps.store.put(ctx.state); return; }
  proved(ctx);
  delete ctx.state.passkey;
  // Rework 1: private mode needs Face ID, so removing the last passkey (after this passed check) turns it off too, and the line says so.
  if (ctx.state.lock?.privateSince) {
    turnPrivateOff(ctx.state);
    await notice(ctx, copy.NOTICE_FACE_ID_REMOVED_PRIVATE_OFF);
    return;
  }
  await notice(ctx, copy.NOTICE_FACE_ID_REMOVED);
};

const onPayeeChange = async (ctx: VerifiedContext): Promise<void> => {
  proved(ctx);
  // Final-review rework: only a strong check (an existing passkey, old enough or from the bank-link page) applies it; otherwise the hold runs.
  if (ctx.how !== 'verified' || ctx.strong !== true) { ctx.deps.store.put(ctx.state); return; }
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

const onPrivateOn = async (ctx: VerifiedContext): Promise<void> => {
  proved(ctx);
  turnPrivateOn(ctx.state, ctx.deps.clock.now());
  await notice(ctx, copy.NOTICE_PRIVATE_ON);
};

const onPrivateOff = async (ctx: VerifiedContext): Promise<void> => {
  proved(ctx);
  if (ctx.how !== 'verified' || ctx.strong !== true) { ctx.deps.store.put(ctx.state); return; } // final-review rework: a strong check only
  if (!ctx.state.lock?.privateSince) { ctx.deps.store.put(ctx.state); return; } // already off: nothing to say
  turnPrivateOff(ctx.state);
  await notice(ctx, copy.NOTICE_PRIVATE_OFF);
};

const onReveal = async (ctx: VerifiedContext): Promise<void> => {
  proved(ctx);
  ctx.deps.store.put(ctx.state);
};

const onExport = async (ctx: VerifiedContext): Promise<void> => {
  if (dataViewOn()) proved(ctx); // DATA_VIEW_ENABLED unset: as before S6.1 (no export link is made then; one made by hand changes nothing)
  ctx.deps.store.put(ctx.state);
};

/** Registers this run's hooks (idempotent). */
export function ensureLockHooks(): void {
  onVerified('enrol', onEnrol);
  onVerified('remove_passkey', onRemove);
  onVerified('payee_change', onPayeeChange);
  onVerified('dormant', onDormant);
  onVerified('private_on', onPrivateOn);
  onVerified('private_off', onPrivateOff);
  onVerified('reveal', onReveal);
  onVerified('export', onExport);
}
