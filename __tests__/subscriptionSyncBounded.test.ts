/**
 * __tests__/subscriptionSyncBounded.test.ts
 *
 * Regression test for the "phone froze when subscribing to Pro after the free
 * trial" bug.
 *
 * ROOT CAUSE: the post-purchase RevenueCat→Supabase sync awaited
 * Purchases.getOfferings() and several Supabase writes with NO timeout, and
 * app/upgrade.tsx gated router.replace('/(tabs)') behind that sync on a no-back
 * "Loading…" screen. A mid-flight network stall right after the App Store payment
 * sheet (common when the radio re-wakes at conversion time) made the awaited chain
 * hang forever — stranding the user on a non-dismissible loader after they had
 * already paid. Only Purchases.getCustomerInfo() was ever timeout-wrapped.
 *
 * THE FIX bounds every best-effort network call on the sync path with withTimeout,
 * so getSubscriptionStatus({forceSync:true}) (=== ensureStashProSync) ALWAYS
 * resolves even when RevenueCat offerings and Supabase writes never settle.
 *
 * These tests drive fake timers past every sync-path timeout and assert the call
 * resolves. On the BUGGY code the un-timed awaits never settle and the test times
 * out; on the fixed code the withTimeout guards fire and the call resolves.
 */

// isExpoGo must evaluate false so the real RevenueCat path runs (not the Expo Go
// fallback, which would short-circuit the sync we are testing).
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { appOwnership: null, executionEnvironment: 'standalone' },
}));

const neverResolves = () => new Promise(() => {});

const mockGetCustomerInfo = jest.fn();
const mockGetOfferings = jest.fn();

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    getCustomerInfo: (...a: any[]) => mockGetCustomerInfo(...a),
    getOfferings: (...a: any[]) => mockGetOfferings(...a),
    configure: jest.fn(),
    addCustomerInfoUpdateListener: jest.fn(),
    logIn: jest.fn(),
    logOut: jest.fn(),
    setLogLevel: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
  },
  LOG_LEVEL: { DEBUG: 'DEBUG' },
  PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL' },
}));

// Supabase: auth.getUser resolves a user; reads resolve empty; writes are
// controllable per-test (we make them hang to simulate a stalled network).
// The builder is BOTH chainable (.update().eq()) and thenable (awaiting it runs
// the configured write), matching @supabase/postgrest-js semantics — otherwise
// a method that returns a non-chainable value short-circuits the sync before it
// reaches the calls we are testing.
const mockUpdate = jest.fn();
const mockUpsert = jest.fn();
jest.mock('../lib/supabase', () => {
  const makeBuilder = (): any => {
    let writeResult: () => Promise<any> = () => Promise.resolve({ error: null, data: null });
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      neq: () => chain,
      update: (...a: any[]) => { writeResult = () => mockUpdate(...a); return chain; },
      upsert: (...a: any[]) => { writeResult = () => mockUpsert(...a); return chain; },
      delete: () => { writeResult = () => Promise.resolve({ error: null }); return chain; },
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      single: () => Promise.resolve({ data: null, error: null }),
      then: (onF: any, onR: any) => writeResult().then(onF, onR),
    };
    return chain;
  };
  return {
    supabase: {
      from: () => makeBuilder(),
      auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) },
    },
  };
});

jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
// The Pro path fires a best-effort server entitlement reconcile; keep it inert
// so this suite stays focused on the bounded-sync behaviour it's testing.
jest.mock('../lib/functionAuth', () => ({
  invokeAuthedFunction: jest.fn().mockResolvedValue({ data: { isPro: true }, error: null }),
}));

// require (not import) so the mock* consts above are initialised before importing
// the module under test triggers the react-native-purchases mock factory.
const { getSubscriptionStatus, resetProSyncState } = require('../lib/subscription') as typeof import('../lib/subscription');
const storageModule = require('@react-native-async-storage/async-storage');
const AsyncStorage = storageModule.default ?? storageModule;

const PRO_ENTITLEMENT = {
  stash_ai_pro: {
    expirationDate: '2099-01-01T00:00:00Z',
    productIdentifier: 'stash_pro_monthly',
    periodType: 'NORMAL',
  },
};

// A profiles.update().eq() chain in lib code is awaited as a single thenable; our
// builder returns the mockUpdate() result directly, so make update resolve OK.
function okWrite() {
  return Promise.resolve({ error: null, data: null });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockGetCustomerInfo.mockReset();
  mockGetOfferings.mockReset();
  mockUpdate.mockReset();
  mockUpsert.mockReset();
  resetProSyncState();
});

