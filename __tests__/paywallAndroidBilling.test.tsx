jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/upgrade' }));
jest.mock('../lib/studentVerification', () => ({
    getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
let mockReferred = false;
jest.mock('../lib/referralOffer', () => ({
    ...jest.requireActual('../lib/referralOffer'),
    isReferredUser: () => Promise.resolve(mockReferred),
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
    return { Check: View, ChevronRight: View, Crown: View, WifiOff: View, X: View };
});

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// iOS answers per test. Android always answers UNKNOWN, as the SDK documents
// (react-native-purchases checkTrialOrIntroductoryPriceEligibility): mocking
// ELIGIBLE there once hid that no Android buyer was ever shown the Play trial.
let mockEligibilityStatus = 2;
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: {
        checkTrialOrIntroductoryPriceEligibility: async (ids: string[]) => {
            const status = require('react-native').Platform.OS === 'android' ? 0 : mockEligibilityStatus;
            return Object.fromEntries(ids.map(id => [id, { status }]));
        },
    },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_UNKNOWN: 0, INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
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
import { isolateName } from '../lib/currencyBidi';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';

// A Play option: optional free and paid intro phases, then the base price.
// RevenueCat's purchasePackage buys the product's defaultOption on Android.
function playOption(full: { formatted: string; amountMicros: number }, phases: {
    free?: string;
    intro?: { formatted: string; amountMicros: number };
} = {}) {
    return {
        id: phases.free ? 'base:free-trial' : 'base',
        isBasePlan: !phases.free && !phases.intro,
        tags: [],
        freePhase: phases.free
            ? { billingPeriod: { iso8601: phases.free }, billingCycleCount: 1, price: { formatted: 'Free', amountMicros: 0 } }
            : null,
        introPhase: phases.intro ? { price: phases.intro } : null,
        fullPricePhase: { price: full },
    };
}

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
        defaultOption: playOption({ formatted: '£6.99', amountMicros: 6_990_000 }, { free: 'P7D' }),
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
        // Play writes a 7-day trial as P1W as often as P7D.
        defaultOption: playOption({ formatted: '£49.99', amountMicros: 49_990_000 }, { free: 'P1W' }),
    },
};

/** The yearly plan as Play lists it when this account's default option is `option`. */
function annualWithDefault(option: ReturnType<typeof playOption>) {
    return { ...annual, product: { ...annual.product, defaultOption: option } };
}

function setPlatform(os: 'ios' | 'android') {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

const realOS = Platform.OS;
afterAll(() => setPlatform(realOS as 'ios' | 'android'));

beforeEach(() => {
    jest.clearAllMocks();
    mockReferred = false;
    mockEligibilityStatus = 2;
    mockPlayStudentOption = () => null;
    mockStudentStatus.mockResolvedValue({ eligible: false, pricingEnabled: false });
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

describe('ProPaywallModal — the Play trial comes from the default option', () => {
    beforeEach(() => setPlatform('android'));

    it('reads the monthly trial from its P7D free phase', async () => {
        const { findByText, getByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        await findByText('Free for 7 days, then £49.99 a year.');
        fireEvent.press(getByText('Monthly'));
        expect(await findByText('Free for 7 days, then £6.99 a month.')).toBeTruthy();
        expect(getByText('Start 7-day free trial')).toBeTruthy();
        expect(getByText('£6.99 per month after 7-day free trial')).toBeTruthy();
    });

    it('shows the plain price when Play lists no trial for this account', async () => {
        // Someone who already had the trial: Play leaves the offer out, so the
        // default option is the base plan.
        mockGetCurrentOffering.mockResolvedValue({
            identifier: 'default',
            metadata: {},
            availablePackages: [monthly, annualWithDefault(playOption({ formatted: '£49.99', amountMicros: 49_990_000 }))],
        });
        const { findByText, getByText, queryAllByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        expect(await findByText('Subscribe for £49.99 a year')).toBeTruthy();
        expect(getByText('Renews every year until you cancel.')).toBeTruthy();
        expect(getByText('Cancel in Google Play at least 24 hours before it renews.')).toBeTruthy();
        expect(queryAllByText(/free trial/i)).toHaveLength(0);
    });

    it('never advertises a paid introductory phase as a free trial', async () => {
        mockGetCurrentOffering.mockResolvedValue({
            identifier: 'discount',
            metadata: {},
            availablePackages: [monthly, annualWithDefault(playOption(
                { formatted: '£49.99', amountMicros: 49_990_000 },
                { intro: { formatted: '£29.99', amountMicros: 29_990_000 } },
            ))],
        });
        const { findByText, queryAllByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        expect(await findByText('Subscribe for £49.99 a year')).toBeTruthy();
        expect(queryAllByText(/free trial/i)).toHaveLength(0);
        expect(queryAllByText(/^Free for/)).toHaveLength(0);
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
    // One discounted year on the annual base plan, then the base price. No
    // free phase of its own.
    const studentOption = {
        id: 'student-offer',
        isBasePlan: false,
        tags: ['student'],
        freePhase: null,
        introPhase: { price: { formatted: '£19.99', amountMicros: 19_990_000 } },
        fullPricePhase: { price: { formatted: '£49.99', amountMicros: 49_990_000 } },
    };

    beforeEach(() => {
        setPlatform('android');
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

    it("never shows the default option's free week, since the student offer is what gets bought", async () => {
        // The yearly default option carries a P1W trial (fixture), but the
        // button buys the student offer, which has no free phase.
        const { findByText, queryAllByText } = render(
            <ProPaywallModal visible onClose={() => {}} trigger="upgrade" />,
        );
        expect(await findByText('Get the Student Plan')).toBeTruthy();
        expect(queryAllByText(/free trial/i)).toHaveLength(0);
        expect(queryAllByText(/^Free for/)).toHaveLength(0);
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
        expect(await screen.findByText(translateUiString('Start for {price}').replace('{price}', price))).toBeTruthy();
        // Plan row: the intro price, labelled as the first month, then the renewal.
        expect(screen.getByText(price)).toBeTruthy();
        expect(screen.getByText(translateUiString('first month'))).toBeTruthy();
        expect(screen.getByText(translateUiString('Then {price} a month').replace('{price}', renewal))).toBeTruthy();
        // Terms line under the button and the subscription disclosure.
        expect(screen.getByText(translateUiString('{first} for the first month, then {price} a month.')
            .replace('{first}', price).replace('{price}', renewal))).toBeTruthy();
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
        expect(await screen.findByText('Subscribe for £6.99 a month')).toBeTruthy();
        expect(screen.getByText('£6.99 per month')).toBeTruthy();
        expect(screen.queryByText(/Start for/)).toBeNull();
        expect(screen.queryByText(/for the first month/)).toBeNull();
    });

    it('suppresses the paid first month for a referred iOS user, keeping the regular price disclosure', async () => {
        setPlatform('ios');
        mockReferred = true;
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [paidMonthly], metadata: {} });
        const screen = render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
        expect(await screen.findByText('Subscribe for £6.99 a month')).toBeTruthy();
        expect(screen.getByText('£6.99 per month')).toBeTruthy();
        expect(screen.queryByText(/Start for/)).toBeNull();
        expect(screen.queryByText(/for the first month/)).toBeNull();
    });

    it('still offers the paid first month to a non-referred iOS user', async () => {
        setPlatform('ios');
        mockReferred = false;
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [paidMonthly], metadata: {} });
        const screen = render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
        expect(await screen.findByText(translateUiString('Start for {price}').replace('{price}', isolateName('£3.99')))).toBeTruthy();
    });

    it('shows regular local pricing when that storefront has no intro', async () => {
        setPlatform('ios');
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', metadata: {}, availablePackages: [
            { ...monthly, product: { ...monthly.product, priceString: '€7.99', introPrice: null } },
        ] });
        const screen = render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
        expect(await screen.findByText('€7.99 per month')).toBeTruthy();
        expect(screen.queryByText(/Start for/)).toBeNull();
        expect(screen.queryByText(/for the first month/)).toBeNull();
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

    it('never puts the intro on the yearly plan, even when it also carries an intro price', async () => {
        setPlatform('ios');
        const paidAnnual = { ...annual, product: { ...annual.product,
            introPrice: { price: 9.99, priceString: '£9.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 } } };
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [paidAnnual], metadata: {} });
        const screen = render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
        expect(await screen.findByText('Subscribe for £49.99 a year')).toBeTruthy();
        expect(screen.queryByText(/Start for/)).toBeNull();
        expect(screen.queryByText(/for the first month/)).toBeNull();
    });
});
