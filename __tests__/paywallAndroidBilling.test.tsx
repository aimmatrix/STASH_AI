jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/studentVerification', () => ({
    getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }),
}));
import React from 'react';
import { Platform } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

// ProPaywallModal is the ONLY paywall (the RevenueCat-hosted one was removed on
// 2026-09-07), and until 2026-09-19 it imported no Platform at all — so Android
// buyers were shown Apple's billing terms verbatim: "charged to your Apple ID
// account", "your App Store account settings". That is both untrue on Android
// and a Google Play policy problem, since Play requires the terms to describe
// Play billing. This suite pins the platform split in both directions.
//
// It also pins the annual trial badge: the card condition used to be
// `!isAnnual && !isLifetime`, so the plan that carries the 7-day trial AND the
// best value advertised neither.

jest.mock('expo-linear-gradient', () => {
    const { View } = require('react-native');
    return { LinearGradient: View };
});

jest.mock('lucide-react-native', () => {
    const { View } = require('react-native');
    return { Check: View, Crown: View, X: View };
});

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let mockEligibilityStatus = 2;
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: {
        checkTrialOrIntroductoryPriceEligibility: async (ids: string[]) =>
            Object.fromEntries(ids.map(id => [id, { status: mockEligibilityStatus }])),
    },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));

const mockGetCurrentOffering = jest.fn();
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: (...args: unknown[]) => mockGetCurrentOffering(...args),
    isExpoGo: false,
    isFamilyPackage: (pkg: any) =>
        String(pkg?.product?.identifier ?? '').toLowerCase().includes('family'),
    isLifetimePackage: (pkg: any) =>
        String(pkg?.product?.identifier ?? '').toLowerCase().includes('lifetime'),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    // Google Play student pricing. Inert here: these suites render the iOS
    // catalogue, and ProPaywallModal calls both on every card.
    playStudentOption: () => null,
    studentOptionPriceString: () => null,
}));

jest.mock('../lib/analytics', () => ({
    Analytics: { paywallViewed: jest.fn(), subscriptionStarted: jest.fn(), freeTrialStarted: jest.fn() },
}));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn() }));
jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn() }));

import { ProPaywallModal } from '../components/ProPaywallModal';
import { isolateName } from '../lib/currencyBidi';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { purchasePackage } from '../lib/subscription';

const monthly = {
    identifier: '$rc_monthly',
    packageType: 'MONTHLY',
    product: {
        identifier: 'stash_ai_pro_monthly',
        price: 6.99,
        priceString: '£6.99',
        currencyCode: 'GBP',
        subscriptionPeriod: 'P1M',
        introPrice: { price: 0, periodNumberOfUnits: 7, periodUnit: 'DAY' },
    },
};

const annual = {
    identifier: '$rc_annual',
    packageType: 'ANNUAL',
    product: {
        identifier: 'stash_ai_pro_yearly',
        price: 49.99,
        priceString: '£49.99',
        currencyCode: 'GBP',
        subscriptionPeriod: 'P1Y',
        introPrice: { price: 0, periodNumberOfUnits: 7, periodUnit: 'DAY' },
    },
};

