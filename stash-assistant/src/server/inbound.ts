// One inbound text from any app, before the brain sees it.
import { handleInbound } from '../brain/router';
import { hasHeld, type Sender } from '../transport';
import { recordInbound } from '../transport/outbox';
import type { Deps, InboundMessage } from '../types';

/**
 * Someone's first iMessage ("Hi Stash") releases the welcome and first question
 * held for them since sign-up; it is their way of starting, not a question for
 * the brain. Everything else goes to the brain as usual.
 */
export async function receiveInbound(
  deps: Deps,
  send: Pick<Sender, 'flushHeld'>,
  i: { userId?: string; phone?: string; text: string; channel: InboundMessage['channel'] },
): Promise<void> {
  const held = i.channel === 'imessage' && i.phone ? deps.store.findByPhone(i.phone) : undefined;
  if (held && hasHeld(held)) {
    recordInbound(deps.store, deps.clock, held.profile.userId, i.text, 'imessage');
    await send.flushHeld(held.profile.userId);
    return;
  }
  await handleInbound(deps, i);
}
