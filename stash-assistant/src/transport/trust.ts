// A number is trusted on an app only once its owner has texted Stash first on that app (task 3.2).
//
// Anyone can type anyone's number into a sign-up form, so a sign-up alone never lets Stash text that number. The proof is
// an inbound message from the number, which only the owner's phone can send: recordInbound (transport/outbox.ts) stamps
// lastInboundAt (WhatsApp) or lastIMessageAt (iMessage) for exactly those, and nothing else sets them. So "has texted first"
// is "that stamp exists". Accounts saved before this rule keep working the same way: whoever has texted has a stamp.
import type { Channel, OutboundKind, UserState } from '../types';

export function hasTextedFirst(state: UserState, channel: Channel): boolean {
  return Boolean(channel === 'imessage' ? state.flags.lastIMessageAt : state.flags.lastInboundAt);
}

/**
 * The messages a new sign-up queues up (the welcome and the first question, or the intro and the bank link). To a number that has
 * not texted yet they are HELD and go the moment it does. Every other kind (alerts, reviews, reminders, pay links, replies)
 * is not sent at all to such a number: nothing proactive ever reaches a number that has not texted first.
 */
export const SIGN_UP_KINDS: ReadonlySet<OutboundKind> = new Set<OutboundKind>(['welcome', 'question', 'intro', 'link']);
