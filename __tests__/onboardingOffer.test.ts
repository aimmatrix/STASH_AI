/**
 * __tests__/onboardingOffer.test.ts
 *
 * The onboarding offer's rules (lib/onboardingOffer.ts): which plan the screen
 * sells. The student £3.99 plan only while the server switch is on AND the
 * catalogue carries a student monthly; otherwise the regular monthly, so the
 * screen always offers something honest. And the student check is needed
 * only for an unverified viewer.
 */
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {} }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/subscription', () => ({
    getOfferingWithStudentPackages: jest.fn(),
    isLifetimePackage: (pkg: { packageType?: string } | null) => pkg?.packageType === 'LIFETIME',
}));
jest.mock('../lib/trialEligibility', () => ({
    eligibleTrialProducts: jest.fn(async (pkgs: { product: { identifier: string } }[]) => new Set(pkgs.map(p => p.product.identifier))),
    freeTrialDays: jest.fn(() => 7),
}));
jest.mock('../lib/studentVerification', () => ({
    ...jest.requireActual('../lib/studentVerification'),
    getStudentStatus: jest.fn(),
}));

import type { PurchasesPackage } from 'react-native-purchases';
import { loadOnboardingOffer, needsStudentCheck, pickOfferPackages, type OnboardingOffer } from '../lib/onboardingOffer';
import { getStudentStatus, type StudentStatus } from '../lib/studentVerification';
import { getOfferingWithStudentPackages } from '../lib/subscription';
import { trialEndLabel } from '../lib/trialDates';

const pkg = (identifier: string, packageType: string, priceString = '£6.99', period = 'P1M') =>
    ({ identifier: `$rc_${identifier}`, packageType, product: { identifier, priceString, subscriptionPeriod: period } }) as unknown as PurchasesPackage;

const MONTHLY = pkg('stash_ai_pro_monthly', 'MONTHLY');
const YEARLY = pkg('stash_ai_pro_yearly', 'ANNUAL', '£44.99', 'P1Y');
const STUDENT_MONTHLY = pkg('stash_ai_pro_student_monthly', 'CUSTOM', '£3.99');
const STUDENT_YEARLY = pkg('stash_ai_pro_student_annual', 'CUSTOM', '£19.99', 'P1Y');
const CATALOGUE = [YEARLY, MONTHLY, STUDENT_YEARLY, STUDENT_MONTHLY];

const status = (over: Partial<StudentStatus> = {}): StudentStatus => ({
    eligible: false, pricingEnabled: true, email: null, validUntil: null, verifiedAt: null, needsReverification: false, ...over,
});

describe('pickOfferPackages', () => {
    it('picks the student monthly (not the student year) while student pricing is on', () => {
        expect(pickOfferPackages(CATALOGUE, true, 'ios')).toEqual({ student: STUDENT_MONTHLY, regular: MONTHLY });
    });

    it('offers no student plan on Android, where the student price is not a lasting monthly', () => {
        expect(pickOfferPackages(CATALOGUE, true, 'android')).toEqual({ student: null, regular: MONTHLY });
    });

    it('offers no student plan while student pricing is off, whatever the catalogue holds', () => {
        expect(pickOfferPackages(CATALOGUE, false)).toEqual({ student: null, regular: MONTHLY });
    });

    it('has no student plan when the catalogue has only the student year (monthly_only arm or not)', () => {
        expect(pickOfferPackages([MONTHLY, STUDENT_YEARLY], true, 'ios')).toEqual({ student: null, regular: MONTHLY });
    });

    it('never offers a package with no price', () => {
        const unpriced = pkg('stash_ai_pro_monthly', 'MONTHLY', '');
        expect(pickOfferPackages([unpriced], true)).toEqual({ student: null, regular: null });
    });

    it('finds a monthly by store period when RevenueCat calls it custom', () => {
        const custom = pkg('stash_ai_pro_monthly', 'CUSTOM');
        expect(pickOfferPackages([YEARLY, custom], false).regular).toBe(custom);
    });
});

describe('loadOnboardingOffer', () => {
    beforeEach(() => jest.clearAllMocks());

    it('returns both plans with their prices and trial days', async () => {
        (getOfferingWithStudentPackages as jest.Mock).mockResolvedValue({ identifier: 'default', availablePackages: CATALOGUE });
        (getStudentStatus as jest.Mock).mockResolvedValue(status());
        const loaded = await loadOnboardingOffer();
        expect(loaded?.arm).toBe('default');
        expect(loaded?.student).toMatchObject({ kind: 'student', price: '£3.99', trialDays: 7 });
        expect(loaded?.regular).toMatchObject({ kind: 'regular', price: '£6.99', trialDays: 7 });
    });

    it('carries the store paid first month for an eligible regular monthly only', async () => {
        const { freeTrialDays } = jest.requireMock('../lib/trialEligibility') as { freeTrialDays: jest.Mock };
        freeTrialDays.mockReturnValue(null);
        const paidMonthly = {
            identifier: '$rc_m', packageType: 'MONTHLY',
            product: {
                identifier: 'stash_ai_pro_monthly', price: 6.99, priceString: '£6.99', subscriptionPeriod: 'P1M',
                introPrice: { price: 3.99, priceString: '£3.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 },
            },
        } as unknown as PurchasesPackage;
        (getOfferingWithStudentPackages as jest.Mock).mockResolvedValue({ availablePackages: [paidMonthly, STUDENT_MONTHLY] });
        (getStudentStatus as jest.Mock).mockResolvedValue(status());
        const loaded = await loadOnboardingOffer();
        expect(loaded?.regular?.paidIntro).toEqual({ introPriceString: '£3.99', regularPriceString: '£6.99' });
        expect(loaded?.student?.paidIntro ?? null).toBeNull();
        freeTrialDays.mockReturnValue(7);
    });

    it('treats a failed status read as student pricing off', async () => {
        (getOfferingWithStudentPackages as jest.Mock).mockResolvedValue({ availablePackages: CATALOGUE });
        (getStudentStatus as jest.Mock).mockRejectedValue(new Error('offline'));
        const loaded = await loadOnboardingOffer();
        expect(loaded?.student).toBeNull();
        expect(loaded?.regular?.price).toBe('£6.99');
        expect(loaded?.status).toBeNull();
    });

    it('is null with no catalogue, and never throws', async () => {
        (getOfferingWithStudentPackages as jest.Mock).mockResolvedValue(null);
        (getStudentStatus as jest.Mock).mockResolvedValue(status());
        await expect(loadOnboardingOffer()).resolves.toBeNull();
        (getOfferingWithStudentPackages as jest.Mock).mockRejectedValue(new Error('boom'));
        await expect(loadOnboardingOffer()).resolves.toBeNull();
    });
});

describe('needsStudentCheck', () => {
    const offer = (kind: 'student' | 'regular') => ({ kind, pkg: STUDENT_MONTHLY, price: '£3.99', trialDays: 7 }) as OnboardingOffer;

    it('asks an unverified viewer (or an unknown one) to check before a student buy', () => {
        expect(needsStudentCheck(offer('student'), status())).toBe(true);
        expect(needsStudentCheck(offer('student'), null)).toBe(true);
    });

    it('lets a verified student, and anyone buying the regular plan, go straight to the store', () => {
        expect(needsStudentCheck(offer('student'), status({ eligible: true }))).toBe(false);
        expect(needsStudentCheck(offer('regular'), null)).toBe(false);
    });
});

describe('trialEndLabel', () => {
    it('names the calendar day the first payment is taken', () => {
        expect(trialEndLabel(7, new Date(2026, 8, 28, 23, 30), 'en')).toBe('5 October');
    });
});
