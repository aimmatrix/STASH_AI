/**
 * lib/proOffer — what the in-context upsells promise must be what the paywall
 * preselects (same package), and the copy must never quote a price it could
 * not read.
 */

let mockEligibilityStatus = 2;
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: async (ids: string[]) => Object.fromEntries(ids.map(id => [id, { status: mockEligibilityStatus }])) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));

const mockGetCurrentOffering = jest.fn();
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: (...args: unknown[]) => mockGetCurrentOffering(...args),
    isExpoGo: false,
    isLifetimePackage: (pkg: any) => String(pkg?.product?.identifier ?? '').includes('lifetime'),
}));

let mockStudent: { eligible: boolean; pricingEnabled: boolean } | null = null;
let mockPromoShows = false;
jest.mock('../lib/studentVerification', () => ({ getStudentStatus: async () => mockStudent }));
jest.mock('../lib/promoOffer', () => ({
    loadPromoOffer: async () => (mockPromoShows ? { code: 'X' } : null),
    loadPromoOfferEligibility: async () => ({}),
}));
jest.mock('../lib/promo', () => ({ shouldShowPromoOffer: () => mockPromoShows }));

import { pickDefaultPackage } from '../lib/proOffer';
import { loadProOffer } from '../lib/proOfferLoad';
import { proOfferCopy } from '../lib/proOfferCopy';

const trial = { price: 0, periodNumberOfUnits: 7, periodUnit: 'DAY' };
const monthly = { identifier: '$rc_monthly', packageType: 'MONTHLY', product: { identifier: 'pro_monthly', priceString: '£6.99', subscriptionPeriod: 'P1M', introPrice: trial } };
const annual = { identifier: '$rc_annual', packageType: 'ANNUAL', product: { identifier: 'pro_annual', priceString: '£44.99', subscriptionPeriod: 'P1Y', introPrice: trial } };
const studentAnnual = { identifier: 'student', packageType: 'CUSTOM', product: { identifier: 'stash_ai_student_annual', priceString: '£19.99', subscriptionPeriod: 'P1Y', introPrice: trial } };
const lifetime = { identifier: '$rc_lifetime', packageType: 'LIFETIME', product: { identifier: 'pro_lifetime', priceString: '£39.99', subscriptionPeriod: null, introPrice: null } };

beforeEach(() => {
    mockEligibilityStatus = 2;
    mockStudent = null;
    mockPromoShows = false;
    mockGetCurrentOffering.mockReset();
});

describe('pickDefaultPackage', () => {
    it('prefers lifetime, then annual, then monthly, and never a student plan', () => {
        expect(pickDefaultPackage([monthly, annual, lifetime] as any)).toBe(lifetime);
        expect(pickDefaultPackage([studentAnnual, monthly, annual] as any)).toBe(annual);
        // The monthly_only arm of the Q4 paywall test.
        expect(pickDefaultPackage([studentAnnual, monthly] as any)).toBe(monthly);
        expect(pickDefaultPackage([])).toBeNull();
    });
});

describe('loadProOffer', () => {
    it('quotes the annual plan with its trial', async () => {
        mockGetCurrentOffering.mockResolvedValue({ availablePackages: [monthly, annual, studentAnnual] });
        await expect(loadProOffer()).resolves.toEqual({ price: '£44.99', period: 'year', trialDays: 7 });
    });

    it('drops the trial when the viewer already used it', async () => {
        mockEligibilityStatus = 1;
        mockGetCurrentOffering.mockResolvedValue({ availablePackages: [monthly] });
        await expect(loadProOffer()).resolves.toEqual({ price: '£6.99', period: 'month', trialDays: null });
    });

    it('quotes nothing when the paywall leads with a student or promo offer', async () => {
        mockGetCurrentOffering.mockResolvedValue({ availablePackages: [monthly, annual] });
        mockStudent = { eligible: true, pricingEnabled: true };
        await expect(loadProOffer()).resolves.toBeNull();
        mockStudent = { eligible: true, pricingEnabled: false };
        await expect(loadProOffer()).resolves.not.toBeNull();
        mockPromoShows = true;
        await expect(loadProOffer()).resolves.toBeNull();
    });

    it('is null when there is no offering or the read fails', async () => {
        mockGetCurrentOffering.mockResolvedValue(null);
        await expect(loadProOffer()).resolves.toBeNull();
        mockGetCurrentOffering.mockRejectedValue(new Error('network'));
        await expect(loadProOffer()).resolves.toBeNull();
    });
});

describe('proOfferCopy', () => {
    it('leads with the trial and the price that follows it', () => {
        expect(proOfferCopy({ price: '£44.99', period: 'year', trialDays: 7 })).toEqual({
            cta: 'Try Pro free for 7 days',
            priceLine: 'Then £44.99 a year. Cancel anytime.',
        });
        expect(proOfferCopy({ price: '£6.99', period: 'month', trialDays: 7 }).priceLine).toBe('Then £6.99 a month. Cancel anytime.');
    });

    it('says Go Pro with the plain price when there is no trial', () => {
        expect(proOfferCopy({ price: '£6.99', period: 'month', trialDays: null })).toEqual({
            cta: 'Go Pro',
            priceLine: '£6.99 a month. Cancel anytime.',
        });
        expect(proOfferCopy({ price: '£39.99', period: 'once', trialDays: null }).priceLine).toBe('£39.99, paid once.');
    });

    it('never guesses a price it could not read', () => {
        expect(proOfferCopy(null)).toEqual({ cta: 'Go Pro', priceLine: null });
    });
});