function setPlatform(os: 'ios' | 'android') {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

const realOS = Platform.OS;
afterAll(() => setPlatform(realOS as 'ios' | 'android'));

beforeEach(() => {
    jest.clearAllMocks();
    mockEligibilityStatus = 2;
    setActiveTranslationLanguage('en');
    mockGetCurrentOffering.mockResolvedValue({
        identifier: 'default',
        metadata: {},
        availablePackages: [monthly, annual],
    });
});

describe('ProPaywallModal — store-specific billing terms', () => {
    it('names Google Play, never Apple, on Android', async () => {
        setPlatform('android');
        const { queryByText, getByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );

        await waitFor(() => {
            expect(
                getByText(/charged to your Google Play account/i),
            ).toBeTruthy();
        });
        // The exact strings a Play reviewer would flag.
        expect(queryByText(/Apple ID/i)).toBeNull();
        expect(queryByText(/App Store account settings/i)).toBeNull();
    });

    it('keeps Apple wording on iOS', async () => {
        setPlatform('ios');
        const { queryByText, getByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );

        await waitFor(() => {
            expect(getByText(/charged to your Apple ID account/i)).toBeTruthy();
        });
        expect(queryByText(/Google Play account/i)).toBeNull();
    });
});

describe('ProPaywallModal — annual trial badge', () => {
    it('advertises the free trial on the annual card too', async () => {
        setPlatform('android');
        const { findAllByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        // Both monthly and annual carry the 7-day trial, so both cards show it.
        const badges = await findAllByText('7-day free trial');
        expect(badges.length).toBeGreaterThanOrEqual(2);
    });
});


const paidMonthly = {
    ...monthly,
    product: { ...monthly.product,
        introPrice: { price: 3.99, priceString: '£3.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 },
    },
};

describe('ProPaywallModal — paid monthly intro', () => {
    afterEach(() => { act(() => setActiveTranslationLanguage('en')); });

    it.each(['en', 'ar'] as const)('shows the store prices and renewal terms in %s', async (language) => {
        setPlatform('ios');
        setActiveTranslationLanguage(language);
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [paidMonthly], metadata: {} });
        const screen = render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
        const price = isolateName('£3.99');
        const renewal = isolateName('£6.99');
        expect(await screen.findByText(translateUiString('{price} for your first month').replace('{price}', price))).toBeTruthy();
        expect(screen.getByText(translateUiString('Start for {price}').replace('{price}', price))).toBeTruthy();
        expect(screen.getByText(translateUiString('{intro} for the first month, then {price} per month')
            .replace('{intro}', price).replace('{price}', renewal))).toBeTruthy();
        expect(screen.queryByText('7-day free trial')).toBeNull();
        // Isolates protect both price tokens from surrounding Arabic prose.
        expect([...price].map(c => c.codePointAt(0))).toEqual([0x2068, 0xa3, 0x33, 0x2e, 0x39, 0x39, 0x2069]);
    });

    it.each([0, 1, 3])('does not offer an intro to an ineligible or unknown purchaser (%s)', async (status) => {
        setPlatform('ios');
        mockEligibilityStatus = status;
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [paidMonthly], metadata: {} });
        const screen = render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
        expect(await screen.findByText('Subscribe Monthly')).toBeTruthy();
        expect(screen.getByText('£6.99 per month')).toBeTruthy();
        expect(screen.queryByText(/for your first month/)).toBeNull();
    });

    it('shows regular local pricing when that storefront has no intro', async () => {
        setPlatform('ios');
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', metadata: {}, availablePackages: [
            { ...monthly, product: { ...monthly.product, priceString: '€7.99', introPrice: null } },
        ] });
        const screen = render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
        expect(await screen.findByText('€7.99 per month')).toBeTruthy();
        expect(screen.queryByText(/for your first month/)).toBeNull();
    });

    it('buys the Android package whose default option supplies the advertised price', async () => {
        setPlatform('android');
        const phase = (amount: number, formatted: string, recurrenceMode: number) => ({
            billingPeriod: { unit: 'MONTH', value: 1 }, recurrenceMode, billingCycleCount: null,
            price: { amountMicros: amount, formatted, currencyCode: 'GBP' },
        });
        const selected = { id: 'monthly:monthly-paid-intro-399', isBasePlan: false, tags: ['monthly-paid-intro'],
            pricingPhases: [phase(3990000, '£3.99', 3), phase(6990000, '£6.99', 1)],
        };
        const pkg = { ...monthly, product: { ...monthly.product, introPrice: null, defaultOption: selected,
            subscriptionOptions: [selected, { ...selected, id: 'developer-promo', tags: ['rc-ignore-offer'] }],
        } };
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [pkg], metadata: {} });
        (purchasePackage as jest.Mock).mockResolvedValue({ success: false });
        const screen = render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
        fireEvent.press(await screen.findByText(`Start for ${isolateName('£3.99')}`));
        await waitFor(() => expect(purchasePackage).toHaveBeenCalledWith(pkg, null));
    });
});