afterEach(() => {
  jest.useRealTimers();
});

test('forceSync resolves to Pro even when RevenueCat getOfferings() never settles', async () => {
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: PRO_ENTITLEMENT } });
  mockGetOfferings.mockImplementation(neverResolves); // stalled offerings fetch
  mockUpdate.mockImplementation(okWrite);
  mockUpsert.mockImplementation(okWrite);

  const p = getSubscriptionStatus({ forceSync: true });
  // Drive past every sync-path timeout. On the buggy code getOfferings was
  // un-timed, so nothing here fires and the await hangs forever.
  await jest.advanceTimersByTimeAsync(30000);
  const status = await p;

  expect(status.isPro).toBe(true);
}, 20000);

test('forceSync resolves to Pro even when a Supabase write never settles', async () => {
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: PRO_ENTITLEMENT } });
  mockGetOfferings.mockResolvedValue({ current: null, all: {} });
  mockUpdate.mockImplementation(okWrite);
  mockUpsert.mockImplementation(neverResolves); // stalled recurring_payments/subscriptions write

  const p = getSubscriptionStatus({ forceSync: true });
  await jest.advanceTimersByTimeAsync(30000);
  const status = await p;

  expect(status.isPro).toBe(true);
}, 20000);

test('non-renewing Pro gift grants access without creating a recurring payment', async () => {
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: {
    stash_ai_pro: { ...PRO_ENTITLEMENT.stash_ai_pro, willRenew: false, periodType: 'TRIAL' },
  } } });
  mockUpdate.mockImplementation(okWrite);
  const task = getSubscriptionStatus({ forceSync: true });
  await jest.advanceTimersByTimeAsync(1000);
  expect((await task).isPro).toBe(true);
  expect(mockUpsert).not.toHaveBeenCalled();
  expect(mockGetOfferings).not.toHaveBeenCalled();
  expect(mockUpdate).toHaveBeenCalledWith({ is_active: false });
});

test('an auto-renewing subscriber keeps Pro offline past their renewal date', async () => {
  // Regression: the offline cache exists so a paying customer is never
  // downgraded when the network is unreachable. A renewing subscription's
  // expirationDate is only the end of the CURRENT billing period, so storing it
  // here would paywall a real payer on their renewal day (a commute, a flight).
  // Only genuinely finite, non-renewing access may carry a stored expiry.
  const expiresAt = new Date(Date.now() + 10000).toISOString();
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: {
    stash_ai_pro: { ...PRO_ENTITLEMENT.stash_ai_pro, expirationDate: expiresAt, willRenew: true },
  } } });
  mockUpdate.mockImplementation(okWrite);
  const online = getSubscriptionStatus({ forceSync: true });
  await jest.advanceTimersByTimeAsync(1000);
  expect((await online).isPro).toBe(true);
  expect(await AsyncStorage.getItem('@stashai:last_known_pro:u1')).toBe('1');
  mockGetCustomerInfo.mockRejectedValue(new Error('offline'));
  await jest.advanceTimersByTimeAsync(10000);
  expect((await getSubscriptionStatus()).isPro).toBe(true);
});

test('offline cache for a finite gift stops unlocking Pro at expiry', async () => {
  const expiresAt = new Date(Date.now() + 10000).toISOString();
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: {
    stash_ai_pro: { ...PRO_ENTITLEMENT.stash_ai_pro, expirationDate: expiresAt, willRenew: false },
  } } });
  mockUpdate.mockImplementation(okWrite);
  const online = getSubscriptionStatus({ forceSync: true });
  await jest.advanceTimersByTimeAsync(1000);
  expect((await online).isPro).toBe(true);
  expect(JSON.parse(await AsyncStorage.getItem('@stashai:last_known_pro:u1'))).toEqual({ expiresAt });
  mockGetCustomerInfo.mockRejectedValue(new Error('offline'));
  expect((await getSubscriptionStatus()).isPro).toBe(true);
  await jest.advanceTimersByTimeAsync(10000);
  expect((await getSubscriptionStatus()).isPro).toBe(false);
  // Some offline SDK responses still contain the old active entry. Its finite
  // non-renewing receipt must also be checked against the current clock.
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: {
    stash_ai_pro: { ...PRO_ENTITLEMENT.stash_ai_pro, expirationDate: expiresAt, willRenew: false },
  } } });
  expect((await getSubscriptionStatus({ forceSync: true })).isPro).toBe(false);
});
