import { Linking, Platform } from 'react-native';
import {
  clampCreatorCode, CREATOR_TRIAL_TERMS_VERSION, creatorOfferUrl, creatorPromoError, creatorTrialDays, getCreatorPromo, normalizeCreatorCode,
  redeemCreatorPromo, refreshCreatorPromo, renewalTerms, startCreatorTrial,
} from '../lib/creatorPromo';
jest.mock('../lib/creatorPromoInstallation', () => ({ creatorPromoInstallationId: async () => '00000000-0000-4000-8000-000000000001' }));
const mockRpc = jest.fn();
const mockGetSession = jest.fn();
const mockInit = jest.fn();
const mockAppUser = jest.fn();
const mockSync = jest.fn();
const mockGetProducts = jest.fn();
const mockPurchaseOption = jest.fn();
const mockInvalidate = jest.fn();
const mockNotify = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: (...args: unknown[]) => mockRpc(...args) }, rpc: (...args: unknown[]) => mockRpc(...args), auth: { getSession: () => mockGetSession() } } }));
jest.mock('../lib/subscription', () => ({ initRevenueCat: (...args: unknown[]) => mockInit(...args), isExpoGo: false }));
jest.mock('../lib/serverGrant', () => ({ invalidateServerGrantCache: () => mockInvalidate() }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: () => mockNotify() }));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  PRODUCT_CATEGORY: { SUBSCRIPTION: 'SUBSCRIPTION' },
  // The REAL enum: mapping store errors to app copy is only worth anything if
  // the codes we key on are the codes the SDK actually emits.
  PURCHASES_ERROR_CODE: jest.requireActual('@revenuecat/purchases-typescript-internal').PURCHASES_ERROR_CODE,
  default: {
    getAppUserID: () => mockAppUser(), syncPurchases: () => mockSync(),
    getProducts: (...args: unknown[]) => mockGetProducts(...args),
    purchaseSubscriptionOption: (...args: unknown[]) => mockPurchaseOption(...args),
  },
}));

const MONTHLY = { identifier: 'stash_ai_pro_monthly', priceString: '£6.99', price: 6.99, subscriptionPeriod: 'P1M' };
const playOption = (trialPeriod: string) => ({
  id: 'creator-trial', isPrepaid: false, installmentsInfo: null,
  pricingPhases: [
    { price: { amountMicros: 0, formatted: '£0.00' }, billingPeriod: { iso8601: trialPeriod }, billingCycleCount: 1, recurrenceMode: 2 },
    { price: { amountMicros: 6990000, formatted: '£6.99' }, billingPeriod: { iso8601: 'P1M' }, billingCycleCount: 0, recurrenceMode: 1 },
  ],
});
const EXPECTED_TERMS = '1 month free, then £6.99 per month. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.';
const redeemArgs = (delivery: string) => ({ body: { code: 'JSMCC', delivery, terms_version: CREATOR_TRIAL_TERMS_VERSION, installation_id: '00000000-0000-4000-8000-000000000001' } });

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
  mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'user1' } } } });
  mockAppUser.mockResolvedValue('user1');
  mockGetProducts.mockResolvedValue([MONTHLY]);
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

