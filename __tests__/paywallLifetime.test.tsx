jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/upgrade' }));
jest.mock('../lib/studentVerification', () => ({ getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }) }));
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

// The Lifetime plan is a one-time non-consumable. This suite locks the three
// things a store reviewer and a buyer both care about: it is the preselected
// plan, its copy never implies a subscription, and the Apple 3.1.2 disclosure
// swaps the auto-renew paragraph for the one-time one.

jest.mock('expo-linear-gradient', () => {
    const { View } = require('react-native');
    return { LinearGradient: View };
});

jest.mock('lucide-react-native', () => {
    const { View } = require('react-native');
    return { Crown: View, X: View };
});

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let mockEligibilityStatus = 2;
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: async (ids: string[]) => Object.fromEntries(ids.map(id => [id, { status: mockEligibilityStatus }])) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    PACKAGE_TYPE: {
        MONTHLY: 'MONTHLY',
        ANNUAL: 'ANNUAL',
        LIFETIME: 'LIFETIME',
        CUSTOM: 'CUSTOM',
    },
}));

const mockGetCurrentOffering = jest.fn();
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: (...args: unknown[]) => mockGetCurrentOffering(...args),
    isExpoGo: false,
    isLifetimePackage: (pkg: any) =>
        String(pkg?.product?.identifier ?? '').toLowerCase().includes('lifetime') ||
        String(pkg?.identifier ?? '').toLowerCase().includes('lifetime'),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    // Google Play student pricing. Inert here: these suites render the iOS
    // catalogue, and ProPaywallModal calls both on every card.
    playStudentOption: () => null,
    studentOptionPriceString: () => null,
}));

jest.mock('../lib/analytics', () => ({
    Analytics: {
        paywallViewed: jest.fn(),
        subscriptionStarted: jest.fn(),
        freeTrialStarted: jest.fn(),
        purchasesRestored: jest.fn(),
    },
}));

jest.mock('../lib/notificationService', () => ({
    scheduleTrialEndingReminder: jest.fn(),
}));

jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn() }));
// The promo-end offer row has its own suite (promoOfferRow.test.tsx).
jest.mock('../components/PromoOfferRow', () => ({ PromoOfferRow: () => null }));

import { ProPaywallModal } from '../components/ProPaywallModal';
import { normalizeScreenPath } from '../lib/screenTimer';
import { Analytics } from '../lib/analytics';
import { purchasePackage, restorePurchases } from '../lib/subscription';
import { scheduleTrialEndingReminder } from '../lib/notificationService';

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

const lifetime = {
    identifier: '$rc_lifetime',
    packageType: 'LIFETIME',
    product: {
        identifier: 'stash_ai_pro_lifetime',
        price: 39.99,
        priceString: '£39.99',
        currencyCode: 'GBP',
        subscriptionPeriod: null,
        introPrice: null,
    },
};

function offering(metadata: Record<string, unknown> = {}) {
    return {
        identifier: 'default',
        metadata,
        availablePackages: [monthly, lifetime],
    };
}

function renderPaywall() {
    return render(<ProPaywallModal visible onClose={() => {}} trigger="upgrade" />);
}

describe('ProPaywallModal — Lifetime plan', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetCurrentOffering.mockResolvedValue(offering());
    });

    it('preselects Lifetime and reports it to analytics', async () => {
        renderPaywall();
        await waitFor(() => {
            expect(Analytics.paywallViewed).toHaveBeenCalledWith(
                expect.objectContaining({ default_package: 'lifetime' }),
            );
        });
    });

    it('prices the card as a one-off, never per month', async () => {
        const { findAllByText, findByText, queryByText } = renderPaywall();
        // Once on the card, once in the disclosure.
        expect(await findAllByText('£39.99 once')).toHaveLength(2);
        expect(await findByText('Pay once')).toBeTruthy();
        expect(await findByText('one-time')).toBeTruthy();
        // The bare price would read as a recurring amount next to "a month".
        expect(queryByText('£39.99')).toBeNull();
        expect(queryByText('a month')).toBeTruthy(); // the monthly row still says it
    });

    it('shows the payback line against the monthly price', async () => {
        const { findByText } = renderPaywall();
        // £39.99 one-off / £6.99 a month = 5.7 → 6 whole months.
        expect(await findByText('Pays for itself in 6 months')).toBeTruthy();
    });

    it('uses the one-time CTA with no trial copy', async () => {
        const { findByText, queryByText } = renderPaywall();
        expect(await findByText('Get Lifetime — Pay Once')).toBeTruthy();
        // A non-consumable has no introductory offer, so the CTA must never
        // become the trial button (the monthly card keeps its own trial line).
        expect(queryByText(/Start \d+-day free trial/i)).toBeNull();
        expect(queryByText(/^Subscribe for/)).toBeNull();
    });

    it('swaps the auto-renew disclosure for the one-time one', async () => {
        const { findByText, queryByText } = renderPaywall();
        expect(await findByText('Stash Pro — Lifetime (one-time purchase)')).toBeTruthy();
        expect(queryByText(/automatically renews/i)).toBeNull();
        expect(await findByText('One payment. Nothing renews.')).toBeTruthy();
        expect(queryByText(/^Cancel/)).toBeNull();
        expect(
            await findByText(/This is a one-time purchase, not a subscription/),
        ).toBeTruthy();
    });

    it('badges the founding price while the deadline is in the future', async () => {
        const future = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        mockGetCurrentOffering.mockResolvedValue(offering({ founding_ends_at: future.toISOString() }));
        const { findByText, queryByText } = renderPaywall();
        expect(await findByText('Founding price')).toBeTruthy();
        expect(queryByText('Pay once')).toBeNull();
        const label = future.toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
        expect(await findByText(`Founding price until ${label}`)).toBeTruthy();
    });

    it('ignores a founding deadline that has already passed', async () => {
        const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
        mockGetCurrentOffering.mockResolvedValue(offering({ founding_ends_at: past.toISOString() }));
        const { findByText, queryByText } = renderPaywall();
        expect(await findByText('Pay once')).toBeTruthy();
        expect(queryByText('Founding price')).toBeNull();
    });
});

