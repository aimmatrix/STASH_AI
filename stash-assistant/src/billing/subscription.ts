// Access follows the subscription (task 5.2), with founders on top (task 8.3). THE one place that decides whether a person has access:
// everything that used to read `profile.paidAt` asks here instead (brain/trial.ts, brain/stop.ts, the pay page). Pure: no store or network
// (the founder list is read through billing/founders.ts, cached).
//
//   active / trialing                      access; with cancel-at-period-end, access until the paid period ends, then none
//   past_due                               access continues (the card is being retried); one note asks them to update it
//   unpaid / canceled / incomplete_expired access until the paid period ends (a lapsed one has none left), then none
//   incomplete                             not paid yet: as if there were no record
//   a full refund of the current payment   none, now
//   a FOUNDER (billing/founders.ts)        when the above gives no access: access while their free period runs (the beta, then until
//                                          three calendar months after LAUNCH_DATE). This replaces the old "paidAt only keeps access for
//                                          ever" rule: a paidAt-only person is a founder, free until then, then the normal end-of-free flow.
//
// FAIL-SAFE (a payer): when a state cannot be placed (an unknown status, a missing end date on a status that continues) access is KEPT.
// The only things that end access are a status Stripe sent, a refund, the paid period running out, and a founder's free period ending
// (never before its date, and never before the pay link has gone: brain/trial.ts runs the end-of-free flow first).
import { randomBytes } from 'node:crypto';
import type { Profile, SubscriptionRecord } from '../types';
import { founderFreeNow, type FounderEnv, type FounderProfile } from './founders';

export type AccessState = 'founder' | 'active' | 'cancelling' | 'past_due' | 'ended' | 'none';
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

/** Access from the subscription record alone (no founder rule). No record, or an incomplete one: none. */
export function subscriptionAccess(profile: Pick<Profile, 'subscription'>, now: Date): Access {
  const sub = profile.subscription;
  if (!sub || sub.status === 'incomplete') return { access: false, state: 'none' };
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

/** The one access rule: the subscription, then a founder's free period. */
export function accessOf(profile: FounderProfile, now: Date, env: FounderEnv = process.env): Access {
  const a = subscriptionAccess(profile, now);
  if (a.access) return a;
  if (founderFreeNow(profile, now, env)) return { access: true, state: 'founder' };
  return a;
}

/**
 * After a full refund, may the person be sent a link to pay again? Only once the refunded subscription is over at Stripe (task 8.3: the
 * refund cancels it at once). While it may still be live (the cancel failed), a second checkout could leave them with two subscriptions,
 * so no restart link goes (FAIL-SAFE: never invite a second live subscription; the operator line asks for the manual cancel).
 */
export function restartAllowed(sub: SubscriptionRecord | undefined): boolean {
  return !sub?.refundedAt || sub.status === 'canceled' || sub.status === 'incomplete_expired';
}

/** Has this person ever paid (so the trial messages never apply to them)? */
export function everPaid(profile: Pick<Profile, 'paidAt' | 'subscription'>): boolean {
  const sub = profile.subscription;
  return Boolean(profile.paidAt) || (sub !== undefined && sub.status !== 'incomplete');
}

/** Will they be charged again? True only for a live, renewing subscription (a founder with none is never charged). */
export function billingRuns(profile: Pick<Profile, 'paidAt' | 'subscription'>, now: Date): boolean {
  const a = subscriptionAccess(profile, now);
  return a.state === 'active' || a.state === 'past_due';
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
  const a = subscriptionAccess(profile, now);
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
