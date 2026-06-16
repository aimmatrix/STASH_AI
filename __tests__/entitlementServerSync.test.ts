/**
 * __tests__/entitlementServerSync.test.ts
 *
 * Regression test for the "free-trial Pro user can't use Pro features" bug.
 *
 * ROOT CAUSE: profiles.is_pro is a SERVER-OWNED column (the
 * guard_profile_entitlement_columns trigger no-ops client writes), and the only
 * authoritative writers are the RevenueCat webhook / cron. A freshly-started
 * trial — or a dropped INITIAL_PURCHASE webhook — leaves the user Pro on-device
 * (RevenueCat) but is_pro=false in our DB, so every server-side Pro gate
 * (gemini-proxy scan/tax/insights, net-worth, the create_sub_goal SQL gate, …)
 * returns 402 "Pro required".
 *
 * THE FIX has the client ping the `sync-entitlement` edge function whenever
 * RevenueCat reports Pro; that function re-verifies against RevenueCat
 * server-side and backfills profiles.is_pro. These tests assert the client
 * actually fires that reconcile when (and only when) it should, and dedupes it.
 */

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { appOwnership: null, executionEnvironment: 'standalone' },
}));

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

jest.mock('../lib/supabase', () => {
  const makeBuilder = (): any => {
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      neq: () => chain,
      update: () => chain,
      upsert: () => chain,
      delete: () => chain,
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      single: () => Promise.resolve({ data: null, error: null }),
      then: (onF: any, onR: any) => Promise.resolve({ error: null, data: null }).then(onF, onR),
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
// Server grant is only consulted on the NOT-Pro path; keep it benign so it never
// flips a free user to Pro in these tests.
jest.mock('../lib/serverGrant', () => ({
  readServerGrantedProWindow: jest.fn().mockResolvedValue({ isPro: false, expiresAt: null }),
}));

// The unit under test: assert this is (or isn't) invoked with 'sync-entitlement'.
const mockInvokeAuthedFunction = jest.fn();
jest.mock('../lib/functionAuth', () => ({
  invokeAuthedFunction: (...a: any[]) => mockInvokeAuthedFunction(...a),
}));

const { getSubscriptionStatus, resetProSyncState } =
  require('../lib/subscription') as typeof import('../lib/subscription');

const PRO_ENTITLEMENT = {
  stash_ai_pro: {
    expirationDate: '2099-01-01T00:00:00Z',
    productIdentifier: 'stash_pro_monthly',
    periodType: 'TRIAL',
  },
};

beforeEach(() => {
  jest.useFakeTimers();
  mockGetCustomerInfo.mockReset();
  mockGetOfferings.mockReset();
  mockInvokeAuthedFunction.mockReset();
  mockInvokeAuthedFunction.mockResolvedValue({ data: { isPro: true }, error: null });
  mockGetOfferings.mockResolvedValue({ current: null, all: {} });
  // Clear the module-level dedupe between tests.
  resetProSyncState();
});

afterEach(() => {
  jest.useRealTimers();
});

// Drive past every bounded-call timeout so the fire-and-forget reconcile settles
// and no timer is left dangling.
const flush = () => jest.advanceTimersByTimeAsync(10000);

test('pings sync-entitlement when RevenueCat reports Pro (e.g. an active trial)', async () => {
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: PRO_ENTITLEMENT } });

  const status = await getSubscriptionStatus({ forceSync: true });
  await flush();

  expect(status.isPro).toBe(true);
  expect(mockInvokeAuthedFunction).toHaveBeenCalledWith('sync-entitlement', { body: {} });
});

test('does NOT ping sync-entitlement for a free (not-Pro) user', async () => {
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: {} } });

  const status = await getSubscriptionStatus({ forceSync: true });
  await flush();

  expect(status.isPro).toBe(false);
  expect(mockInvokeAuthedFunction).not.toHaveBeenCalled();
});

test('dedupes within the TTL but re-fires on forceSync', async () => {
  mockGetCustomerInfo.mockResolvedValue({ entitlements: { active: PRO_ENTITLEMENT } });

  await getSubscriptionStatus({});       // first read → fires (no prior sync)
  await flush();
  await getSubscriptionStatus({});       // within TTL, non-force → deduped
  await flush();
  expect(mockInvokeAuthedFunction).toHaveBeenCalledTimes(1);

  await getSubscriptionStatus({ forceSync: true }); // force → re-fires
  await flush();
  expect(mockInvokeAuthedFunction).toHaveBeenCalledTimes(2);
});