test('a paid introductory discount is never advertised as a free trial', async () => {
    mockGetCurrentOffering.mockResolvedValue({ identifier: 'discount', availablePackages: [{
        ...monthly, product: { ...monthly.product, introPrice: { price: 1.99, periodNumberOfUnits: 1, periodUnit: 'MONTH' } },
    }], metadata: {} });
    const view = renderPaywall();
    await waitFor(() => expect(view.getByText('Subscribe for £6.99 a month')).toBeTruthy());
    expect(view.queryAllByText(/free trial/i)).toHaveLength(0);
    expect(view.queryAllByText(/^Free for/)).toHaveLength(0);
});


test('a previous trial user sees the normal monthly CTA and no trial promises', async () => {
    mockEligibilityStatus = 1;
    mockGetCurrentOffering.mockResolvedValue({ identifier: 'monthly', availablePackages: [monthly], metadata: {} });
    try {
        const view = renderPaywall();
        await waitFor(() => expect(view.getByText('Subscribe for £6.99 a month')).toBeTruthy());
        expect(view.getByText('Renews every month until you cancel.')).toBeTruthy();
        expect(view.queryAllByText(/free trial/i)).toHaveLength(0);
    } finally { mockEligibilityStatus = 2; }
});

test('a purchase that charged immediately does not emit trial analytics or schedule trial reminders', async () => {
    jest.clearAllMocks();
    mockEligibilityStatus = 2;
    mockGetCurrentOffering.mockResolvedValue({ identifier: 'monthly', availablePackages: [monthly], metadata: {} });
    jest.mocked(purchasePackage).mockResolvedValue({ success: true, isPro: true, isTrial: false });
    const view = renderPaywall();
    await waitFor(() => expect(view.getByText('Start 7-day free trial')).toBeTruthy());
    fireEvent.press(view.getByText('Start 7-day free trial'));
    await waitFor(() => expect(Analytics.subscriptionStarted).toHaveBeenCalled());
    expect(Analytics.freeTrialStarted).not.toHaveBeenCalled();
    expect(scheduleTrialEndingReminder).not.toHaveBeenCalled();
});

describe('subscription_started reports the first charge', () => {
    const paidIntroMonthly = {
        ...monthly,
        product: {
            ...monthly.product,
            introPrice: { price: 3.99, priceString: '£3.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 },
        },
    };

    beforeEach(() => {
        jest.clearAllMocks();
        mockEligibilityStatus = 2;
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'monthly', availablePackages: [paidIntroMonthly], metadata: {} });
    });

    it('logs the £3.99 intro price, not the regular £6.99, when the store started it on the paid first month', async () => {
        jest.mocked(purchasePackage).mockResolvedValue({ success: true, isPro: true, isTrial: false, isPaidIntro: true });
        const view = renderPaywall();
        const cta = await view.findByText(/^Start for/);
        fireEvent.press(cta);
        await waitFor(() => expect(Analytics.subscriptionStarted).toHaveBeenCalled());
        expect(Analytics.subscriptionStarted).toHaveBeenCalledWith(expect.objectContaining({
            product_id: 'stash_ai_pro_monthly',
            price: 3.99,
            paid_intro: true,
        }));
    });

    it('logs the regular price when the store did not start it on the paid intro', async () => {
        jest.mocked(purchasePackage).mockResolvedValue({ success: true, isPro: true, isTrial: false, isPaidIntro: false });
        const view = renderPaywall();
        fireEvent.press(await view.findByText(/^Start for/));
        await waitFor(() => expect(Analytics.subscriptionStarted).toHaveBeenCalled());
        expect(Analytics.subscriptionStarted).toHaveBeenCalledWith(expect.objectContaining({ price: 6.99, paid_intro: false }));
    });

    it('logs the regular price when the result says nothing about an intro', async () => {
        jest.mocked(purchasePackage).mockResolvedValue({ success: true, isPro: true, isTrial: false });
        const view = renderPaywall();
        fireEvent.press(await view.findByText(/^Start for/));
        await waitFor(() => expect(Analytics.subscriptionStarted).toHaveBeenCalled());
        expect(Analytics.subscriptionStarted).toHaveBeenCalledWith(expect.objectContaining({ price: 6.99, paid_intro: false }));
    });
});

