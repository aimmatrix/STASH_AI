// The Stripe PaymentProvider (billing/provider.ts): checkout, the customer portal for the CANCEL / BILLING texts, cancelling a
// subscription now, the refund lookup (tasks 5.2, 8.3), and pausing a founder's subscription for the founder period (founderPause.ts). Built from the environment; nothing here reads a person's data.
// Every call has the STRIPE_TIMEOUT_MS limit (server/stripe.ts).
import type { PaymentProvider } from './provider';
import {
  cancelSubscriptionNow, createPortalSession, deleteCustomerAtStripe, createSubscriptionCheckout, invoiceOfPayment, pauseSubscriptionCollection, resumeSubscriptionCollection,
  retrieveSubscriptionCheckout, stripeConfig, type Fetch,
} from '../server/stripe';

/**
 * Where the portal sends them back to: STRIPE_PORTAL_RETURN_URL when it is a plain http(s) address, otherwise Stash's own
 * "head back to your chat" page on the public base URL. (A value that is not a web address is ignored, never passed on to Stripe.)
 */
export function portalReturnUrl(env: Record<string, string | undefined>, baseUrl: string): string {
  const set = env.STRIPE_PORTAL_RETURN_URL?.trim();
  if (set && /^https?:\/\/[^\s]+$/.test(set)) return set;
  return `${baseUrl.replace(/\/+$/, '')}/billing/back`;
}

/** The payment provider for Deps: undefined without STRIPE_SECRET_KEY (the CANCEL / BILLING texts then say it can't be opened). */
export function createBilling(o: { env: Record<string, string | undefined>; baseUrl: string; fetch?: Fetch }): PaymentProvider | undefined {
  const cfg = stripeConfig(o.env);
  if (!cfg) return undefined;
  const returnUrl = portalReturnUrl(o.env, o.baseUrl);
  // The fetch is read at call time (o.fetch ?? the global), so a test or a later polyfill of the global is honoured.
  const f = (): Fetch => o.fetch ?? fetch;
  return {
    id: 'stripe',
    createCheckout: (i) => createSubscriptionCheckout(cfg, i, f()),
    checkoutSession: (sessionId) => retrieveSubscriptionCheckout(cfg, sessionId, f()),
    portalUrl: (customerId) => createPortalSession(cfg, { customerId, returnUrl }, f()),
    cancelSubscription: (subscriptionId) => cancelSubscriptionNow(cfg, subscriptionId, f()),
    deleteCustomer: (customerId) => deleteCustomerAtStripe(cfg, customerId, f()), // hardening B9 (DAT-6)
    invoiceOfPayment: (paymentIntentId) => invoiceOfPayment(cfg, paymentIntentId, f()),
    pauseCollection: (subscriptionId, resumesAt) =>
      pauseSubscriptionCollection(cfg, subscriptionId, resumesAt ? Math.floor(resumesAt.getTime() / 1000) : null, f()),
    resumeCollection: (subscriptionId) => resumeSubscriptionCollection(cfg, subscriptionId, f()),
  };
}