test('creator codes accept all letters/digits, normalize case and reject malformed inputs', () => {
  expect(normalizeCreatorCode('  jsmcc ')).toBe('JSMCC');
  for (const code of ['abc','A'.repeat(33),'JS-MCC','JS MCC','https://evil.test','JSMÇC']) expect(normalizeCreatorCode(code)).toBeNull();
  expect(creatorOfferUrl('JSMCC')).toBe('https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=JSMCC');
  expect(() => creatorOfferUrl('JSMCC&code=EVIL')).toThrow();
});
test('the renewal disclosure promises exactly one free month', () => {
  expect(renewalTerms('£6.99', 'month')).toBe(EXPECTED_TERMS);
  expect(EXPECTED_TERMS).not.toMatch(/14|week/i);
});
test('a creator code checked before launch explains the 1 October start', () => {
  expect(creatorPromoError('not_started')).toBe(
    'This creator code becomes available on {date}, after the current free-Pro promotion ends.',
  );
});
test('checking a gift code reserves attribution only; the App Store opens on an explicit start', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'app_store', offer_mode: 'gift', apple_code: 'JSMCC' } });
  const result = await redeemCreatorPromo('jsmcc','user1');
  expect(result.status).toBe('pending');
  expect(mockInit).toHaveBeenCalledWith('user1');
  expect(mockRpc).toHaveBeenCalledWith('creator-promo-redeem', redeemArgs('app_store'));
  expect(mockGetProducts).not.toHaveBeenCalled();
  expect(Linking.openURL).not.toHaveBeenCalled();
  expect(mockNotify).not.toHaveBeenCalled();
  await startCreatorTrial(result, 'user1');
  expect(Linking.openURL).toHaveBeenCalledWith(creatorOfferUrl('JSMCC'));
});
test('a renewing trial shows the store price for one free month before the App Store opens', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'app_store', offer_mode: 'renewing_trial',
    apple_code: 'JSMCC', product_id: 'stash_ai_pro_monthly' } });
  const result = await redeemCreatorPromo('JSMCC','user1');
  expect(mockGetProducts).toHaveBeenCalledWith(['stash_ai_pro_monthly'], 'SUBSCRIPTION');
  expect(result.renewal_terms).toBe(EXPECTED_TERMS);
  expect(result.renewal_price).toBe('£6.99');
  expect(result.renewal_period).toBe('month');
  expect(Linking.openURL).not.toHaveBeenCalled();
  await startCreatorTrial(result, 'user1');
  expect(Linking.openURL).toHaveBeenCalledWith(creatorOfferUrl('JSMCC'));
});
test('changed store terms hand back the live disclosure instead of starting checkout', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'app_store', offer_mode: 'renewing_trial',
    apple_code: 'JSMCC', product_id: 'stash_ai_pro_monthly' } });
  const result = await redeemCreatorPromo('JSMCC','user1');
  mockGetProducts.mockResolvedValue([{ ...MONTHLY, priceString: '£7.99' }]);
  const changed = await startCreatorTrial(result, 'user1');
  // The fresh terms come back as a value so the card can re-display them without
  // spending one of the server's ten redemption attempts per 15 minutes.
  expect(changed).toEqual({ outcome: 'terms_changed', terms: renewalTerms('£7.99','month'), price: '£7.99', period: 'month' });
  expect(mockRpc).toHaveBeenCalledTimes(1);
  expect(Linking.openURL).not.toHaveBeenCalled();
  expect(await startCreatorTrial({ ...result, renewal_terms: undefined }, 'user1'))
    .toEqual(expect.objectContaining({ outcome: 'terms_changed' }));
  expect(Linking.openURL).not.toHaveBeenCalled();
});
test('Google Play trial checks out only a one-month free phase and never opens a URL', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  mockGetProducts.mockResolvedValue([{ ...MONTHLY, subscriptionOptions: [playOption('P1M')] }]);
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'play_store', offer_mode: 'renewing_trial',
    product_id: 'stash_ai_pro_monthly', play_option_id: 'creator-trial' } });
  const result = await redeemCreatorPromo('JSMCC','user1');
  expect(mockRpc).toHaveBeenCalledWith('creator-promo-redeem', redeemArgs('play_store'));
  expect(result.renewal_terms).toBe(EXPECTED_TERMS);
  expect(mockPurchaseOption).not.toHaveBeenCalled();
  await startCreatorTrial(result, 'user1');
  expect(mockPurchaseOption).toHaveBeenCalledWith(expect.objectContaining({ id: 'creator-trial' }));
  expect(Linking.openURL).not.toHaveBeenCalled();
});
test.each(['P2W', 'P14D', 'P1W', 'P3M'])('a Google Play offer with a %s trial phase is not sold as a free month', async period => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  mockGetProducts.mockResolvedValue([{ ...MONTHLY, subscriptionOptions: [playOption(period)] }]);
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'play_store', offer_mode: 'renewing_trial',
    product_id: 'stash_ai_pro_monthly', play_option_id: 'creator-trial' } });
  await expect(redeemCreatorPromo('JSMCC','user1')).rejects.toThrow('No purchase was started');
  expect(mockPurchaseOption).not.toHaveBeenCalled();
});
test('web gift refreshes entitlement only after a server confirmation', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
  mockRpc.mockResolvedValue({ data: { status:'confirmed', offer_mode: 'gift', pro_until:'2026-11-01T00:00:00Z' } });
  await redeemCreatorPromo('JSMCC','user1');
  expect(mockRpc).toHaveBeenCalledWith('creator-promo-redeem', redeemArgs('gift'));
  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockInvalidate).toHaveBeenCalledTimes(1);
  expect(mockInit).not.toHaveBeenCalled();
  expect(Linking.openURL).not.toHaveBeenCalled();
});
test('identity mismatch and anonymous accounts cannot start redemption', async () => {
  expect((await redeemCreatorPromo('JSMCC','another')).status).toBe('unauthenticated');
  mockGetSession.mockResolvedValue({ data: { session: { user: { id:'user1',is_anonymous:true } } } });
  expect((await redeemCreatorPromo('JSMCC','user1')).status).toBe('unauthenticated');
  expect(mockRpc).not.toHaveBeenCalled();
});
test('failed RevenueCat identity binding cannot reserve a code or open store checkout', async () => {
  mockAppUser.mockResolvedValue('other');
  await expect(redeemCreatorPromo('JSMCC','user1')).rejects.toThrow('still connecting');
  expect(mockRpc).not.toHaveBeenCalled();
  await expect(startCreatorTrial({ status: 'pending', delivery: 'app_store', offer_mode: 'gift', apple_code: 'JSMCC' }, 'user1'))
    .rejects.toThrow('sign in again');
  expect(Linking.openURL).not.toHaveBeenCalled();
});
test('foreground refresh syncs purchases and waits for the verified ledger', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'pending' } });
  expect((await refreshCreatorPromo('user1')).status).toBe('pending');
  expect(mockSync).toHaveBeenCalled();
  expect(mockNotify).not.toHaveBeenCalled();
});
test('malformed success or network failure never produces a grant', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'confirmed', pro_until:'not-a-date' } });
  await expect(getCreatorPromo()).rejects.toThrow('end date');
  mockRpc.mockResolvedValue({ error: new Error('offline') });
  await expect(getCreatorPromo()).rejects.toThrow('try again');
  expect(mockNotify).not.toHaveBeenCalled();
});
test('stalled redemption times out so onboarding can retry or skip', async () => {
  jest.useFakeTimers();
  mockRpc.mockImplementation(() => new Promise(() => {}));
  const task = expect(getCreatorPromo()).rejects.toThrow('connection');
  await jest.advanceTimersByTimeAsync(15001);
  await task;
});

