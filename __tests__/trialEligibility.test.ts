const mockCheck = jest.fn();
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: (...args: unknown[]) => mockCheck(...args) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
}));
import { eligibleTrialProducts, freeTrialDays } from '../lib/trialEligibility';
import type { PurchasesPackage } from 'react-native-purchases';
import { Platform } from 'react-native';
import { PLAY_PAID_MONTH_INTRO_TAG } from '../lib/introOffer';
const pkg = { product: { identifier: 'monthly', introPrice: { price: 0, periodNumberOfUnits: 1, periodUnit: 'WEEK' } } } as PurchasesPackage;

test.each([0, 1, 2, 3])('only confirmed eligibility (status %i) permits free-trial copy', async (status) => {
    mockCheck.mockResolvedValue({ monthly: { status } });
    const eligible = await eligibleTrialProducts([pkg]);
    expect(freeTrialDays(pkg, eligible)).toBe(status === 2 ? 7 : null);
});

test('failed eligibility lookup and paid introductions do not promise a trial', async () => {
    mockCheck.mockRejectedValue(new Error('Unavailable'));
    expect(freeTrialDays(pkg, await eligibleTrialProducts([pkg]))).toBeNull();
    const paid = { ...pkg, product: { ...pkg.product, introPrice: { ...pkg.product.introPrice!, price: 1 } } };
    expect(freeTrialDays(paid, new Set(['monthly']))).toBeNull();
});

test('a paid introductory offer is also checked for eligibility', async () => {
    mockCheck.mockResolvedValue({ monthly: { status: 2 } });
    const paid = { ...pkg, product: { ...pkg.product, introPrice: { ...pkg.product.introPrice!, price: 3.99 } } };
    expect((await eligibleTrialProducts([paid])).has('monthly')).toBe(true);
});

test('Android uses only the Play-selected acquisition offer, without calling the iOS API', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockCheck.mockClear();
    const option = {
        isBasePlan: false, tags: [PLAY_PAID_MONTH_INTRO_TAG],
        pricingPhases: [
            { billingPeriod: { unit: 'MONTH', value: 1 }, recurrenceMode: 2, billingCycleCount: 1,
                price: { amountMicros: 3990000, formatted: '£3.99', currencyCode: 'GBP' } },
            { billingPeriod: { unit: 'MONTH', value: 1 }, recurrenceMode: 1,
                price: { amountMicros: 6990000, formatted: '£6.99', currencyCode: 'GBP' } },
        ],
    };
    const play = { product: { identifier: 'monthly', introPrice: null, defaultOption: option } } as unknown as PurchasesPackage;
    try {
        expect(await eligibleTrialProducts([play])).toEqual(new Set(['monthly']));
        expect(await eligibleTrialProducts([{ product: { identifier: 'monthly', introPrice: null, defaultOption: null } } as unknown as PurchasesPackage])).toEqual(new Set());
        expect(mockCheck).not.toHaveBeenCalled();
    } finally { jest.restoreAllMocks(); }
});
