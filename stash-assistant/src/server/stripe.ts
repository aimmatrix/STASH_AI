// Stripe Checkout for the paid waitlist, over the REST API with fetch (no SDK,
// same as the Twilio transport). Only three calls: create a Checkout Session,
// read one back, and verify a webhook's signature.
import { createHmac, timingSafeEqual } from 'node:crypto';

/** What early access costs, in pence. web/waitlist.html shows the same figure (a test checks they match). */
export const EARLY_ACCESS_PENCE = 499;
export const EARLY_ACCESS_CURRENCY = 'gbp';

export interface StripeConfig { secretKey: string; webhookSecret?: string }

export function stripeConfig(env: Record<string, string | undefined>): StripeConfig | null {
  const secretKey = env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return { secretKey, webhookSecret: env.STRIPE_WEBHOOK_SECRET?.trim() || undefined };
}

/** The parts of a Checkout Session we read. */
export interface CheckoutSession {
  id: string;
  url?: string | null;
  status?: string | null;          // 'open' | 'complete' | 'expired'
  payment_status?: string | null;  // 'paid' | 'unpaid' | 'no_payment_required'
  amount_total?: number | null;
  currency?: string | null;
  payment_intent?: string | null;
  client_reference_id?: string | null;
  customer_details?: { email?: string | null } | null;
}

export type Fetch = typeof fetch;

/** `status` and `code` are Stripe's HTTP status and error code (a short word like `resource_missing`): safe to log. The message is Stripe's own text and may echo what was sent. */
export class StripeError extends Error {
  /** Stripe's own words: never printed to a log (src/log.ts safeError). */
  readonly thirdParty = true;
  constructor(message: string, readonly status?: number, readonly code?: string) { super(message); }
}

/**
 * What a Stripe HTTP status means, in OUR words (Stripe's own message is never logged: it can echo what was sent). "" when not a StripeError
 * or no status. 401 is Stripe's answer to a key it does not accept.
 */
export function stripeWhy(err: unknown): string {
  const status = err instanceof StripeError ? err.status : undefined;
  if (status === undefined) return '';
  const why = status === 401 ? 'Invalid API Key: Stripe refused the key'
    : status === 403 ? 'the key is not allowed to do this'
    : status === 429 ? 'Stripe says too many requests'
    : status >= 500 ? 'Stripe had a problem'
    : status === 404 ? 'Stripe has no such object'
    : 'Stripe refused the request';
  return `: ${why}`;
}

const API = 'https://api.stripe.com/v1';

/**
 * How long any one Stripe call may take before it is given up (task 8.3). Every Stripe request in this service passes
 * `stripeSignal()`: a hung Stripe never holds a pay page, a CANCEL reply, a delete or a webhook open. A call that times out
 * fails like any other Stripe failure (each caller's fail-safe applies: no grant, keep access, the operator line on a cancel).
 */
export const STRIPE_TIMEOUT_MS = 8_000;
/** A fresh abort signal for one Stripe call (STRIPE_TIMEOUT_MS). */
export const stripeSignal = (): AbortSignal => AbortSignal.timeout(STRIPE_TIMEOUT_MS);

