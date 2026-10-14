jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/upgrade' }));
jest.mock('../lib/studentVerification', () => ({ getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }) }));
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('lucide-react-native', () => {
    const { View } = require('react-native');
    return { Check: View, ChevronRight: View, WifiOff: View, X: View };
});
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: async () => ({}) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));

const mockGetCurrentOffering = jest.fn();
const mockPurchase = jest.fn();
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: (...a: unknown[]) => mockGetCurrentOffering(...a),
    isExpoGo: false,
    isLifetimePackage: () => false,
    purchasePackage: (...a: unknown[]) => mockPurchase(...a),
    restorePurchases: jest.fn(),
    playStudentOption: () => null,
    studentOptionPriceString: () => null,
    FREE_LIMITS: { pots: 3, goals: 3, atlasMessages: 5 },
}));
jest.mock('../lib/analytics', () => ({
    Analytics: { paywallViewed: jest.fn(), subscriptionStarted: jest.fn(), freeTrialStarted: jest.fn(), purchasesRestored: jest.fn() },
}));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn() }));
jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn() }));
jest.mock('../components/PromoOfferRow', () => ({ PromoOfferRow: () => null }));

import { Alert } from 'react-native';

jest.setTimeout(30000);
import { ProPaywallModal } from '../components/ProPaywallModal';

const monthly = {
    identifier: '$rc_monthly',
    packageType: 'MONTHLY',
    product: { identifier: 'm', price: 6.99, priceString: '£6.99', currencyCode: 'GBP', subscriptionPeriod: 'P1M', introPrice: null },
};

async function open(trigger: string) {
    const ui = render(<ProPaywallModal visible onClose={() => {}} trigger={trigger} />);
    await act(async () => { await Promise.resolve(); });
    return ui;
}

describe('ProPaywallModal reasons', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', metadata: {}, availablePackages: [monthly] });
    });

    it('a pot-limit gate says why, drops the example and lists its own lines', async () => {
        const ui = await open('pot_limit');
        expect(ui.getByText('Free accounts can have up to 3 pots.')).toBeTruthy();
        expect(ui.queryByText('Days of money left')).toBeNull();
        expect(ui.queryByText('Know how many days your money lasts.')).toBeNull();
        expect(ui.getByText('Add as many pots as you need')).toBeTruthy();
        expect(ui.queryByText('Atlas, your AI money coach, with no daily chat limit')).toBeNull();
    });

    it('a generic trigger keeps the example and shows the generic lines', async () => {
        const ui = await open('upgrade');
        expect(ui.getByText('Know how many days your money lasts.')).toBeTruthy();
        expect(ui.getByText('Days of money left')).toBeTruthy();
        expect(ui.getByText('Atlas, your AI money coach, with no daily chat limit')).toBeTruthy();
        expect(ui.getByText('The full breakdown of your statement score, with a fix for each issue')).toBeTruthy();
        expect(ui.queryByText('Ask Atlas anything, as often as you like')).toBeNull();
    });

    it('two synchronous presses of the purchase button buy once', async () => {
        let release: (v: unknown) => void = () => {};
        mockPurchase.mockReturnValue(new Promise(r => { release = r; }));
        const ui = await open('upgrade');
        const btn = await waitFor(() => ui.getByText('Subscribe for £6.99 a month'));
        await act(async () => {
            fireEvent.press(btn);
            fireEvent.press(btn);
        });
        expect(mockPurchase).toHaveBeenCalledTimes(1);
        await act(async () => { release({ success: false, isPro: false, userCancelled: true }); });
    });

    it('a pending purchase is neither "Purchase failed" nor a success', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        mockPurchase.mockResolvedValue({ success: false, isPro: false, error: 'Payment is pending', errorCode: 'store_pending' });
        const ui = await open('upgrade');
        const btn = await waitFor(() => ui.getByText('Subscribe for £6.99 a month'));
        await act(async () => { fireEvent.press(btn); });
        await waitFor(() => expect(alert).toHaveBeenCalled());
        expect(alert.mock.calls[0][0]).toBe('Purchase pending');
        alert.mockRestore();
    });
});