test('a code that expands when upper-cased is clamped, never stored over-length', () => {
  // 'ß'.toUpperCase() is 'SS': 32 typed characters can become 64 unless the
  // clamp happens after the upper-casing, not before it.
  expect(clampCreatorCode('ß'.repeat(32))).toHaveLength(32);
  expect(clampCreatorCode(' js-mcc ')).toBe('JSMCC');
  expect(clampCreatorCode('')).toBe('');
});

test('an invalid store code fails with app copy, not an internal message', () => {
  expect(() => creatorOfferUrl('JSMCC&code=EVIL')).toThrow(/check your code/i);
  expect(() => creatorOfferUrl('JSMCC&code=EVIL')).not.toThrow(/invalid store code/i);
});

test('a claim opened on another store is answered locally without spending an attempt', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  const result = await redeemCreatorPromo('JSMCC', 'user1', 'app_store');
  expect(result).toEqual({ status: 'delivery_mismatch', code: 'JSMCC', delivery: 'app_store' });
  expect(mockRpc).not.toHaveBeenCalled();
  // Same store: the redemption goes through as normal.
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'play_store', offer_mode: 'gift' } });
  expect((await redeemCreatorPromo('JSMCC', 'user1', 'play_store')).status).toBe('pending');
  expect(mockRpc).toHaveBeenCalledTimes(1);
});

const playPending = () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  mockGetProducts.mockResolvedValue([{ ...MONTHLY, subscriptionOptions: [playOption('P1M')] }]);
  return { status: 'pending', delivery: 'play_store', offer_mode: 'renewing_trial',
    product_id: 'stash_ai_pro_monthly', play_option_id: 'creator-trial', renewal_terms: EXPECTED_TERMS } as const;
};

test('backing out of the Play sheet is a cancellation, not an error', async () => {
  const pending = playPending();
  mockPurchaseOption.mockRejectedValue({ code: '1', userCancelled: true, message: 'Purchase was cancelled.' });
  expect(await startCreatorTrial(pending, 'user1')).toEqual({ outcome: 'cancelled' });
});

test('store SDK errors are translated into app copy before they can reach a user', async () => {
  const pending = playPending();
  mockPurchaseOption.mockRejectedValue({ code: '2', message: 'There was a problem with the App Store.' });
  await expect(startCreatorTrial(pending, 'user1')).rejects.toThrow('No charge was made');
  mockPurchaseOption.mockRejectedValue({ code: '3', message: 'The device or user is not allowed to make the purchase.' });
  await expect(startCreatorTrial(pending, 'user1')).rejects.toThrow(/not allowed on this device/);
  // Whatever the SDK says, its own English never becomes app copy.
  mockPurchaseOption.mockRejectedValue({ code: '99', message: 'RCPurchasesErrorDomain Code=99' });
  await expect(startCreatorTrial(pending, 'user1')).rejects.not.toThrow(/RCPurchasesErrorDomain/);
});

