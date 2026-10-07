// Only receipt-backed, free native store transactions can confirm creator
// offers. Subscriber attributes are user editable, so never use them as proof.
const DAY_MS = 86400000;
const HOUR_MS = 3600000;
// The longest creator offer is one calendar month: 31 days, with two hours of
// slack for a daylight-saving shift. A creator trial can also carry its own,
// shorter length (creator_promo_codes.trial_days, e.g. QUIET = 7 days). This
// helper does not know which code a receipt belongs to, so it only drops what no
// creator offer could be: shorter than a day or longer than a month.
// confirm_creator_store_promo holds the receipt to the exact window of the code
// the user claimed (trial_days +/- 2h, else a 28-31 day month).
export const CREATOR_OFFER_MAX_MS = 31 * DAY_MS + 2 * HOUR_MS;
export const CREATOR_OFFER_PLAUSIBLE_MIN_MS = DAY_MS - 2 * HOUR_MS;

// RevenueCat sends `price: 0` for a free redemption, but documents the field as
// nullable ("can be null if unknown"). Confirmation is one-shot — there is no
// later event that can confirm the same claim — so a null price with an
// explicit zero in the purchased currency is treated as free rather than
// stranding a real redeemer as permanently pending. Anything non-zero is paid.
function isFreeReceipt(event: Record<string, unknown>): boolean {
  const local = event.price_in_purchased_currency;
  if (typeof local === 'number' && local !== 0) return false;
  if (event.price === 0) return true;
  return (event.price === null || event.price === undefined) && local === 0;
}

/**
 * RevenueCat's `offer_code` is the App Store `offerIdentifier` (the offer
 * reference name or the custom code), but on Google Play it is the Play
 * *promotion code* — NOT the subscription offer id. A creator trial bought as a
 * `SubscriptionOption` therefore arrives with `offer_code: null`, and requiring
 * it stranded every Android redeemer as permanently pending. For Play the
 * ledger proves the redemption from the pending claim, the free receipt, the
 * product and the one-month window instead; a code is only forwarded if present.
 */
function offerCode(event: Record<string, unknown>): string | null | undefined {
  if (typeof event.offer_code === 'string' && event.offer_code) return event.offer_code;
  return event.store === 'PLAY_STORE' ? null : undefined;
}

export function creatorPromoConfirmation(event: Record<string, unknown>, allowSandbox = false) {
  const sandbox = event.environment === 'SANDBOX' && allowSandbox;
  const offer = offerCode(event);
  if (!['APP_STORE','PLAY_STORE'].includes(String(event.store)) ||
      (event.environment !== 'PRODUCTION' && !sandbox) ||
      !['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE', 'RENEWAL'].includes(String(event.type)) ||
      !isFreeReceipt(event) || offer === undefined ||
      typeof event.product_id !== 'string' || typeof event.id !== 'string' ||
      typeof event.transaction_id !== 'string' || typeof event.app_user_id !== 'string' ||
      // Required, not optional-with-a-fallback: the ledger stores this id and the
      // conversion views join on it, so accepting a transaction_id here instead
      // would silently never match the lifecycle events that follow.
      typeof event.original_transaction_id !== 'string' || !event.original_transaction_id ||
      typeof event.purchased_at_ms !== 'number' || typeof event.expiration_at_ms !== 'number' ||
      !Number.isFinite(event.purchased_at_ms) || !Number.isFinite(event.expiration_at_ms) ||
      !Array.isArray(event.entitlement_ids) || !event.entitlement_ids.includes('stash_ai_pro')) return null;
  const duration = event.expiration_at_ms - event.purchased_at_ms;
  if (duration <= 0) return null;
  // Store sandboxes compress a trial into minutes; production must be a real
  // trial length. Only the plausible range is checked here (see above).
  if (!sandbox && (duration < CREATOR_OFFER_PLAUSIBLE_MIN_MS || duration > CREATOR_OFFER_MAX_MS)) return null;
  const start = new Date(event.purchased_at_ms);
  const end = new Date(event.expiration_at_ms);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return null;
  return {
    p_store: String(event.store),
    p_original_transaction_id: event.original_transaction_id,
    p_user_id: event.app_user_id,
    p_offer: offer,
    // Play products arrive as `<subscription_id>:<base_plan_id>`; the ledger
    // matches either that or the bare subscription id.
    p_product: event.product_id,
    p_event_id: event.id,
    p_transaction_id: event.transaction_id,
    p_start: start.toISOString(),
    p_until: end.toISOString(),
    p_sandbox: sandbox,
  };
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Payload for `record_store_offer_event` (migration 20260928160100): the
 * store-only creator ledger. A creator's App Store custom offer code (e.g. SARA,
 * shared as an apps.apple.com/redeem link) never passes through the app, so the
 * in-app ledger above never sees it. Every store event is offered; the database
 * keeps the ones carrying an offer_code plus every later event of the same
 * subscription (store + original_transaction_id), because RENEWAL, CANCELLATION
 * and EXPIRATION carry no offer_code. The environment is sent as-is: SANDBOX
 * rows are recorded, the report views count PRODUCTION only. Returns null when
 * the event cannot be keyed to a store subscription.
 */
