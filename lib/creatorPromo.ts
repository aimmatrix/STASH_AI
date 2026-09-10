import { Linking, Platform } from 'react-native';
import Purchases, { PRODUCT_CATEGORY, type SubscriptionOption } from 'react-native-purchases';
import { supabase } from './supabase';
import { initRevenueCat, isExpoGo } from './subscription';
import { invalidateServerGrantCache } from './serverGrant';
import { notifySubscriptionsChanged } from './subscriptionEvents';

/** Every creator offer is one calendar month of Pro. */
export const CREATOR_OFFER_PERIOD_ISO = 'P1M';
/** Play free-trial phases that count as one month (Play expresses a month as P1M or 30 days). */
const ACCEPTED_PLAY_TRIAL_PERIODS = ['P1M', 'P30D'];
const APP_STORE_ID = '6760971684';
/** Bumped whenever the renewal disclosure shown before checkout changes. */
export const CREATOR_TRIAL_TERMS_VERSION = 'creator-trial-v1';
/** Source key for the renewal disclosure; the card fills {price}/{period} after translation. */
export const CREATOR_RENEWAL_TERMS_TEMPLATE =
  '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.';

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
};

export function normalizeCreatorCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4,32}$/.test(code) ? code : null;
}

export function creatorOfferUrl(code: string): string {
  if (!/^[A-Z0-9]{4,64}$/.test(code)) throw new Error('Invalid store code');
  return `https://apps.apple.com/redeem?ctx=offercodes&id=${APP_STORE_ID}&code=${encodeURIComponent(code)}`;
}

async function bounded<T>(task: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([Promise.resolve(task), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Please check your connection and try again.')), 15000);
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

export async function redeemCreatorPromo(raw: string, userId: string): Promise<CreatorPromoResult> {
  const code = normalizeCreatorCode(raw);
  if (!code) return { status: 'invalid_code' };
  const { data: { session } } = await bounded(supabase.auth.getSession());
  if (session?.user.id !== userId || session.user.is_anonymous) return { status: 'unauthenticated' };
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    await assertNativeIdentity(userId, 'Your account is still connecting. Please try again.');
  }
  const { data, error } = await bounded(supabase.rpc('redeem_creator_promo', {
    p_code: code,
    p_delivery: Platform.OS === 'ios' ? 'app_store' : Platform.OS === 'android' ? 'play_store' : 'gift',
    p_terms_version: CREATOR_TRIAL_TERMS_VERSION,
  }));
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
    update_required: 'Update Stash to review this subscription offer.',
    invalid_code: 'Check the code from your creator and try again.',
    unavailable: 'This creator code is not active right now.',
    exhausted: 'This creator code has reached its redemption limit.',
    rate_limited: 'Too many attempts. Please try again in 15 minutes.',
    not_eligible: 'Creator offers are available during your first 30 days with Stash.',
    already_pro: 'You already have paid or unlimited Pro access. This offer does not change your billing.',
    already_claimed: 'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.',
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

export function renewalTerms(price: string, period: string): string {
  return CREATOR_RENEWAL_TERMS_TEMPLATE.replace('{price}', price).replace('{period}', period);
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
  return { terms: renewalTerms(price, label), price, period: label, option };
}

export async function startCreatorTrial(result: CreatorPromoResult, userId: string): Promise<void> {
  const session = await bounded(supabase.auth.getSession());
  if (session.data.session?.user.id !== userId || session.data.session.user.is_anonymous) throw new Error('Please sign in again.');
  await assertNativeIdentity(userId, 'Please sign in again.');
  if (result.status !== 'pending') throw new Error('Check your creator code first.');
  if (result.offer_mode === 'renewing_trial') {
    const { terms, option } = await trialProduct(result);
    if (!result.renewal_terms || terms !== result.renewal_terms) throw new Error('Subscription terms changed. Check your code again to review them.');
    if (result.delivery === 'play_store' && Platform.OS === 'android' && option) {
      // Native checkout requires the customer's explicit approval; never purchase on code entry.
      await Purchases.purchaseSubscriptionOption(option);
      return;
    }
  }
  if (result.delivery !== 'app_store' || Platform.OS !== 'ios' || !result.apple_code) throw new Error('This offer is unavailable on your device.');
  await bounded(Linking.openURL(creatorOfferUrl(result.apple_code)));
}