test('prices that never load say so, and the one button retries', async () => {
    jest.clearAllMocks();
    mockGetCurrentOffering.mockResolvedValue(null);
    const view = renderPaywall();
    await waitFor(() => expect(view.getByText("Couldn't load prices.")).toBeTruthy());
    expect(view.queryByText(/^Free for|^Renews/)).toBeNull();
    mockGetCurrentOffering.mockResolvedValue({ identifier: 'monthly', availablePackages: [monthly], metadata: {} });
    fireEvent.press(view.getByText('Try again'));
    await waitFor(() => expect(view.getByText('£6.99')).toBeTruthy());
    expect(view.queryByText("Couldn't load prices.")).toBeNull();
    expect(purchasePackage).not.toHaveBeenCalled();
});

describe('student pricing gate', () => {
    const studentMonthly = { ...monthly, identifier: 'student_monthly', product: { ...monthly.product, identifier: 'stash_student_monthly', price: 3.49, priceString: '£3.49', introPrice: null } };
    const studentAnnual = { ...studentMonthly, identifier: 'student_annual', packageType: 'ANNUAL', product: { ...studentMonthly.product, identifier: 'stash_student_annual', subscriptionPeriod: 'P1Y', price: 24.99, priceString: '£24.99' } };
    const status = require('../lib/studentVerification').getStudentStatus as jest.Mock;
    beforeEach(() => {
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [monthly, studentMonthly, studentAnnual], metadata: {} });
    });
    it('hides student products when the email is not verified', async () => {
        status.mockResolvedValue({ eligible: false, pricingEnabled: true });
        const ui = renderPaywall();
        await waitFor(() => expect(ui.getByText('£6.99')).toBeTruthy());
        expect(ui.queryByText('£3.49')).toBeNull();
        expect(ui.queryByText('£24.99')).toBeNull();
    });
    it('keeps pricing off until the billing setup is activated, even for a verified email', async () => {
        status.mockResolvedValue({ eligible: true, pricingEnabled: false });
        const ui = renderPaywall();
        await waitFor(() => expect(ui.getByText('£6.99')).toBeTruthy());
        expect(ui.queryByText('£3.49')).toBeNull();
    });
    it('shows both monthly and annual offers after verification and activation', async () => {
        status.mockResolvedValue({ eligible: true, pricingEnabled: true });
        const ui = renderPaywall();
        await waitFor(() => expect(ui.getByText('£3.49')).toBeTruthy());
        expect(ui.getByText('£24.99')).toBeTruthy();
    });
});

// ─── route pattern (privacy-safe pathname on paywall_viewed) ────────────────
// 491 of 509 paywall_viewed events since April carried no `trigger` because
// most screen-level <ProPaywallModal> mounts pass none — the pathname under the
// modal is the one reliable "where" for those. Analytics schema 2 replaced the
// old `route` prop (it passed `/join/CODE` through) with `route_pattern`, built
// by the same normaliser as screen tracking, so ids and invite codes never ship.
describe('route_pattern uses the screen normaliser', () => {
    it('passes a plain static pathname through unchanged', () => {
        expect(normalizeScreenPath('/goals')).toBe('/goals');
        expect(normalizeScreenPath('/shopping-lists')).toBe('/shopping-lists');
    });

    it('replaces a UUID segment with :id', () => {
        expect(normalizeScreenPath('/goals/3f2504e0-4f89-11d3-9a0c-0305e82c3301')).toBe('/goals/:id');
    });

    it('replaces a purely numeric segment with :id', () => {
        expect(normalizeScreenPath('/shopping-lists/482')).toBe('/shopping-lists/:id');
    });

    it('replaces every dynamic segment when there are several', () => {
        expect(normalizeScreenPath('/assistant/42/message/7')).toBe('/assistant/:id/message/:id');
    });

    it('leaves a non-id route word untouched', () => {
        expect(normalizeScreenPath('/student-verification')).toBe('/student-verification');
    });

    it('masks an invite code the old helper passed through', () => {
        expect(normalizeScreenPath('/join/AB12CD')).toBe('/join/:code');
    });
});