async function call<T>(cfg: StripeConfig, f: Fetch, method: 'GET' | 'POST' | 'DELETE', path: string, form?: Record<string, string>, idempotencyKey?: string): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${cfg.secretKey}` };
  if (form) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const res = await f(`${API}${path}`, { method, headers, body: form ? new URLSearchParams(form).toString() : undefined, signal: stripeSignal() });
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: string } } & T;
  if (!res.ok) throw new StripeError(body.error?.message ?? `Stripe answered ${res.status}`, res.status, body.error?.code);
  return body;
}

export function createCheckoutSession(
  cfg: StripeConfig,
  i: { entryId: string; baseUrl: string; attempt: number },
  f: Fetch = fetch,
): Promise<CheckoutSession> {
  return call<CheckoutSession>(cfg, f, 'POST', '/checkout/sessions', {
    mode: 'payment',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': EARLY_ACCESS_CURRENCY,
    'line_items[0][price_data][unit_amount]': String(EARLY_ACCESS_PENCE),
    'line_items[0][price_data][product_data][name]': 'Stash early access',
    'line_items[0][price_data][product_data][description]': 'Beta test Stash before launch, plus 3 months free when it launches.',
    // A customer record lets the 3 free months be attached to them at launch.
    customer_creation: 'always',
    client_reference_id: i.entryId,
    'metadata[waitlist_entry]': i.entryId,
    'payment_intent_data[metadata][waitlist_entry]': i.entryId,
    submit_type: 'pay',
    locale: 'en-GB',
    'custom_text[submit][message]': "You'll get beta access before launch and 3 months free when Stash launches.",
    success_url: `${i.baseUrl}/waitlist?paid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${i.baseUrl}/waitlist?cancelled=1`,
  }, `waitlist-${i.entryId}-${i.attempt}`);
}

export function retrieveCheckoutSession(cfg: StripeConfig, sessionId: string, f: Fetch = fetch): Promise<CheckoutSession> {
  return call<CheckoutSession>(cfg, f, 'GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`);
}

/**
 * A Stripe Customer Portal session (task 5.2): the page where a subscriber updates their card or cancels. POST /v1/billing_portal/sessions
 * with the customer id and where to send them back to. The URL it returns is short-lived, so it is made when it is asked for and never kept.
 * (The portal must be set up once in the Stripe dashboard: Settings > Billing > Customer portal.)
 */
export async function createPortalSession(cfg: StripeConfig, i: { customerId: string; returnUrl: string }, f: Fetch = fetch): Promise<string> {
  if (!/^[A-Za-z0-9_]{3,100}$/.test(i.customerId)) throw new StripeError('bad customer id');
  const s = await call<{ url?: string | null }>(cfg, f, 'POST', '/billing_portal/sessions', { customer: i.customerId, return_url: i.returnUrl });
  if (!s.url) throw new StripeError('no url');
  return s.url;
}

/**
 * Which invoice a payment belongs to (task 5.2): GET /v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]=pi_...&limit=1, read
 * `data[0].invoice`. Stripe's newer API versions (2025-03-31 "basil" on) no longer put the invoice on a charge or the payment on an invoice, so a
 * refund can only be tied to the current invoice by asking. UNVERIFIED: the endpoint and its query shape are written from Stripe's documentation
 * and have not been called live. Returns null when Stripe has no such payment; throws StripeError on a Stripe error or an answer that is not an id.
 */
export async function invoiceOfPayment(cfg: StripeConfig, paymentIntentId: string, f: Fetch = fetch): Promise<string | null> {
  if (!/^[A-Za-z0-9_]{3,100}$/.test(paymentIntentId)) throw new StripeError('bad payment id');
  const q = new URLSearchParams({ 'payment[type]': 'payment_intent', 'payment[payment_intent]': paymentIntentId, limit: '1' });
  const s = await call<{ data?: { invoice?: unknown }[] }>(cfg, f, 'GET', `/invoice_payments?${q.toString()}`);
  const first = Array.isArray(s.data) ? s.data[0] : undefined;
  if (!first) return null;
  const inv = typeof first.invoice === 'string' ? first.invoice : (first.invoice as { id?: unknown } | null | undefined)?.id;
  if (typeof inv !== 'string' || !/^[A-Za-z0-9_]{3,100}$/.test(inv)) throw new StripeError('no invoice id');
  return inv;
}

/**
 * Ends a subscription NOW (task 8.3): DELETE /v1/subscriptions/{id}. No proration or refund is asked for; Stripe stops billing at once.
 * Used when a person deletes their data and when their current payment is fully refunded. A subscription Stripe does not have (404) is
 * already gone, so there is nothing left to bill: that counts as done. Throws StripeError on anything else (the caller logs the operator line).
 */