test('a Play sheet that never settles is bounded so the UI cannot be stranded', async () => {
  jest.useFakeTimers();
  const pending = playPending();
  mockPurchaseOption.mockImplementation(() => new Promise(() => {}));
  const task = expect(startCreatorTrial(pending, 'user1')).rejects.toThrow(/No charge was made/);
  // Well past a real password entry: the bound exists to release the UI, not to
  // abandon a purchase the customer is still completing.
  await jest.advanceTimersByTimeAsync(120_000);
  expect(mockPurchaseOption).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(181_000);
  await task;
});

// ── A store trial with its own length (QUIET = 7 days) ──────────────────────
describe('trial_days: a 7-day card-backed store trial', () => {
  const SEVEN_TERMS = '7 days free, then £6.99 per month. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.';
  const pending7 = { status: 'pending', delivery: 'app_store', offer_mode: 'renewing_trial', trial_days: 7,
    apple_code: 'QUIET', product_id: 'stash_ai_pro_monthly' };

  test('the disclosure says the real length; no trial_days is still exactly one month', () => {
    expect(renewalTerms('£6.99', 'month', 7)).toBe(SEVEN_TERMS);
    expect(renewalTerms('£6.99', 'month', null)).toBe(EXPECTED_TERMS);
    expect(renewalTerms('£6.99', 'month')).toBe(EXPECTED_TERMS);
    expect(SEVEN_TERMS).not.toMatch(/month free|14|week/i);
  });

  test('creatorTrialDays only accepts whole plural days', () => {
    expect(creatorTrialDays({ trial_days: 7 })).toBe(7);
    expect(creatorTrialDays({ trial_days: 3 })).toBe(3);
    for (const bad of [null, undefined, 0, 1, -7, 7.5, NaN, '7' as unknown as number]) expect(creatorTrialDays({ trial_days: bad })).toBeNull();
    expect(creatorTrialDays(null)).toBeNull();
    expect(creatorTrialDays(undefined)).toBeNull();
    expect(creatorTrialDays({})).toBeNull();
  });

  test('redeeming builds the 7-day disclosure from the live store price, then opens the QUIET redeem link', async () => {
    mockRpc.mockResolvedValue({ data: pending7 });
    const result = await redeemCreatorPromo('QUIET', 'user1');
    expect(result.renewal_terms).toBe(SEVEN_TERMS);
    expect(result.renewal_price).toBe('£6.99');
    expect(result.renewal_period).toBe('month');
    expect(result.trial_days).toBe(7);
    expect(Linking.openURL).not.toHaveBeenCalled();
    expect(await startCreatorTrial(result, 'user1')).toEqual({ outcome: 'started' });
    expect(Linking.openURL).toHaveBeenCalledWith('https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=QUIET');
  });

  test('a disclosure that says a month never starts a 7-day trial', async () => {
    mockRpc.mockResolvedValue({ data: pending7 });
    const result = await redeemCreatorPromo('QUIET', 'user1');
    // Same price, wrong length on screen: the comparison must refuse and hand back the 7-day terms.
    const stale = await startCreatorTrial({ ...result, renewal_terms: EXPECTED_TERMS }, 'user1');
    expect(stale).toEqual({ outcome: 'terms_changed', terms: SEVEN_TERMS, price: '£6.99', period: 'month' });
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  test('a changed store price is re-disclosed in days', async () => {
    mockRpc.mockResolvedValue({ data: pending7 });
    const result = await redeemCreatorPromo('QUIET', 'user1');
    mockGetProducts.mockResolvedValue([{ ...MONTHLY, priceString: '£7.99' }]);
    expect(await startCreatorTrial(result, 'user1')).toEqual({
      outcome: 'terms_changed', terms: renewalTerms('£7.99', 'month', 7), price: '£7.99', period: 'month',
    });
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  test('a month code (no trial_days) is unchanged by all of this', async () => {
    mockRpc.mockResolvedValue({ data: { ...pending7, trial_days: null, apple_code: 'JSMCC' } });
    const result = await redeemCreatorPromo('JSMCC', 'user1');
    expect(result.renewal_terms).toBe(EXPECTED_TERMS);
  });
});
