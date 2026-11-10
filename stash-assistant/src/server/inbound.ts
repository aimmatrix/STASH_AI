// One inbound text from any app, before the brain sees it.
import { handleInbound } from '../brain/router';
import { hasHeld, type Sender } from '../transport';
import { recordInbound } from '../transport/outbox';
import { isOptOutInput } from '../brain/stop';
import type { Deps, InboundMessage } from '../types';

/**
 * Someone's first text ("Hi Stash") releases the sign-up messages held for them since sign-up (the welcome and first
 * question, or the intro and bank link): it is their way of starting, not a question for the brain, and it is also what
 * makes their number trusted (recordInbound stamps it; transport/trust.ts). Everything else goes to the brain as usual.
 * If nothing could be sent (the app the held messages wait on is not set up for them), the text is read as normal.
 */
/**
 * Texts from one person are handled one at a time, in the order they arrived: two first texts at once ("Hi", "Stash") cannot both
 * release the held welcome, and a reply never overtakes the welcome. (flushHeld also claims what it sends, so this is a second lock.)
 */
const lanes = new WeakMap<object, Map<string, Promise<void>>>();

export function receiveInbound(
  deps: Deps,
  send: Pick<Sender, 'flushHeld'>,
  i: { userId?: string; phone?: string; text: string; channel: InboundMessage['channel'] },
): Promise<void> {
  const id = i.userId ?? (i.phone ? deps.store.findByPhone(i.phone)?.profile.userId : undefined);
  if (!id) return handleOne(deps, send, i);
  let lane = lanes.get(deps.store);
  if (!lane) { lane = new Map(); lanes.set(deps.store, lane); }
  const mine = lane;
  const run = (mine.get(id) ?? Promise.resolve()).catch(() => {}).then(() => handleOne(deps, send, i));
  mine.set(id, run);
  const clear = () => { if (mine.get(id) === run) mine.delete(id); };
  run.then(clear, clear);
  return run;
}

async function handleOne(
  deps: Deps,
  send: Pick<Sender, 'flushHeld'>,
  i: { userId?: string; phone?: string; text: string; channel: InboundMessage['channel'] },
): Promise<void> {
  const real = i.channel === 'imessage' || i.channel === 'whatsapp';
  const held = real && i.phone ? deps.store.findByPhone(i.phone) : undefined;
  // STOP and "delete my data" (and everything from someone who has stopped) are never the "first text" that releases held sign-up
  // messages: they go to the brain's first step, which drops the held messages instead (task 5.1).
  if (held && hasHeld(held) && !isOptOutInput(held, i.text)) {
    recordInbound(deps.store, deps.clock, held.profile.userId, i.text, i.channel);
    if ((await send.flushHeld(held.profile.userId)) > 0) return;
    await handleInbound(deps, { ...i, alreadyRecorded: true });
    return;
  }
  await handleInbound(deps, i);
}
