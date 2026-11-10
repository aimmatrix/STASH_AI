// The Stripe customer portal for the CANCEL / BILLING texts (task 5.2). Built from the environment; nothing here reads a person's data.
import type { Deps } from '../types';
import { createPortalSession, invoiceOfPayment, stripeConfig, type Fetch } from '../server/stripe';

/**
 * Where the portal sends them back to: STRIPE_PORTAL_RETURN_URL when it is a plain http(s) address, otherwise Stash's own
 * "head back to your chat" page on the public base URL. (A value that is not a web address is ignored, never passed on to Stripe.)
 */
export function portalReturnUrl(env: Record<string, string | undefined>, baseUrl: string): string {
  const set = env.STRIPE_PORTAL_RETURN_URL?.trim();
  if (set && /^https?:\/\/[^\s]+$/.test(set)) return set;
  return `${baseUrl.replace(/\/+$/, '')}/billing/back`;
}

/** The billing port for Deps: undefined without STRIPE_SECRET_KEY (the CANCEL / BILLING texts then say it can't be opened). */
export function createBilling(o: { env: Record<string, string | undefined>; baseUrl: string; fetch?: Fetch }): Deps['billing'] {
  const cfg = stripeConfig(o.env);
  if (!cfg) return undefined;
  const returnUrl = portalReturnUrl(o.env, o.baseUrl);
  return {
    portalUrl: (customerId) => createPortalSession(cfg, { customerId, returnUrl }, o.fetch),
    invoiceOfPayment: (paymentIntentId) => invoiceOfPayment(cfg, paymentIntentId, o.fetch),
  };
}
