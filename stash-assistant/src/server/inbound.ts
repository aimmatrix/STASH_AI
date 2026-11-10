// One inbound text from any app, before the brain sees it.
import { handleInbound } from '../brain/router';
import { hasHeld, type Sender } from '../transport';
import { recordInbound } from '../transport/outbox';
import type { Deps, InboundMessage } from '../types';

/**
 * Someone's first text ("Hi Stash") releases the sign-up messages held for them since sign-up (the welcome and first
 * question, or the intro and bank link): it is their way of starting, not a question for the brain, and it is also what
 * makes their number trusted (recordInbound stamps it; transport/trust.ts). Everything else goes to the brain as usual.
 * If nothing could be sent (the app the held messages wait on is not set up for them), the text is read as normal.
 */
export async function receiveInbound(
  deps: Deps,
  send: Pick<Sender, 'flushHeld'>,
  i: { userId?: string; phone?: string; text: string; channel: InboundMessage['channel'] },
): Promise<void> {
  const real = i.channel === 'imessage' || i.channel === 'whatsapp';
  const held = real && i.phone ? deps.store.findByPhone(i.phone) : undefined;
  if (held && hasHeld(held)) {
    recordInbound(deps.store, deps.clock, held.profile.userId, i.text, i.channel);
    if ((await send.flushHeld(held.profile.userId)) > 0) return;
    await handleInbound(deps, { ...i, alreadyRecorded: true });
    return;
  }
  await handleInbound(deps, i);
}
