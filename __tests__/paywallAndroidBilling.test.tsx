jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/upgrade' }));
jest.mock('../lib/studentVerification', () => ({
    getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }),
}));
import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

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
    return { Check: View, ChevronRight: View, Crown: View, WifiOff: View, X: View };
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
    isLifetimePackage: (pkg: any) =>
        String(pkg?.product?.identifier ?? '').toLowerCase().includes('lifetime'),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    // Google Play student pricing: inert unless a test sets an option.
    playStudentOption: (pkg: any) => mockPlayStudentOption(pkg),
    studentOptionPriceString: () => null,
}));
let mockPlayStudentOption: (pkg: any) => unknown = () => null;

const mockStudentStatus = jest.fn();
jest.mock('../lib/studentVerification', () => ({
    getStudentStatus: (...args: unknown[]) => mockStudentStatus(...args),
}));

jest.mock('../lib/analytics', () => ({
    Analytics: { paywallViewed: jest.fn(), subscriptionStarted: jest.fn(), freeTrialStarted: jest.fn() },
}));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn() }));
jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn() }));
// The promo-end offer row has its own suite (promoOfferRow.test.tsx).
jest.mock('../components/PromoOfferRow', () => ({ PromoOfferRow: () => null }));

import { ProPaywallModal } from '../components/ProPaywallModal';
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
    mockPlayStudentOption = () => null;
    mockStudentStatus.mockResolvedValue({ eligible: false, pricingEnabled: false });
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

describe('ProPaywallModal — the trial leads on the preselected yearly plan', () => {
    it('says the trial on the button and the price after it, with Play cancel wording', async () => {
        setPlatform('android');
        const { findByText, getByText, queryByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        expect(await findByText('Start 7-day free trial')).toBeTruthy();
        expect(getByText('Free for 7 days, then £49.99 a year.')).toBeTruthy();
        expect(getByText('Cancel any time in Google Play.')).toBeTruthy();
        expect(queryByText(/App Store settings/)).toBeNull();
        // £49.99 against 12 x £6.99 = 40% off.
        expect(getByText('Save 40%')).toBeTruthy();
    });

    it('switches the deal line when Monthly is picked', async () => {
        setPlatform('ios');
        const { findByText, getByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        await findByText('Free for 7 days, then £49.99 a year.');
        fireEvent.press(getByText('Monthly'));
        expect(await findByText('Free for 7 days, then £6.99 a month.')).toBeTruthy();
        expect(getByText('Cancel any time in App Store settings.')).toBeTruthy();
        expect(getByText('Start 7-day free trial')).toBeTruthy();
    });
});

describe('ProPaywallModal — waits for prices before it can buy', () => {
    it('keeps the one button locked while the offering loads, so a tap buys nothing', async () => {
        setPlatform('ios');
        mockGetCurrentOffering.mockReturnValue(new Promise(() => {}));
        const { getAllByRole } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        const cta = getAllByRole('button').find(b => b.props.accessibilityState?.busy);
        expect(cta).toBeTruthy();
        fireEvent.press(cta!);
        fireEvent.press(cta!);
        expect(purchasePackage).not.toHaveBeenCalled();
        expect(mockGetCurrentOffering).toHaveBeenCalledTimes(1);
    });
});

describe('ProPaywallModal — Play student offer', () => {
    // One discounted year on the annual base plan, then the base price.
    const studentOption = {
        id: 'student-offer',
        isBasePlan: false,
        tags: ['student'],
        introPhase: { price: { formatted: '£19.99', amountMicros: 19_990_000 } },
        fullPricePhase: { price: { formatted: '£49.99', amountMicros: 49_990_000 } },
    };

    beforeEach(() => {
        setPlatform('android');
        // Play reports intro eligibility as unknown, so no trial copy.
        mockEligibilityStatus = 0;
        mockStudentStatus.mockResolvedValue({ eligible: true, pricingEnabled: true });
        mockPlayStudentOption = (pkg: any) => (pkg?.product?.identifier === 'stash_ai_pro_yearly' ? studentOption : null);
    });

    it('prices the first year and says what it renews at, never the discount as the renewal', async () => {
        const { findByText, getByText, queryByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        expect(await findByText('£19.99 for the first year, then £49.99 a year.')).toBeTruthy();
        expect(getByText('£19.99')).toBeTruthy();
        expect(getByText('first year')).toBeTruthy();
        expect(getByText('Then £49.99 a year')).toBeTruthy();
        expect(getByText('Get the Student Plan')).toBeTruthy();
        expect(getByText('£49.99 per year')).toBeTruthy();
        expect(queryByText('Subscribe for £19.99 a year')).toBeNull();
        expect(queryByText('Renews every year until you cancel.')).toBeNull();
        // A verified student is not sent to verify again.
        expect(queryByText('Student? Get the student price')).toBeNull();
    });
});