export function storeOfferEvent(event: Record<string, unknown>) {
  if (!['APP_STORE', 'PLAY_STORE'].includes(String(event.store))) return null;
  const eventId = nonEmptyString(event.id);
  const eventType = nonEmptyString(event.type);
  const appUserId = nonEmptyString(event.app_user_id);
  const originalTransactionId = nonEmptyString(event.original_transaction_id);
  const environment = nonEmptyString(event.environment);
  const eventMs = finiteNumber(event.event_timestamp_ms);
  if (!eventId || !eventType || !appUserId || !originalTransactionId || !environment || eventMs === null) return null;
  const eventAt = new Date(eventMs);
  if (!Number.isFinite(eventAt.getTime())) return null;
  const purchasedMs = finiteNumber(event.purchased_at_ms);
  const purchasedAt = purchasedMs === null ? null : new Date(purchasedMs);
  // The purchased-currency price pairs with `currency`; RevenueCat's `price` is
  // USD, so it is only the fallback and is labelled as such.
  const localPrice = finiteNumber(event.price_in_purchased_currency);
  const usdPrice = finiteNumber(event.price);
  const offer = typeof event.offer_code === 'string' ? event.offer_code.trim() : '';
  return {
    event_id: eventId,
    environment,
    store: String(event.store),
    event_type: eventType,
    app_user_id: appUserId,
    original_transaction_id: originalTransactionId,
    product_id: nonEmptyString(event.product_id),
    offer_code: offer || null,
    period_type: nonEmptyString(event.period_type),
    price: localPrice ?? usdPrice,
    currency: localPrice !== null ? nonEmptyString(event.currency) : (usdPrice !== null ? 'USD' : null),
    purchased_at: purchasedAt && Number.isFinite(purchasedAt.getTime()) ? purchasedAt.toISOString() : null,
    event_at: eventAt.toISOString(),
    cancel_reason: nonEmptyString(event.cancel_reason),
  };
}

export function creatorLifecycleEvent(event: Record<string, unknown>, allowSandbox = false) {
  if (!['APP_STORE','PLAY_STORE'].includes(String(event.store)) ||
    (event.environment !== 'PRODUCTION' && !(allowSandbox && event.environment === 'SANDBOX')) ||
    !['INITIAL_PURCHASE','RENEWAL','CANCELLATION','UNCANCELLATION','EXPIRATION','BILLING_ISSUE'].includes(String(event.type)) ||
    typeof event.id !== 'string' || typeof event.app_user_id !== 'string' ||
    typeof event.original_transaction_id !== 'string' || typeof event.product_id !== 'string' ||
    typeof event.event_timestamp_ms !== 'number' || !Number.isFinite(event.event_timestamp_ms)) return null;
  const at = new Date(event.event_timestamp_ms);
  if (!Number.isFinite(at.getTime())) return null;
  const purchased = typeof event.purchased_at_ms === 'number' ? new Date(event.purchased_at_ms) : null;
  return {
    p_user_id: event.app_user_id, p_event_id: event.id, p_store: String(event.store),
    p_original_transaction_id: event.original_transaction_id, p_product: event.product_id,
    p_type: String(event.type), p_at: at.toISOString(),
    p_purchased_at: purchased && Number.isFinite(purchased.getTime()) ? purchased.toISOString() : null,
    p_price: typeof event.price === 'number' && Number.isFinite(event.price) ? event.price : null,
    p_cancel_reason: typeof event.cancel_reason === 'string' ? event.cancel_reason : null,
  };
}