describe('paywall_viewed carries the route pattern', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetCurrentOffering.mockResolvedValue(offering());
    });

    it('stamps the current pathname as `route_pattern` alongside `trigger`', async () => {
        renderPaywall();
        await waitFor(() => {
            expect(Analytics.paywallViewed).toHaveBeenCalledWith(
                expect.objectContaining({ trigger: 'upgrade', route_pattern: '/upgrade' }),
            );
        });
        const props = jest.mocked(Analytics.paywallViewed).mock.calls[0][0] as Record<string, unknown>;
        expect(props).not.toHaveProperty('route');
    });
});

// ─── Restore Purchases analytics (surface: 'paywall') ────────────────────────
// Restore Purchases used to fire no analytics at all from any surface. This
// pins the paywall's own Restore link (handleManageSubscription).
describe('Restore Purchases analytics', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetCurrentOffering.mockResolvedValue(offering());
    });

    it.each([
        { resolved: { success: true, isPro: true }, expected: 'restored' },
        { resolved: { success: true, isPro: false }, expected: 'nothing_to_restore' },
        { resolved: { success: false, isPro: false, error: 'boom' }, expected: 'error' },
    ])('fires purchases_restored(surface: paywall, result: $expected) exactly once per tap', async ({ resolved, expected }) => {
        jest.mocked(restorePurchases).mockResolvedValueOnce(resolved as any);
        const { findByText } = renderPaywall();
        await waitFor(() => expect(Analytics.paywallViewed).toHaveBeenCalled());
        fireEvent.press(await findByText('Restore purchase'));
        await waitFor(() => {
            expect(Analytics.purchasesRestored).toHaveBeenCalledWith({ surface: 'paywall', result: expected });
        });
        expect(Analytics.purchasesRestored).toHaveBeenCalledTimes(1);
    });
});

// ── Q4 lineup (2026-09-28): monthly + yearly (+ student). The yearly plan is
// the default and its button must lead with the free trial, like monthly.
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

describe('ProPaywallModal — monthly + yearly lineup', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockEligibilityStatus = 2;
    });

    it('preselects yearly and offers its free trial on the main button', async () => {
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [monthly, annual], metadata: {} });
        const view = renderPaywall();
        await waitFor(() => expect(Analytics.paywallViewed).toHaveBeenCalledWith(
            expect.objectContaining({ default_package: 'annual' }),
        ));
        await waitFor(() => expect(view.getByText('Start 7-day free trial')).toBeTruthy());
        expect(view.queryByText(/^Subscribe for/)).toBeNull();
    });

    it('keeps the plain yearly button for someone who already used a trial', async () => {
        mockEligibilityStatus = 1;
        try {
            mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [monthly, annual], metadata: {} });
            const view = renderPaywall();
            await waitFor(() => expect(view.getByText(/^Subscribe for .+ a year$/)).toBeTruthy());
            expect(view.getByText('Renews every year until you cancel.')).toBeTruthy();
            expect(view.queryAllByText(/Start \d+-day free trial/i)).toHaveLength(0);
        } finally { mockEligibilityStatus = 2; }
    });

    it('the monthly-only test arm defaults to monthly', async () => {
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'monthly_only', availablePackages: [monthly], metadata: {} });
        const view = renderPaywall();
        await waitFor(() => expect(Analytics.paywallViewed).toHaveBeenCalledWith(
            expect.objectContaining({ default_package: 'monthly' }),
        ));
        await waitFor(() => expect(view.getByText('Start 7-day free trial')).toBeTruthy());
        expect(view.getByText('Free for 7 days, then £6.99 a month.')).toBeTruthy();
    });
});

it('new non-referred iOS monthly purchase shows the paid intro while a real annual trial remains available', async () => {
    mockEligibilityStatus = 2;
    const paid = { ...monthly, product: { ...monthly.product, introPrice: { price: 3.99, priceString: '£3.99', periodUnit: 'MONTH', periodNumberOfUnits: 1, cycles: 1 } } };
    mockGetCurrentOffering.mockResolvedValue({ identifier: 'monthly_only', availablePackages: [paid] });
    const view = renderPaywall();
    await waitFor(() => expect(view.getByText(/Start for .*£3.99/)).toBeTruthy());
    expect(view.queryAllByText(/free trial|free week|7 days/i)).toHaveLength(0);
    view.unmount();
    mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', availablePackages: [{ ...monthly, identifier: '$rc_annual', packageType: 'ANNUAL', product: { ...monthly.product, identifier: 'yearly', subscriptionPeriod: 'P1Y' } }, paid] });
    const yearly = renderPaywall();
    await waitFor(() => expect(yearly.getByText('Start 7-day free trial')).toBeTruthy());
});
