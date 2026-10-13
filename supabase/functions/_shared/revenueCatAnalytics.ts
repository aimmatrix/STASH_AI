// Pure helpers for the RevenueCat webhook: which PostHog events an event type
// produces, the exact properties they carry, a deterministic event uuid (so a
// replay or retry lands on the SAME PostHog event instead of a second one), and
// the ledger row. No I/O here, so the shapes are unit-tested without Deno.
//
// Privacy: server-side events carry the product, store, billing period, price +
// currency and environment, and the user's id as distinct_id. Nothing else
// financial (no balances, no transaction data, no names). The client keeps its
// own rule of never sending a price (lib/analytics.ts); this is the one
// deliberate exception, requested for revenue reconciliation in PostHog.

import { proPlanFor } from './revenueCatState.ts';

export interface AnalyticsEvent {
    name: string;
    props: Record<string, unknown>;
}

type Payload = Record<string, unknown>;

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** RevenueCat sends SANDBOX / PRODUCTION; PostHog gets the lowercase word. */
export function eventEnvironment(payload: Payload): 'sandbox' | 'production' | 'unknown' {
    const env = str(payload.environment)?.toUpperCase();
    if (env === 'SANDBOX') return 'sandbox';
    if (env === 'PRODUCTION') return 'production';
    return 'unknown';
}

/**
 * Price and the currency it is quoted in, kept together. RevenueCat sends the
 * purchase price in the buyer's currency (price_in_purchased_currency) AND a
 * USD `price`; mixing one with the other's currency would mislabel revenue, so
 * the USD figure is only used with the USD label.
 */
export function eventPrice(payload: Payload): { price: number; currency: string } | null {
    const local = payload.price_in_purchased_currency;
    const currency = str(payload.currency)?.toUpperCase();
    if (typeof local === 'number' && Number.isFinite(local) && currency) return { price: local, currency };
    const usd = payload.price;
    if (typeof usd === 'number' && Number.isFinite(usd)) return { price: usd, currency: 'USD' };
    return null;
}

export function analyticsProps(eventType: string, payload: Payload): Record<string, unknown> {
    const props: Record<string, unknown> = {
        source: 'revenuecat_webhook',
        rc_event_type: eventType,
        environment: eventEnvironment(payload),
    };
    const eventId = str(payload.id);
    if (eventId) props.rc_event_id = eventId;
    const productId = str(payload.product_id);
    if (productId) {
        props.product_id = productId;
        props.plan = proPlanFor(productId);
    }
    const newProductId = str(payload.new_product_id);
    if (newProductId) props.new_product_id = newProductId;
    const store = str(payload.store);
    if (store) props.store = store;
    const period = str(payload.period_type);
    if (period) props.period_type = period;
    const price = eventPrice(payload);
    if (price) { props.price = price.price; props.currency = price.currency; }
    if (payload.is_trial_conversion === true) props.is_trial_conversion = true;
    const cancelReason = str(payload.cancel_reason);
    if (cancelReason) props.cancel_reason = cancelReason;
    const expirationReason = str(payload.expiration_reason);
    if (expirationReason) props.expiration_reason = expirationReason;
    return props;
}

/**
 * Event types -> PostHog events.
 *   INITIAL_PURCHASE / NON_RENEWING_PURCHASE  subscription_started (+ trial_started for a trial)
 *   RENEWAL                                   subscription_renewed (+ trial_converted for a trial's first charge)
 *   CANCELLATION                              subscription_cancelled, or subscription_refunded when
 *                                             RevenueCat says customer support issued a refund
 *   EXPIRATION                                subscription_expired
 *   BILLING_ISSUE                             subscription_billing_issue
 *   PRODUCT_CHANGE                            subscription_product_changed
 * A refund is reported ONLY as subscription_refunded so cancelled + refunded
 * never count the same person twice.
 */
