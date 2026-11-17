// The one payment-provider seam (task 8.3). Checkout, the customer portal, cancelling and the refund lookup go through this small
// interface, so a second provider (Paystack, for Nigeria) can be added beside Stripe later without touching the callers. Stripe is the
// only implementation (billing/portal.ts createBilling). No Paystack code exists.
//
// `Deps.billing` (types.ts) still names only the two methods it had before (portalUrl, invoiceOfPayment); the object built at start-up
// is a full PaymentProvider. `paymentProvider(deps)` reads the full interface back, and anything that is not one (an older mock) is
// treated as "no provider": a cancel then logs the operator line, never pretends it was done.
import type { Deps, UserState } from '../types';
import { errorName } from '../log';
import { stripeWhy } from '../server/stripe';

export interface CheckoutInput {
  token: string;
  userId: string;
  baseUrl: string;
  email?: string;
  price: { currency: string; amountMinor: number };
}

/** A checkout as the provider returns it: where to send the person, and the fields the grant checks read (billing/stripeEvents.ts). */
export type CheckoutSession = { id: string; url?: string | null; status?: string | null; metadata?: Record<string, string> | null } & Record<string, unknown>;

export interface PaymentProvider {
  readonly id: 'stripe';
  /** A new monthly checkout at exactly this price. */
  createCheckout(i: CheckoutInput): Promise<CheckoutSession>;
  /** A checkout read back on the way back from the provider. */
  checkoutSession(sessionId: string): Promise<CheckoutSession>;
  /** A short-lived page where a subscriber updates their card or cancels. */
  portalUrl(customerId: string): Promise<string>;
  /** Ends the subscription now (no more charges). Resolves when the provider has no such subscription either. */
  cancelSubscription(subscriptionId: string): Promise<void>;
  /** Which invoice a payment belongs to (the refund lookup); null when the provider has no such payment. */
  invoiceOfPayment(paymentIntentId: string): Promise<string | null>;
  /**
   * Stops charging a subscription without ending it (a founder's, for the founder period: billing/founderPause.ts). `resumesAt` is when
   * charging starts again by itself; null = no end set yet. Resolves when the provider has no such subscription either. Optional: a
   * provider without it cannot pause (the caller logs the operator line and tries again later).
   */
  pauseCollection?(subscriptionId: string, resumesAt: Date | null): Promise<void>;
  /** Ends a pause set by pauseCollection, so the next payment is collected as normal. */
  resumeCollection?(subscriptionId: string): Promise<void>;
  /**
   * Hardening B9 (DAT-6): deletes the customer (their email and card details) at the provider, after "delete my data". Resolves when the
   * provider has no such customer either. Optional: without it the caller logs the operator line.
   */
  deleteCustomer?(customerId: string): Promise<void>;
}

/** The full provider behind deps.billing, or undefined when there is none (no key) or it is not a full one. */
export function paymentProvider(deps: Pick<Deps, 'billing'>): PaymentProvider | undefined {
  const b = deps.billing as Partial<PaymentProvider> | undefined;
  return b && typeof b.cancelSubscription === 'function' && typeof b.portalUrl === 'function' ? (b as PaymentProvider) : undefined;
}

/** Statuses after which Stripe will never charge this subscription again: nothing to cancel. */
const OVER = new Set(['canceled', 'incomplete_expired']);

/** Does this subscription still need cancelling at the provider? (A simulator's made-up one never does: it does not exist there.) */
export function cancellable(state: UserState): string | undefined {
  const sub = state.profile.subscription;
  if (!sub || OVER.has(sub.status) || sub.subscriptionId.startsWith('sub_sim_')) return undefined;
  return sub.subscriptionId;
}

export type CancelResult = 'none' | 'done' | 'failed';

/**
 * Cancels a person's subscription now, for `why` (a delete, a full refund). 'none' = nothing live to cancel.
 *
 * FAIL-SAFE (never leave a subscription billing silently): when it cannot be done (no provider, a Stripe error, a time-out) ONE operator
 * line says billing needs a manual cancel. That line names the provider's subscription id, because after a delete it is the only handle
 * left to find it by, and never a secret, a phone number, an email or Stripe's own words.
 */
export async function cancelNow(deps: Pick<Deps, 'billing' | 'log'>, state: UserState, why: 'delete' | 'refund'): Promise<CancelResult> {
  const subscriptionId = cancellable(state);
  if (!subscriptionId) return 'none';
  const provider = paymentProvider(deps);
  if (!provider) {
    deps.log?.(`billing needs a manual cancel: ${why}, subscription ${subscriptionId}, payments not set up`);
    return 'failed';
  }
  try {
    await provider.cancelSubscription(subscriptionId);
    return 'done';
  } catch (err) {
    deps.log?.(`billing needs a manual cancel: ${why}, subscription ${subscriptionId}, ${errorName(err)}${stripeWhy(err)}`);
    return 'failed';
  }
}

/**
 * Hardening B9 (DAT-6): after "delete my data" (and the cancel), the person's customer at the provider (email, card) is deleted too. A
 * made-up simulator customer is never asked about. FAIL-SAFE: a failure never stops the delete; ONE operator line names the customer id
 * (the only handle left) so the owner can delete it by hand, never an email, a phone or the provider's own words.
 */
export async function deleteCustomerNow(deps: Pick<Deps, 'billing' | 'log'>, state: UserState): Promise<'none' | 'done' | 'failed'> {
  const customerId = state.profile.subscription?.customerId;
  if (!customerId || customerId.startsWith('cus_sim_')) return 'none';
  const safe = /^[A-Za-z0-9_]{1,100}$/.test(customerId) ? customerId : 'unreadable';
  const provider = paymentProvider(deps);
  if (!provider?.deleteCustomer) {
    deps.log?.(`billing needs a manual customer delete: customer ${safe}, payments not set up`);
    return 'failed';
  }
  try {
    await provider.deleteCustomer(customerId);
    return 'done';
  } catch (err) {
    deps.log?.(`billing needs a manual customer delete: customer ${safe}, ${errorName(err)}${stripeWhy(err)}`);
    return 'failed';
  }
}
