import { Linking, Platform } from 'react-native';
import {
  CREATOR_TRIAL_TERMS_VERSION, creatorOfferUrl, getCreatorPromo, normalizeCreatorCode, redeemCreatorPromo,
  refreshCreatorPromo, renewalTerms, startCreatorTrial,
} from '../lib/creatorPromo';
const mockRpc = jest.fn();
const mockGetSession = jest.fn();
const mockInit = jest.fn();
const mockAppUser = jest.fn();
const mockSync = jest.fn();
const mockGetProducts = jest.fn();
const mockPurchaseOption = jest.fn();
const mockInvalidate = jest.fn();
const mockNotify = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args), auth: { getSession: () => mockGetSession() } } }));
jest.mock('../lib/subscription', () => ({ initRevenueCat: (...args: unknown[]) => mockInit(...args), isExpoGo: false }));
jest.mock('../lib/serverGrant', () => ({ invalidateServerGrantCache: () => mockInvalidate() }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: () => mockNotify() }));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  PRODUCT_CATEGORY: { SUBSCRIPTION: 'SUBSCRIPTION' },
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
const redeemArgs = (delivery: string) => ({ p_code: 'JSMCC', p_delivery: delivery, p_terms_version: CREATOR_TRIAL_TERMS_VERSION });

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
test('checking a gift code reserves attribution only; the App Store opens on an explicit start', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'app_store', offer_mode: 'gift', apple_code: 'JSMCC' } });
  const result = await redeemCreatorPromo('jsmcc','user1');
  expect(result.status).toBe('pending');
  expect(mockInit).toHaveBeenCalledWith('user1');
  expect(mockRpc).toHaveBeenCalledWith('redeem_creator_promo', redeemArgs('app_store'));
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
test('checkout refuses to start when the store terms differ from the ones shown', async () => {
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'app_store', offer_mode: 'renewing_trial',
    apple_code: 'JSMCC', product_id: 'stash_ai_pro_monthly' } });
  const result = await redeemCreatorPromo('JSMCC','user1');
  mockGetProducts.mockResolvedValue([{ ...MONTHLY, priceString: '£7.99' }]);
  await expect(startCreatorTrial(result, 'user1')).rejects.toThrow('terms changed');
  expect(Linking.openURL).not.toHaveBeenCalled();
  await expect(startCreatorTrial({ ...result, renewal_terms: undefined }, 'user1')).rejects.toThrow('terms changed');
});
test('Google Play trial checks out only a one-month free phase and never opens a URL', async () => {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
  mockGetProducts.mockResolvedValue([{ ...MONTHLY, subscriptionOptions: [playOption('P1M')] }]);
  mockRpc.mockResolvedValue({ data: { status: 'pending', delivery: 'play_store', offer_mode: 'renewing_trial',
    product_id: 'stash_ai_pro_monthly', play_option_id: 'creator-trial' } });
  const result = await redeemCreatorPromo('JSMCC','user1');
  expect(mockRpc).toHaveBeenCalledWith('redeem_creator_promo', redeemArgs('play_store'));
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
  expect(mockRpc).toHaveBeenCalledWith('redeem_creator_promo', redeemArgs('gift'));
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