export function subscriptionAnalyticsEvents(eventType: string, payload: Payload): AnalyticsEvent[] {
    const props = analyticsProps(eventType, payload);
    const out: AnalyticsEvent[] = [];
    switch (eventType) {
        case 'INITIAL_PURCHASE':
        case 'NON_RENEWING_PURCHASE':
            // A trial signup and a straight paid purchase both arrive as
            // INITIAL_PURCHASE; period_type is RevenueCat's only signal.
            if (payload.period_type === 'TRIAL') out.push({ name: 'trial_started', props });
            out.push({ name: 'subscription_started', props });
            break;
        case 'RENEWAL':
            out.push({ name: 'subscription_renewed', props });
            if (payload.is_trial_conversion === true) out.push({ name: 'trial_converted', props });
            break;
        case 'CANCELLATION':
            out.push({
                name: str(payload.cancel_reason) === 'CUSTOMER_SUPPORT' ? 'subscription_refunded' : 'subscription_cancelled',
                props,
            });
            break;
        case 'EXPIRATION':
            out.push({ name: 'subscription_expired', props });
            break;
        case 'BILLING_ISSUE':
            out.push({ name: 'subscription_billing_issue', props });
            break;
        case 'PRODUCT_CHANGE':
            out.push({ name: 'subscription_product_changed', props });
            break;
        default:
            break;
    }
    return out;
}

/**
 * A stable, valid-looking UUID from a seed (cyrb128, 4 x 32-bit lanes). PostHog
 * drops a capture whose uuid it has already stored, so the same RevenueCat
 * event (retried delivery, manual "Resend") cannot become a second PostHog event.
 * Not cryptographic and not meant to be: it is a dedupe key.
 */
export function deterministicUuid(seed: string): string {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < seed.length; i++) {
        const k = seed.charCodeAt(i);
        h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
        h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
        h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
        h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    const hex = [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1]
        .map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
    const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The body POSTed to PostHog /capture/. `timestamp` is the store event's time, so a late retry is not dated "now". */
export function captureBody(
    apiKey: string,
    event: AnalyticsEvent,
    distinctId: string,
    payload: Payload,
): Record<string, unknown> {
    const body: Record<string, unknown> = {
        api_key: apiKey,
        event: event.name,
        distinct_id: distinctId,
        properties: event.props,
    };
    const eventId = str(payload.id);
    if (eventId) body.uuid = deterministicUuid(`${eventId}:${event.name}:${distinctId}`);
    const at = payload.event_timestamp_ms;
    if (typeof at === 'number' && Number.isFinite(at)) body.timestamp = new Date(at).toISOString();
    return body;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function appUserIdKind(id: unknown): 'uuid' | 'anonymous' | 'other' | 'none' {
    if (typeof id !== 'string' || !id) return 'none';
    if (UUID_RE.test(id)) return 'uuid';
    if (id.startsWith('$RCAnonymousID')) return 'anonymous';
    return 'other';
}

/** The ledger claim payload (public.claim_revenuecat_webhook_event). Null when the event has no id to key on. */
export function ledgerPayload(payload: Payload): Record<string, unknown> | null {
    const eventId = str(payload.id);
    if (!eventId) return null;
    const kind = appUserIdKind(payload.app_user_id);
    const out: Record<string, unknown> = {
        event_id: eventId,
        event_type: str(payload.type) ?? 'UNKNOWN',
        app_user_id_kind: kind,
        user_id: kind === 'uuid' ? payload.app_user_id : null,
        product_id: str(payload.product_id),
        store: str(payload.store),
        environment: eventEnvironment(payload),
        period_type: str(payload.period_type),
        currency: str(payload.currency)?.toUpperCase() ?? null,
    };
    const local = payload.price_in_purchased_currency;
    if (typeof local === 'number' && Number.isFinite(local)) out.price_in_purchased_currency = local;
    const at = payload.event_timestamp_ms;
    if (typeof at === 'number' && Number.isFinite(at)) out.event_at_ms = at;
    return out;
}
