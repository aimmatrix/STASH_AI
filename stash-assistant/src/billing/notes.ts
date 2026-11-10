// The two billing notes that go out by themselves (task 5.2), built from the stored subscription and the clock. Nothing is sent here:
// the scheduler puts the note into the day's one proactive message (scheduler/proactive.ts) and runs done() once it is in.
//
//   past_due   "your payment didn't go through, update it here": ONE per invoice (SubscriptionRecord.pastDueKey / pastDueNotified).
//              Access carries on; the link is Stash's own /billing/<token>, which opens a fresh Stripe portal session when tapped.
//   ended      "your subscription has ended, here is how to restart": ONE per way of ending (SubscriptionRecord.endNoticeKey). A refund
//              has its own wording. It is due when access ends (a cancel at the paid period's end, a lapse, a full refund).
//
// FAIL-SAFE: nothing for someone who is paused or has opted out; nothing when the state has moved on since the event (a payment that was
// put right in the meantime is not nagged about). The note is built from the state NOW, never from a stored text.
import type { Deps, UserState } from '../types';
import * as bc from '../copy/billing';
import { billingUrl, payUrl } from '../brain/linking';
import { priceForUser } from './price';
import { accessOf, endNoticeKeyFor, markPastDueTold, pastDueOwed } from './subscription';

export interface BillingDue {
  kind: 'past_due' | 'ended';
  text: string;
  /** Records that it is in the message that is about to go. */
  done(): void;
}

export function billingDue(deps: Deps, state: UserState, now: Date): BillingDue | null {
  const { profile } = state;
  const sub = profile.subscription;
  if (!sub || profile.paused || profile.stopped) return null;
  const a = accessOf(profile, now);
  if (a.state === 'past_due') {
    const key = pastDueOwed(sub);
    if (!key) return null;
    return { kind: 'past_due', text: bc.paymentFailed(billingUrl(deps, state)), done: () => { markPastDueTold(sub, key); } };
  }
  if (a.state === 'ended' && a.how) {
    const price = priceForUser(profile);
    if (!price) return null; // nothing to restart with (no price in their country): updates carry on, so there is nothing to announce
    const key = endNoticeKeyFor(sub, a.how);
    if (sub.endNoticeKey === key) return null;
    const url = payUrl(deps, state);
    return { kind: 'ended', text: a.how === 'refunded' ? bc.refundedEnded(url) : bc.subscriptionEnded(url, price.line), done: () => { sub.endNoticeKey = key; } };
  }
  return null;
}
