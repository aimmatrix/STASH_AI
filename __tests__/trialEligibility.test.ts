const mockCheck = jest.fn();
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: (...args: unknown[]) => mockCheck(...args) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
}));
import { eligibleTrialProducts, freeTrialDays } from '../lib/trialEligibility';
import type { PurchasesPackage } from 'react-native-purchases';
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
