import { Linking, Platform } from 'react-native';
import Purchases, { PRODUCT_CATEGORY, PURCHASES_ERROR_CODE, type SubscriptionOption } from 'react-native-purchases';
import { creatorPromoInstallationId } from './creatorPromoInstallation';
import { supabase } from './supabase';
import { initRevenueCat, isExpoGo } from './subscription';
import { invalidateServerGrantCache } from './serverGrant';
import { notifySubscriptionsChanged } from './subscriptionEvents';
import { creatorTrialDays, renewalTerms } from './creatorTrialTerms';

export {
  CREATOR_RENEWAL_TERMS_DAYS_TEMPLATE, CREATOR_RENEWAL_TERMS_TEMPLATE, creatorRenewalTemplate, creatorTrialDays, renewalTerms,
} from './creatorTrialTerms';

/** A creator offer is one calendar month of Pro unless its code sets a trial length (`trial_days`). */
export const CREATOR_OFFER_PERIOD_ISO = 'P1M';
/** Play free-trial phases that count as one month (Play expresses a month as P1M or 30 days). */
const ACCEPTED_PLAY_TRIAL_PERIODS = ['P1M', 'P30D'];
const APP_STORE_ID = '6760971684';
/** Bumped whenever the renewal disclosure shown before checkout changes. */
export const CREATOR_TRIAL_TERMS_VERSION = 'creator-trial-v1';

/**
 * Store checkout gets a far longer leash than a network call: the Play/App Store
 * sheet legitimately sits open while the customer types a password or completes
 * an SCA challenge, and cutting that short would abandon a real purchase. The
 * bound exists only so a sheet that never returns cannot strand the UI forever.
 */
const CHECKOUT_TIMEOUT_MS = 300_000;

export type CreatorPromoResult = {
  status: string;
  code?: string;
  creator?: string;
  delivery?: 'app_store' | 'play_store' | 'gift';
  offer_mode?: 'gift' | 'renewing_trial';
  product_id?: string;
  play_option_id?: string;
  /** Canonical English disclosure, compared verbatim before checkout starts. */
  renewal_terms?: string;
  renewal_price?: string;
  /** English period label ('month', 'year', …); translated at render time. */
  renewal_period?: string;
  apple_code?: string;
  starts_at?: string;
  pro_until?: string;
  /** Length of a gift in days; absent/null means the default one calendar month. */
  gift_days?: number | null;
  /** Length of a store trial in days; absent/null means the default one calendar month. */
  trial_days?: number | null;
};

export function normalizeCreatorCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4,32}$/.test(code) ? code : null;
}

/**
 * Coerce anything typed into a storable creator code. Deliberately total: the
 * code is a cosmetic, optional field, so a bad value is clamped rather than
 * rejected. Upper-casing FIRST matters — `'ß'.toUpperCase()` is two characters,
 * so 32 typed characters can become 64 unless the clamp happens afterwards.
 */
export function clampCreatorCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 32);
}

export function creatorOfferUrl(code: string): string {
  // Reachable through the card's catch, so it has to read as app copy.
  if (!/^[A-Z0-9]{4,64}$/.test(code)) throw new Error('This offer link is not valid. Please check your code and try again.');
  return `https://apps.apple.com/redeem?ctx=offercodes&id=${APP_STORE_ID}&code=${encodeURIComponent(code)}`;
}