export async function cancelSubscriptionNow(cfg: StripeConfig, subscriptionId: string, f: Fetch = fetch): Promise<void> {
  if (!/^[A-Za-z0-9_]{3,100}$/.test(subscriptionId)) throw new StripeError('bad subscription id');
  try {
    await call<{ status?: string }>(cfg, f, 'DELETE', `/subscriptions/${encodeURIComponent(subscriptionId)}`);
  } catch (err) {
    if (err instanceof StripeError && err.status === 404) return;
    throw err;
  }
}

/**
 * Hardening B9 (DAT-6): deletes a customer (DELETE /v1/customers/{id}) after "delete my data". A customer Stripe does not have (404) is
 * already gone. UNVERIFIED against real Stripe (written from its documentation, like cancelSubscriptionNow).
 */
export async function deleteCustomerAtStripe(cfg: StripeConfig, customerId: string, f: Fetch = fetch): Promise<void> {
  if (!/^[A-Za-z0-9_]{3,100}$/.test(customerId)) throw new StripeError('bad customer id');
  try {
    await call<{ deleted?: boolean }>(cfg, f, 'DELETE', `/customers/${encodeURIComponent(customerId)}`);
  } catch (err) {
    if (err instanceof StripeError && err.status === 404) return;
    throw err;
  }
}

/**
 * SRV-3: refunds one payment in full (POST /v1/refunds with `payment_intent`), used when a number that already holds a paid early-access
 * place pays again (the checkout answers every number the same, so a second payment can happen). `reason=duplicate` is Stripe's own
 * word for this. The idempotency key is fixed per payment, so a retry (webhook and success page both asking) never refunds twice.
 * UNVERIFIED against real Stripe (written from its documentation). Throws StripeError on a Stripe error.
 */
export async function refundPaymentAtStripe(cfg: StripeConfig, paymentIntentId: string, f: Fetch = fetch): Promise<{ id?: string; status?: string }> {
  if (!/^[A-Za-z0-9_]{3,100}$/.test(paymentIntentId)) throw new StripeError('bad payment id');
  return call<{ id?: string; status?: string }>(cfg, f, 'POST', '/refunds', {
    payment_intent: paymentIntentId,
    reason: 'duplicate',
    'metadata[stash_reason]': 'waitlist_repeat_payment',
  }, `waitlist-repeat-refund-${paymentIntentId}`);
}

/**
 * Pauses collection on a subscription (a founder's, for the founder period: billing/founderPause.ts). POST /v1/subscriptions/{id} with
 * `pause_collection[behavior]=void` (invoices made while paused are voided: nothing is charged, nothing is owed later) and, when the end
 * is known, `pause_collection[resumes_at]` (Unix seconds): Stripe then resumes by itself. With no `resumesAtS` the pause has no end until
 * it is set again with one, or resumed. Calling it again with a new time replaces the pause. The subscription stays `active`.
 * UNVERIFIED against real Stripe (written from its documentation). A subscription Stripe does not have (404) has nothing to charge, so
 * that counts as done. Throws StripeError on anything else.
 */
