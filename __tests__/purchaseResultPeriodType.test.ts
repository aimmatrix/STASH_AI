/**
 * purchasePackage tells the caller what the store actually started: a free trial
 * (periodType TRIAL), a PAID introductory period (INTRO, e.g. the £3.99 first
 * month) or a normal period. subscription_started reads this to log the first
 * charge, never what the paywall advertised.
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
    purchaseSubscriptionOption: jest.fn(),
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
jest.mock('../lib/studentVerification', () => ({
  getStudentStatus: jest.fn(),
  isStudentPackage: () => false,
}));

import Purchases from 'react-native-purchases';
import { purchasePackage } from '../lib/subscription';

const pkg = { identifier: '$rc_monthly', product: { identifier: 'stash_ai_pro_monthly' } } as never;

const bought = (periodType: string | null) => {
  const entitlement = periodType
    ? { stash_ai_pro: { periodType, expirationDate: '2026-11-05T10:00:00Z' } }
    : {};
  jest.mocked(Purchases.purchasePackage).mockResolvedValue({
    customerInfo: { entitlements: { active: entitlement, all: entitlement }, activeSubscriptions: [] },
  } as never);
};

describe('purchasePackage period type', () => {
  it('flags a paid introductory period, which is not a free trial', async () => {
    bought('INTRO');
    const result = await purchasePackage(pkg);
    expect(result).toMatchObject({ success: true, isPro: true, isPaidIntro: true, isTrial: false });
  });

  it('flags a free trial, which is not a paid intro', async () => {
    bought('TRIAL');
    const result = await purchasePackage(pkg);
    expect(result).toMatchObject({ success: true, isPro: true, isPaidIntro: false, isTrial: true });
  });

  it('flags neither for a normal period', async () => {
    bought('NORMAL');
    const result = await purchasePackage(pkg);
    expect(result).toMatchObject({ success: true, isPro: true, isPaidIntro: false, isTrial: false });
  });

  it('flags neither when the entitlement is not active', async () => {
    bought(null);
    const result = await purchasePackage(pkg);
    expect(result).toMatchObject({ success: true, isPro: false, isPaidIntro: false, isTrial: false });
  });
});
