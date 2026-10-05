const mockCheck = jest.fn();
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: (...args: unknown[]) => mockCheck(...args) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
}));
import { Platform } from 'react-native';
import { eligibleTrialProducts, freeTrialDays, playFreeTrialDays } from '../lib/trialEligibility';
import type { PurchasesPackage, SubscriptionOption } from 'react-native-purchases';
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

describe('Google Play', () => {
    const setPlatform = (os: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
    const realOS = Platform.OS;
    beforeAll(() => setPlatform('android'));
    afterAll(() => setPlatform(realOS));
    beforeEach(() => mockCheck.mockReset());

    const free = (iso8601: string, phase: object = {}, option: object = {}) => ({
        freePhase: { billingPeriod: { iso8601 }, billingCycleCount: 1, price: { amountMicros: 0 }, ...phase },
        introPhase: null,
        ...option,
    }) as unknown as SubscriptionOption;
    const playPkg = (identifier: string, defaultOption: unknown) =>
        ({ product: { identifier, introPrice: null, defaultOption } }) as unknown as PurchasesPackage;

    test.each([['P7D', 7], ['P1W', 7], ['P3D', 3], ['P2W', 14], ['P1M', 30]])('a %s free phase is %i days', (iso, days) => {
        expect(playFreeTrialDays(free(iso))).toBe(days);
    });

    test('every cycle of the free phase counts', () => {
        expect(playFreeTrialDays(free('P1W', { billingCycleCount: 2 }))).toBe(14);
    });

    test('no free phase, a charged phase, a paid intro after it, or an unreadable period is no trial', () => {
        expect(playFreeTrialDays(null)).toBeNull();
        expect(playFreeTrialDays({ freePhase: null, introPhase: null } as unknown as SubscriptionOption)).toBeNull();
        expect(playFreeTrialDays(free('P7D', { price: { amountMicros: 990_000 } }))).toBeNull();
        expect(playFreeTrialDays(free('P7D', {}, { introPhase: { price: { amountMicros: 1_990_000 } } }))).toBeNull();
        expect(playFreeTrialDays(free('P0D'))).toBeNull();
        expect(playFreeTrialDays(free('7 days'))).toBeNull();
        expect(playFreeTrialDays(free('P7D', { billingCycleCount: 0 }))).toBeNull();
    });

    test('eligibility comes from the default option, since the SDK always answers UNKNOWN', async () => {
        mockCheck.mockResolvedValue({ yearly: { status: 0 }, monthly: { status: 0 } });
        const withTrial = playPkg('yearly', free('P1W'));
        const basePlan = playPkg('monthly', { freePhase: null, introPhase: null });
        const eligible = await eligibleTrialProducts([withTrial, basePlan]);
        expect(mockCheck).not.toHaveBeenCalled();
        expect([...eligible]).toEqual(['yearly']);
        expect(freeTrialDays(withTrial, eligible)).toBe(7);
        expect(freeTrialDays(basePlan, eligible)).toBeNull();
        expect(freeTrialDays(withTrial, new Set())).toBeNull();
    });

    test('an offer bought instead of the default one brings its own trial or none', () => {
        const withTrial = playPkg('yearly', free('P1W'));
        const studentOffer = { freePhase: null, introPhase: { price: { amountMicros: 19_990_000 } } } as unknown as SubscriptionOption;
        expect(freeTrialDays(withTrial, new Set(['yearly']), studentOffer)).toBeNull();
        expect(freeTrialDays(withTrial, new Set(['yearly']), free('P3D'))).toBe(3);
    });

    test('the Play-selected paid first month is eligible without calling the iOS API', async () => {
        const option = {
            isBasePlan: false, tags: [PLAY_PAID_MONTH_INTRO_TAG], freePhase: null, introPhase: null,
            pricingPhases: [
                { billingPeriod: { unit: 'MONTH', value: 1 }, recurrenceMode: 2, billingCycleCount: 1,
                    price: { amountMicros: 3990000, formatted: '£3.99', currencyCode: 'GBP' } },
                { billingPeriod: { unit: 'MONTH', value: 1 }, recurrenceMode: 1,
                    price: { amountMicros: 6990000, formatted: '£6.99', currencyCode: 'GBP' } },
            ],
        };
        const paid = playPkg('monthly', option);
        expect([...await eligibleTrialProducts([paid, playPkg('plain', null)])]).toEqual(['monthly']);
        expect(mockCheck).not.toHaveBeenCalled();
    });
});
