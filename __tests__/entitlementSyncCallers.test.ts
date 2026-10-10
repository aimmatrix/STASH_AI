/**
 * Does a purchase / restore / app open still reach the sync-entitlement edge
 * function? Its call volume fell 138 -> 75 -> 32 -> 25 a day (6-9 Oct 2026) and
 * the audit asked whether a purchase or restore had stopped syncing.
 *
 * Finding: no. lib/subscription.ts and hooks/useSubscription.ts were not changed
 * on 8 Oct (only the edge function and its shared resolver were). The client
 * pings the function whenever RevenueCat reports Pro on the device: once per
 * forced status read, and useSubscription forces one on mount, on every
 * foreground and after every purchase/restore (via notifySubscriptionsChanged
 * or the paywall's close). So call volume tracks how many RevenueCat-Pro
 * devices open the app (four paying subscribers, creator trials/gifts and
 * internal testers). The 6-7 Oct peak is consistent with device testing around
 * the 2.3.x OTAs, but the edge logs carry no user id so callers cannot be
 * counted from the pack. These tests pin the call paths so a real regression
 * fails here; the owner's sandbox purchase (docs/ops/billing-sandbox-test-2026-10.md)
 * is the live check.
 * docs/ops/billing-entitlement-writers-2026-10.md
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { appOwnership: null, executionEnvironment: 'standalone' },
}));

const mockGetCustomerInfo = jest.fn();
const mockGetOfferings = jest.fn();
const mockPurchasePackage = jest.fn();
const mockRestorePurchases = jest.fn();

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
    purchasePackage: (...a: any[]) => mockPurchasePackage(...a),
    restorePurchases: (...a: any[]) => mockRestorePurchases(...a),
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

const { getSubscriptionStatus, ensureStashProSync, purchasePackage, restorePurchases, resetProSyncState } =
  require('../lib/subscription') as typeof import('../lib/subscription');

const PRO_ENTITLEMENT = {
  stash_ai_pro: { expirationDate: '2099-01-01T00:00:00Z', productIdentifier: 'stash_ai_pro_monthly', periodType: 'NORMAL', willRenew: true },
};
const proInfo = { entitlements: { active: PRO_ENTITLEMENT } };
const freeInfo = { entitlements: { active: {} } };
const pkg: any = { identifier: '$rc_monthly', packageType: 'MONTHLY', product: { identifier: 'stash_ai_pro_monthly', price: 6.99, currencyCode: 'GBP' } };

beforeEach(() => {
  jest.useFakeTimers();
  for (const m of [mockGetCustomerInfo, mockGetOfferings, mockInvokeAuthedFunction, mockPurchasePackage, mockRestorePurchases]) m.mockReset();
  mockInvokeAuthedFunction.mockResolvedValue({ data: { isPro: true }, error: null });
  mockGetOfferings.mockResolvedValue({ current: null, all: {} });
  resetProSyncState();
});
afterEach(() => { jest.useRealTimers(); });
const flush = () => jest.advanceTimersByTimeAsync(10000);
const syncCalls = () => mockInvokeAuthedFunction.mock.calls.filter(c => c[0] === 'sync-entitlement');

test('after a purchase the entitlement read the paywall/status hook forces pings sync-entitlement', async () => {
  mockPurchasePackage.mockResolvedValue({ customerInfo: proInfo });
  mockGetCustomerInfo.mockResolvedValue(proInfo);

  const result = await purchasePackage(pkg);
  expect(result).toMatchObject({ success: true, isPro: true });
  // ProStatusProvider.closePaywall -> useSubscription.refresh -> getSubscriptionStatus({ forceSync: true })
  await getSubscriptionStatus({ forceSync: true });
  await flush();

  expect(syncCalls()).toHaveLength(1);
  expect(syncCalls()[0][1]).toEqual({ body: {} });
});

test('after a restore, ensureStashProSync (upgrade, customer-center) pings sync-entitlement', async () => {
  mockRestorePurchases.mockResolvedValue(proInfo);
  mockGetCustomerInfo.mockResolvedValue(proInfo);

  expect(await restorePurchases()).toMatchObject({ success: true, isPro: true });
  await ensureStashProSync();
  await flush();

  expect(syncCalls()).toHaveLength(1);
});

test('every forced read of a Pro device is a call: volume tracks foregrounds of RevenueCat-Pro devices', async () => {
  mockGetCustomerInfo.mockResolvedValue(proInfo);
  for (let i = 0; i < 3; i++) { await getSubscriptionStatus({ forceSync: true }); await flush(); }
  expect(syncCalls()).toHaveLength(3);
});

test('a free device never pings (server-granted Pro, which RevenueCat cannot see, does not either)', async () => {
  mockGetCustomerInfo.mockResolvedValue(freeInfo);
  for (let i = 0; i < 3; i++) { await getSubscriptionStatus({ forceSync: true }); await flush(); }
  expect(syncCalls()).toHaveLength(0);
});

test('a failed sync (error response) does not suppress the next attempt inside the TTL', async () => {
  mockGetCustomerInfo.mockResolvedValue(proInfo);
  mockInvokeAuthedFunction.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
  await getSubscriptionStatus({});
  await flush();
  await getSubscriptionStatus({});            // non-forced, still inside the 5 min TTL
  await flush();
  expect(syncCalls()).toHaveLength(2);
});

test('the foreground / mount / change triggers that drive the volume are still wired', () => {
  const hook = readFileSync(join(__dirname, '../hooks/useSubscription.ts'), 'utf8');
  expect(hook).toContain("getSubscriptionStatus({ forceSync: true })");
  expect(hook).toMatch(/AppState\.addEventListener\('change'[\s\S]*state === 'active'[\s\S]*refresh\(\)/);
  expect(hook).toContain('subscribeToSubscriptionChanges');
  const lib = readFileSync(join(__dirname, '../lib/subscription.ts'), 'utf8');
  expect(lib).toContain("invokeAuthedFunction('sync-entitlement'");
  expect(lib).toMatch(/if \(isPro\) void requestServerEntitlementSync\(userId, !!options\.forceSync\)/);
});