export async function pauseSubscriptionCollection(cfg: StripeConfig, subscriptionId: string, resumesAtS: number | null, f: Fetch = fetch): Promise<void> {
  if (!/^[A-Za-z0-9_]{3,100}$/.test(subscriptionId)) throw new StripeError('bad subscription id');
  if (resumesAtS !== null && (!Number.isInteger(resumesAtS) || resumesAtS <= 0)) throw new StripeError('bad resume time');
  try {
    await call<{ status?: string }>(cfg, f, 'POST', `/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      'pause_collection[behavior]': 'void',
      ...(resumesAtS !== null ? { 'pause_collection[resumes_at]': String(resumesAtS) } : {}),
    });
  } catch (err) {
    if (err instanceof StripeError && err.status === 404) return;
    throw err;
  }
}

/**
 * Ends a pause set by pauseSubscriptionCollection: POST /v1/subscriptions/{id} with `pause_collection=` (an empty value unsets it), so
 * the next invoice is collected as normal. UNVERIFIED against real Stripe. A 404 counts as done (nothing there to resume).
 */
export async function resumeSubscriptionCollection(cfg: StripeConfig, subscriptionId: string, f: Fetch = fetch): Promise<void> {
  if (!/^[A-Za-z0-9_]{3,100}$/.test(subscriptionId)) throw new StripeError('bad subscription id');
  try {
    await call<{ status?: string }>(cfg, f, 'POST', `/subscriptions/${encodeURIComponent(subscriptionId)}`, { pause_collection: '' });
  } catch (err) {
    if (err instanceof StripeError && err.status === 404) return;
    throw err;
  }
}

/** A subscription Checkout session as Stripe returns it (the first four fields are read here; applyCheckoutSession reads the rest). */
export type SubSession = { id: string; url?: string | null; status?: string | null; metadata?: Record<string, string> | null } & Record<string, unknown>;

/** The monthly price (billing/price.ts), billed by Stripe (no app store cut). The amount is always the one Stash shows. */
export function createSubscriptionCheckout(
  cfg: StripeConfig,
  i: { token: string; userId: string; baseUrl: string; price: { currency: string; amountMinor: number } },
  f: Fetch = fetch,
): Promise<SubSession> {
  return call<SubSession>(cfg, f, 'POST', '/checkout/sessions', {
    // Security review 4 Dec 2026: NO customer_email. The sign-up email is never verified (anyone can fill the form in with someone else's
    // number and any address), and a pre-filled address is locked on Stripe's page, so receipts could go to a stranger. Stripe asks the
    // person paying for their email itself.
    mode: 'subscription',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': i.price.currency.toLowerCase(),
    'line_items[0][price_data][unit_amount]': String(i.price.amountMinor),
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][product_data][name]': 'Stash',
    client_reference_id: i.userId,
    'metadata[stash_pay_token]': i.token,
    'subscription_data[metadata][stash_pay_token]': i.token,
    // The subscription's own events (created, updated, deleted) carry no session, so they name the person themselves.
    'subscription_data[metadata][stash_user]': i.userId,
    locale: 'en-GB',
    success_url: `${i.baseUrl}/pay/${i.token}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${i.baseUrl}/pay/${i.token}`,
  });
}

/** A subscription Checkout session read back (the way back from Stripe). Rejects an id that is not a Checkout session id. */
export function retrieveSubscriptionCheckout(cfg: StripeConfig, sessionId: string, f: Fetch = fetch): Promise<SubSession> {
  if (!CHECKOUT_SESSION_ID.test(sessionId)) return Promise.reject(new StripeError('bad session id'));
  return call<SubSession>(cfg, f, 'GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`);
}

export const CHECKOUT_SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;

/**
 * Stripe-Signature: "t=<unix>,v1=<hex>[,v1=<hex>]". The signed payload is
 * `${t}.${rawBody}`, HMAC-SHA256 with the endpoint's whsec_ secret.
 */
export function verifyStripeSignature(rawBody: string, header: string | undefined, secret: string, nowMs = Date.now(), toleranceS = 300): boolean {
  if (!header) return false;
  let t: string | undefined;
  const sigs: string[] = [];
  for (const part of header.split(',')) {
    const [k, v] = part.split('=', 2).map((s) => s.trim());
    if (k === 't') t = v;
    else if (k === 'v1' && v) sigs.push(v);
  }
  if (!t || !/^\d+$/.test(t) || sigs.length === 0) return false;
  if (Math.abs(nowMs / 1000 - Number(t)) > toleranceS) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex'));
  return sigs.some((s) => {
    const got = Buffer.from(s);
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

export function signStripePayload(rawBody: string, secret: string, t: number): string {
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex')}`;
}
