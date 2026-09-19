/**
 * Google Play student pricing — an OFFER on the annual base plan, not a product.
 *
 * The App Store models student pricing as its own auto-renewing SKU
 * (stash_ai_pro_student_annual), so the iOS path filters student PACKAGES.
 * Play has no student package at all: the discount is one of the annual
 * product's `subscriptionOptions`, tagged `student` in Play Console. Two things
 * therefore have to hold, and neither is visible in a package-shaped test:
 *
 *  1. The option is found by TAG and is never the base plan. Returning the base
 *     plan would show a discounted price and charge the full one.
 *  2. Buying it goes through purchaseSubscriptionOption. purchasePackage picks
 *     Play's default option, which silently charges full price.
 *
 * It also stays gated on the same server-authoritative student check as iOS.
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

const mockStudentStatus = jest.fn();
jest.mock('../lib/studentVerification', () => ({
  getStudentStatus: () => mockStudentStatus(),
  isStudentPackage: (pkg: any) =>
    [pkg?.identifier, pkg?.product?.identifier].some((id: string | undefined) =>
      id?.toLowerCase().includes('student')),
}));

import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';
import {
  PLAY_STUDENT_OFFER_TAG,
  playStudentOption,
  purchasePackage,
  studentOptionPriceString,
} from '../lib/subscription';

const basePlan = {
  id: 'annual',
  isBasePlan: true,
  tags: [] as string[],
  pricingPhases: [{ price: { formatted: '£49.99', amountMicros: 49990000 } }],
};

const studentOffer = {
  id: 'annual:student-annual',
  isBasePlan: false,
  tags: ['student'],
  pricingPhases: [{ price: { formatted: '£29.99', amountMicros: 29990000 } }],
};

const freeTrialOffer = {
  id: 'annual:free-trial-7d',
  isBasePlan: false,
  tags: [] as string[],
  pricingPhases: [{ price: { formatted: '£0.00', amountMicros: 0 } }],
};

const annualPkg = (options: unknown[] | null) => ({
  identifier: '$rc_annual',
  packageType: 'ANNUAL',
  product: {
    identifier: 'stash_ai_pro_yearly',
    price: 49.99,
    priceString: '£49.99',
    subscriptionOptions: options,
  },
}) as any;

function setPlatform(os: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}
const realOS = Platform.OS;
afterAll(() => setPlatform(realOS as 'ios' | 'android'));

beforeEach(() => {
  jest.clearAllMocks();
  mockStudentStatus.mockResolvedValue({ eligible: true, pricingEnabled: true });
});

describe('playStudentOption', () => {
  it('finds the offer by its Play tag on Android', () => {
    setPlatform('android');
    const found = playStudentOption(annualPkg([basePlan, freeTrialOffer, studentOffer]));
    expect(found?.id).toBe('annual:student-annual');
    expect(PLAY_STUDENT_OFFER_TAG).toBe('student');
  });

  it('never returns the base plan, even if it carries the tag', () => {
    setPlatform('android');
    const taggedBasePlan = { ...basePlan, tags: ['student'] };
    expect(playStudentOption(annualPkg([taggedBasePlan]))).toBeNull();
  });

  it('is inert on iOS, where student pricing is a separate product', () => {
    setPlatform('ios');
    expect(playStudentOption(annualPkg([basePlan, studentOffer]))).toBeNull();
  });

  it('handles a catalogue with no options at all', () => {
    setPlatform('android');
    expect(playStudentOption(annualPkg(null))).toBeNull();
    expect(playStudentOption(null)).toBeNull();
  });

  it('reads the price the student actually pays', () => {
    expect(studentOptionPriceString(studentOffer as any)).toBe('£29.99');
    expect(studentOptionPriceString(null)).toBeNull();
  });
});

describe('purchasePackage with a Play student offer', () => {
  const customerInfo = { entitlements: { active: {} } };

  it('buys the OFFER, not the package', async () => {
    setPlatform('android');
    (Purchases.purchaseSubscriptionOption as jest.Mock).mockResolvedValue({ customerInfo });

    await purchasePackage(annualPkg([basePlan, studentOffer]), studentOffer as any);

    expect(Purchases.purchaseSubscriptionOption).toHaveBeenCalledWith(studentOffer);
    expect(Purchases.purchasePackage).not.toHaveBeenCalled();
  });

  it('refuses when the server says the buyer is not an eligible student', async () => {
    setPlatform('android');
    mockStudentStatus.mockResolvedValue({ eligible: false, pricingEnabled: true });

    const result = await purchasePackage(annualPkg([basePlan, studentOffer]), studentOffer as any);

    expect(result.success).toBe(false);
    expect(Purchases.purchaseSubscriptionOption).not.toHaveBeenCalled();
  });

  it('refuses when student pricing is switched off server-side', async () => {
    setPlatform('android');
    mockStudentStatus.mockResolvedValue({ eligible: true, pricingEnabled: false });

    const result = await purchasePackage(annualPkg([basePlan, studentOffer]), studentOffer as any);

    expect(result.success).toBe(false);
    expect(Purchases.purchaseSubscriptionOption).not.toHaveBeenCalled();
  });

  it('leaves an ordinary purchase on purchasePackage', async () => {
    setPlatform('android');
    (Purchases.purchasePackage as jest.Mock).mockResolvedValue({ customerInfo });

    await purchasePackage(annualPkg([basePlan, studentOffer]));

    expect(Purchases.purchasePackage).toHaveBeenCalled();
    expect(Purchases.purchaseSubscriptionOption).not.toHaveBeenCalled();
    expect(mockStudentStatus).not.toHaveBeenCalled();
  });
});
