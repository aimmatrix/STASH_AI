// Access follows the subscription (task 5.2). THE one place that decides whether a person has paid access: everything that used to read
// `profile.paidAt` asks here instead (brain/trial.ts, brain/stop.ts, the pay page). Pure: no clock, store or network.
//
//   no subscription record, `paidAt` set   legacy payer: access (paid before subscriptions were tracked; OWNER QUESTION: keep? default yes)
//   active / trialing                      access; with cancel-at-period-end, access until the paid period ends, then none
//   past_due                               access continues (the card is being retried); one note asks them to update it
//   unpaid / canceled / incomplete_expired access until the paid period ends (a lapsed one has none left), then none
//   incomplete                             not paid yet: as if there were no record
//   a full refund of the current payment   none, now
//
// FAIL-SAFE (a payer): when a state cannot be placed (an unknown status, a missing end date on a status that continues) access is KEPT.
// The only things that end access are a status Stripe sent, a refund, and the paid period running out.
import { randomBytes } from 'node:crypto';
import type { Profile, SubscriptionRecord } from '../types';

export type AccessState = 'legacy' | 'active' | 'cancelling' | 'past_due' | 'ended' | 'none';
export type EndedHow = 'refunded' | 'lapsed';

export interface Access {
  access: boolean;
  state: AccessState;
  /** Why it ended (state 'ended' only). */
  how?: EndedHow;
}

const ms = (iso: string | undefined): number | undefined => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

/** The one access rule. */
export function accessOf(profile: Pick<Profile, 'paidAt' | 'subscription'>, now: Date): Access {
  const sub = profile.subscription;
  if (!sub || sub.status === 'incomplete') return profile.paidAt ? { access: true, state: 'legacy' } : { access: false, state: 'none' };
  if (sub.refundedAt) return { access: false, state: 'ended', how: 'refunded' };
  const end = ms(sub.currentPeriodEnd);
  switch (sub.status) {
    case 'active':
    case 'trialing':
      if (sub.cancelAtPeriodEnd) {
        if (end !== undefined && now.getTime() >= end) return { access: false, state: 'ended', how: 'lapsed' };
        return { access: true, state: 'cancelling' };
      }
      return { access: true, state: 'active' };
    case 'past_due':
      return { access: true, state: 'past_due' };
    default: // unpaid, canceled, incomplete_expired
      if (end !== undefined && now.getTime() < end) return { access: true, state: 'cancelling' };
      return { access: false, state: 'ended', how: 'lapsed' };
  }
}

/** Has this person ever paid (so the trial messages never apply to them)? */
export function everPaid(profile: Pick<Profile, 'paidAt' | 'subscription'>): boolean {
  const sub = profile.subscription;
  return Boolean(profile.paidAt) || (sub !== undefined && sub.status !== 'incomplete');
}

/** Will they be charged again? (Decides whether "billing continues until you cancel it" is true.) A legacy payer is assumed to be. */
export function billingRuns(profile: Pick<Profile, 'paidAt' | 'subscription'>, now: Date): boolean {
  const a = accessOf(profile, now);
  return a.state === 'active' || a.state === 'past_due' || a.state === 'legacy';
}

/** The "payment didn't go through" note owed for this invoice, if any: the invoice key. */
export function pastDueOwed(sub: SubscriptionRecord): string | undefined {
  return sub.pastDueKey && !(sub.pastDueNotified ?? []).includes(sub.pastDueKey) ? sub.pastDueKey : undefined;
}

/** How many invoice keys are remembered as told. */
const NOTIFIED_KEEP = 20;

/** Records that the note for this invoice is told (never again for it). */
export function markPastDueTold(sub: SubscriptionRecord, key: string): void {
  sub.pastDueNotified = [...(sub.pastDueNotified ?? []).filter((k) => k !== key), key].slice(-NOTIFIED_KEEP);
  if (sub.pastDueKey === key) sub.pastDueKey = undefined;
}

/** The key of the "your subscription has ended" note for this record (one note per way of ending). */
export const endNoticeKeyFor = (sub: SubscriptionRecord, how: EndedHow): string => `${sub.subscriptionId}:${how}`;

/**
 * STOP: nothing that was owed is sent after START (no backlog), and that includes the billing notes. They are marked as told (they are
 * not sent; the state itself is untouched, so any later text from an ended person still gets the way to restart).
 */
export function settleBillingNotes(profile: Pick<Profile, 'paidAt' | 'subscription'>, now: Date): void {
  const sub = profile.subscription;
  if (!sub) return;
  const owed = pastDueOwed(sub);
  if (owed) markPastDueTold(sub, owed);
  const a = accessOf(profile, now);
  if (a.state === 'ended' && a.how) sub.endNoticeKey = endNoticeKeyFor(sub, a.how);
}

/**
 * What the simulator's "pretend I paid" button stores: the fields a real checkout's events would (a made-up customer and subscription, active,
 * a month's period). SIMULATOR=1 only (server/linkRoutes.ts). `eventAt` 0: it is not a Stripe event, so any real one is newer.
 */
export function simulatedSubscription(now: Date): SubscriptionRecord {
  const rand = randomBytes(8).toString('hex');
  return {
    customerId: `cus_sim_${rand}`, subscriptionId: `sub_sim_${rand}`, status: 'active', cancelAtPeriodEnd: false, eventAt: 0,
    currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 3_600_000).toISOString(),
  };
}