async function bounded<T>(task: PromiseLike<T>, timeoutMs = 15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([Promise.resolve(task), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Please check your connection and try again.')), timeoutMs);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}

function parseResult(data: unknown): CreatorPromoResult {
  if (!data || typeof data !== 'object' || typeof (data as CreatorPromoResult).status !== 'string') {
    throw new Error('Could not check your creator offer. Please try again.');
  }
  const result = data as CreatorPromoResult;
  if (result.status === 'confirmed') {
    if (!result.pro_until || !Number.isFinite(Date.parse(result.pro_until))) {
      throw new Error('Could not confirm the offer end date. Please try again.');
    }
    invalidateServerGrantCache();
    notifySubscriptionsChanged();
  }
  return result;
}

export async function getCreatorPromo(): Promise<CreatorPromoResult> {
  const { data, error } = await bounded(supabase.rpc('my_creator_promo'));
  if (error) throw new Error('Could not check your creator offer. Please try again.');
  return parseResult(data);
}

async function assertNativeIdentity(userId: string, message: string): Promise<void> {
  if (isExpoGo) throw new Error('Redeem this offer in the installed Stash app.');
  await bounded(initRevenueCat(userId));
  if (await bounded(Purchases.getAppUserID()) !== userId) throw new Error(message);
}

/** Which store this device can actually complete a redemption on. */
function platformDelivery(): NonNullable<CreatorPromoResult['delivery']> {
  return Platform.OS === 'ios' ? 'app_store' : Platform.OS === 'android' ? 'play_store' : 'gift';
}

/**
 * `existingDelivery` is the delivery of a pending claim already recovered from
 * the server. Re-redeeming from a device that cannot finish it would only earn
 * an `already_claimed` reply — and spend one of the server's ten attempts per
 * fifteen minutes — so that case is answered locally instead.
 */
export async function redeemCreatorPromo(
  raw: string, userId: string, existingDelivery?: CreatorPromoResult['delivery'],
): Promise<CreatorPromoResult> {
  const code = normalizeCreatorCode(raw);
  if (!code) return { status: 'invalid_code' };
  const delivery = platformDelivery();
  if (existingDelivery && existingDelivery !== delivery) {
    return { status: 'delivery_mismatch', code, delivery: existingDelivery };
  }
  const { data: { session } } = await bounded(supabase.auth.getSession());
  if (session?.user.id !== userId || session.user.is_anonymous) return { status: 'unauthenticated' };
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    await assertNativeIdentity(userId, 'Your account is still connecting. Please try again.');
  }
  let installationId: string;
  try { installationId = await bounded(creatorPromoInstallationId()); }
  catch { return { status: 'risk_unavailable' }; }
  const { data, error } = await bounded(supabase.functions.invoke('creator-promo-redeem', { body: {
    code, delivery, terms_version: CREATOR_TRIAL_TERMS_VERSION,
    installation_id: installationId,
  } }));
  if (error) throw new Error('Could not redeem your code. Please try again.');
  const result = parseResult(data);
  if (result.status === 'pending' && result.offer_mode === 'renewing_trial') {
    const { terms, price, period } = await trialProduct(result);
    result.renewal_terms = terms;
    result.renewal_price = price;
    result.renewal_period = period;
  }
  return result;
}

/**
 * Drop an unconfirmed claim so a different code can be entered. A confirmed
 * offer is never released; the server answers with it unchanged.
 */
export async function releaseCreatorPromo(): Promise<CreatorPromoResult> {
  const { data, error } = await bounded(supabase.rpc('release_pending_creator_promo'));
  if (error) throw new Error('Could not change your creator code. Please try again.');
  return parseResult(data);
}

export async function refreshCreatorPromo(userId: string): Promise<CreatorPromoResult> {
  const { data: { session } } = await bounded(supabase.auth.getSession());
  if (session?.user.id !== userId || session.user.is_anonymous) throw new Error('Please sign in again.');
  if ((Platform.OS === 'ios' || Platform.OS === 'android') && !isExpoGo) {
    await assertNativeIdentity(userId, 'Please sign in again.');
    await bounded(Purchases.syncPurchases());
  }
  return getCreatorPromo();
}

export function creatorPromoError(status: string): string {
  const messages: Record<string, string> = {
    trial_not_eligible: 'This account is not eligible for another free creator offer. Contact support if you think this is a mistake.',
    verification_required: 'Verify your email before redeeming a creator offer.',
    risk_unavailable: 'We could not check trial eligibility. Please try again later.',
    update_required: 'Update Stash to review this subscription offer.',
    invalid_code: 'Check the code from your creator and try again.',
    unavailable: 'This creator code is not active right now.',
    not_started: 'This creator code becomes available on {date}, after the current free-Pro promotion ends.',
    exhausted: 'This creator code has reached its redemption limit.',
    rate_limited: 'Too many attempts. Please try again in 15 minutes.',
    throttled: 'This code is very popular right now. Please try again in an hour.',
    review_required: 'We are checking this offer for your account. Try the code again tomorrow.',
    not_eligible: 'Creator offers are available during your first 30 days with Stash.',
    already_pro: 'You already have paid or unlimited Pro access. This offer does not change your billing.',
    already_claimed: 'A creator offer is already linked to this account. Only one creator code can be used per account.',
    delivery_mismatch: 'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.',
    platform_unavailable: 'This code is not available on your device yet.',
    unauthenticated: 'Sign in to redeem your creator code.',
    profile_pending: 'Your account is still being set up. Please try again shortly.',
  };
  return messages[status] ?? 'Could not redeem your creator offer. Please try again.';
}

function periodLabel(iso: string | null): string {
  const labels: Record<string, string> = { P1W: 'week', P1M: 'month', P2M: '2 months', P3M: '3 months', P6M: '6 months', P1Y: 'year' };
  if (!iso || !labels[iso]) throw new Error('Subscription terms are unavailable. Please try again later.');
  return labels[iso];
}

async function trialProduct(result: CreatorPromoResult): Promise<{ terms: string; price: string; period: string; option?: SubscriptionOption }> {
  if (!result.product_id) throw new Error('This trial is not configured yet.');
  const products = await bounded(Purchases.getProducts([result.product_id], PRODUCT_CATEGORY.SUBSCRIPTION));
  const product = products.find(p => p.identifier === result.product_id || p.identifier.startsWith(`${result.product_id}:`));
  if (!product) throw new Error('This subscription is unavailable in your store.');
  let price = product.priceString;
  let period = product.subscriptionPeriod;
  let option: SubscriptionOption | undefined;
  if (result.delivery === 'play_store') {
    option = product.subscriptionOptions?.find(o => o.id === result.play_option_id);
    const phases = option?.pricingPhases;
    // Never fall back to a paid base plan or an offer with different terms:
    // exactly one free month, then a recurring paid phase.
    if (!option || option.isPrepaid || option.installmentsInfo || phases?.length !== 2 ||
      phases[0].price.amountMicros !== 0 || !ACCEPTED_PLAY_TRIAL_PERIODS.includes(phases[0].billingPeriod.iso8601) ||
      phases[0].billingCycleCount !== 1 || phases[0].recurrenceMode !== 2 ||
      phases[1].recurrenceMode !== 1 || phases[1].price.amountMicros <= 0) {
      throw new Error('This free month is not available for your Google Play account. No purchase was started.');
    }
    price = phases[1].price.formatted;
    period = phases[1].billingPeriod.iso8601;
  } else if (product.price <= 0) throw new Error('Subscription terms are unavailable. Please try again later.');
  if (!price) throw new Error('Subscription terms are unavailable. Please try again later.');
  const label = periodLabel(period);
  return { terms: renewalTerms(price, label, creatorTrialDays(result)), price, period: label, option };
}

/**
 * Everything that is not a failure is a value, not an exception: backing out of
 * the store sheet is a normal choice, and stale terms are a normal race. Only
 * genuine faults throw, so the card can show an error for exactly those.
 */
export type CreatorTrialOutcome =
  | { outcome: 'started' }
  | { outcome: 'cancelled' }
  /** The store's live disclosure differs from the one on screen; these are the live ones. */
  | { outcome: 'terms_changed'; terms: string; price: string; period: string };

function isUserCancellation(e: unknown): boolean {
  const error = e as { code?: string; userCancelled?: boolean | null } | null;
  return error?.userCancelled === true || error?.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR;
}

/** Store SDK messages are English developer strings; never show them as app copy. */
function storeCheckoutMessage(e: unknown): string {
  const generic = 'Your store could not complete this purchase. No charge was made — please try again.';
  const code = (e as { code?: string } | null)?.code;
  const messages: Record<string, string> = {
    [PURCHASES_ERROR_CODE.NETWORK_ERROR]: 'Please check your connection and try again.',
    [PURCHASES_ERROR_CODE.OFFLINE_CONNECTION_ERROR]: 'Please check your connection and try again.',
    [PURCHASES_ERROR_CODE.PURCHASE_NOT_ALLOWED_ERROR]: 'Purchases are not allowed on this device. Check your store account settings and try again.',
    [PURCHASES_ERROR_CODE.PURCHASE_INVALID_ERROR]: 'Your store could not accept this payment method. No charge was made.',
    [PURCHASES_ERROR_CODE.PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR]: 'This subscription is unavailable in your store.',
    [PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR]: 'You already have this subscription. Open Creator offer in your profile to check it.',
    [PURCHASES_ERROR_CODE.INELIGIBLE_ERROR]: 'Your store account is not eligible for this free month.',
    [PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR]: 'Your store is still processing this purchase. Check back in a few minutes.',
  };
  return (code && messages[code]) || generic;
}

export async function startCreatorTrial(result: CreatorPromoResult, userId: string): Promise<CreatorTrialOutcome> {
  const session = await bounded(supabase.auth.getSession());
  if (session.data.session?.user.id !== userId || session.data.session.user.is_anonymous) throw new Error('Please sign in again.');
  await assertNativeIdentity(userId, 'Please sign in again.');
  if (result.status !== 'pending') throw new Error('Check your creator code first.');
  if (result.offer_mode === 'renewing_trial') {
    const { terms, price, period, option } = await trialProduct(result);
    // Never buy against a disclosure the customer has not read. Hand the live
    // terms back instead of erroring so the card can re-display them without
    // spending one of the server's ten redemption attempts per 15 minutes.
    if (!result.renewal_terms || terms !== result.renewal_terms) return { outcome: 'terms_changed', terms, price, period };
    if (result.delivery === 'play_store' && Platform.OS === 'android' && option) {
      // Native checkout requires the customer's explicit approval; never purchase on code entry.
      try {
        await bounded(Purchases.purchaseSubscriptionOption(option), CHECKOUT_TIMEOUT_MS);
      } catch (e) {
        if (isUserCancellation(e)) return { outcome: 'cancelled' };
        throw new Error(storeCheckoutMessage(e));
      }
      return { outcome: 'started' };
    }
  }
  if (result.delivery !== 'app_store' || Platform.OS !== 'ios' || !result.apple_code) throw new Error('This offer is unavailable on your device.');
  await bounded(Linking.openURL(creatorOfferUrl(result.apple_code)));
  return { outcome: 'started' };
}
