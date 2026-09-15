/**
 * Lifetime (one-time) Pro plan — pure helpers in lib/subscription.ts.
 *
 * A Lifetime purchase is an Apple non-consumable: RevenueCat exposes it as a
 * package of type LIFETIME (or by the 'lifetime' marker in the product id) and
 * as an active entitlement with NO expirationDate. These helpers are what the
 * paywall, the profile/customer-center surfaces and the recurring-row sync key
 * on, so a wrong answer here silently bookkeeps a one-off £X as a £X/month bill.
 */
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { appOwnership: null, executionEnvironment: 'standalone' },
}));
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    getCustomerInfo: jest.fn(),
    getOfferings: jest.fn(),
    configure: jest.fn(),
    addCustomerInfoUpdateListener: jest.fn(),
    logIn: jest.fn(),
    logOut: jest.fn(),
    setLogLevel: jest.fn(),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
  },
  LOG_LEVEL: { DEBUG: 'DEBUG' },
  PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));
jest.mock('../lib/supabase', () => ({
  supabase: { auth: { getUser: jest.fn(async () => ({ data: { user: null } })) }, from: jest.fn() },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(), removeItem: jest.fn() },
}));

import Purchases from 'react-native-purchases';
import { getCurrentOffering, detectCycle, isLifetimeEntitlement, isLifetimePackage, LIFETIME_PRODUCT_MARKER } from '../lib/subscription';

const pkg = (over: Record<string, unknown>) => ({
  identifier: '$rc_monthly',
  packageType: 'MONTHLY',
  product: { identifier: 'stash_ai_pro_monthly', price: 6.99, priceString: '£6.99' },
  ...over,
}) as any;

describe('detectCycle', () => {
  it('routes the lifetime product to the one-time cycle, never monthly', () => {
    expect(detectCycle('stash_ai_pro_lifetime')).toBe('lifetime');
    expect(detectCycle('STASH_AI_PRO_LIFETIME_FOUNDING')).toBe('lifetime');
  });
  it('keeps the existing monthly / yearly detection intact', () => {
    expect(detectCycle('stash_ai_pro_monthly')).toBe('monthly');
    expect(detectCycle('stash_ai_pro_yearly')).toBe('yearly');
    expect(detectCycle('stash_ai_pro_student_annual')).toBe('yearly');
    expect(detectCycle('')).toBe('monthly');
  });
});

describe('isLifetimePackage', () => {
  it('matches by RevenueCat package type', () => {
    expect(isLifetimePackage(pkg({ identifier: '$rc_lifetime', packageType: 'LIFETIME', product: { identifier: 'anything' } }))).toBe(true);
  });
  it('matches by the product or package identifier marker', () => {
    expect(isLifetimePackage(pkg({ packageType: 'CUSTOM', product: { identifier: 'stash_ai_pro_lifetime' } }))).toBe(true);
    expect(isLifetimePackage(pkg({ identifier: 'lifetime_founding', packageType: 'CUSTOM', product: { identifier: 'x' } }))).toBe(true);
    expect(LIFETIME_PRODUCT_MARKER).toBe('lifetime');
  });
  it('never matches subscriptions or a missing package', () => {
    expect(isLifetimePackage(pkg({}))).toBe(false);
    expect(isLifetimePackage(pkg({ identifier: '$rc_annual', packageType: 'ANNUAL', product: { identifier: 'stash_ai_pro_yearly' } }))).toBe(false);
    expect(isLifetimePackage(null)).toBe(false);
    expect(isLifetimePackage(undefined)).toBe(false);
  });
});

describe('isLifetimeEntitlement', () => {
  const info = (ent: Record<string, unknown> | null) => ({
    entitlements: { active: ent ? { stash_ai_pro: ent } : {} },
  }) as any;
  it('is true only for an open-ended entitlement from the lifetime product', () => {
    expect(isLifetimeEntitlement(info({ expirationDate: null, productIdentifier: 'stash_ai_pro_lifetime' }))).toBe(true);
  });
  it('is false for a dated subscription, even from a lifetime-named product', () => {
    expect(isLifetimeEntitlement(info({ expirationDate: '2027-01-01T00:00:00Z', productIdentifier: 'stash_ai_pro_lifetime' }))).toBe(false);
  });
  it('is false for an open-ended entitlement that is not the lifetime product (promo / comped)', () => {
    expect(isLifetimeEntitlement(info({ expirationDate: null, productIdentifier: 'stash_ai_pro_monthly' }))).toBe(false);
  });
  it('is false with no active entitlement or no customer info', () => {
    expect(isLifetimeEntitlement(info(null))).toBe(false);
    expect(isLifetimeEntitlement(null)).toBe(false);
  });
});

describe('version-safe offering selection', () => {
  const lifetimePkg = pkg({
    identifier: '$rc_lifetime', packageType: 'LIFETIME',
    product: { identifier: 'stash_ai_pro_lifetime', price: 149, priceString: '£149' },
  });
  const annualPkg = pkg({
    identifier: '$rc_annual', packageType: 'ANNUAL',
    product: { identifier: 'stash_ai_pro_yearly', price: 49.99, priceString: '£49.99' },
  });

  test('this binary selects Lifetime without changing the global offering', async () => {
    // The real `lifetime` offering carries monthly alongside the one-time product.
    const lifetime = { identifier: 'lifetime', availablePackages: [pkg({}), lifetimePkg] };
    const current = { identifier: 'default_redesign', availablePackages: [pkg({}), annualPkg] };
    (Purchases.getOfferings as jest.Mock).mockResolvedValue({ current, all: { lifetime } });
    expect(await getCurrentOffering()).toBe(lifetime);
  });

  // Regression, found 2026-09-15, shipped broken in 2.2.5. The `lifetime`
  // offering also carries monthly, which always resolves from the store, so a
  // package-COUNT check made this branch unconditional: the current offering —
  // the only one holding the annual plan — was never read, and the RevenueCat
  // paywall experiment that drives `current` was silently dead.
  test('falls back to the current offering when Lifetime itself is not purchasable', async () => {
    const lifetime = { identifier: 'lifetime', availablePackages: [pkg({})] };
    const current = { identifier: 'default_redesign', availablePackages: [pkg({}), annualPkg] };
    (Purchases.getOfferings as jest.Mock).mockResolvedValue({ current, all: { lifetime } });
    const selected = await getCurrentOffering();
    expect(selected).toBe(current);
    expect(selected?.availablePackages).toContain(annualPkg);
  });

  test('a platform without Lifetime products retains the current offering', async () => {
    const current = { identifier: 'default_redesign', availablePackages: [pkg({})] };
    (Purchases.getOfferings as jest.Mock).mockResolvedValue({ current, all: { lifetime: { availablePackages: [] } } });
    expect(await getCurrentOffering()).toBe(current);
  });
});
