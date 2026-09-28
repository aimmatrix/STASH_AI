jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/upgrade' }));
jest.mock('../lib/studentVerification', () => ({
    getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }),
}));
import React from 'react';
import { Platform } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';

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

jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: {
        checkTrialOrIntroductoryPriceEligibility: async (ids: string[]) =>
            Object.fromEntries(ids.map(id => [id, { status: 2 }])),
    },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));

const mockGetCurrentOffering = jest.fn();
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: (...args: unknown[]) => mockGetCurrentOffering(...args),
    isExpoGo: false,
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
// The promo-end offer row has its own suite (promoOfferRow.test.tsx).
jest.mock('../components/PromoOfferRow', () => ({ PromoOfferRow: () => null }));

import { ProPaywallModal } from '../components/ProPaywallModal';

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
