/**
 * ProPaywallModal — the contract its fifteen call sites depend on.
 *
 * Two things are locked here. The presentation: hidden means nothing rendered,
 * and the paywall reaches the screen through components/ScreenOverlay, never a
 * transparent native modal — this is opened off async gate results (402, quota,
 * a value moment), so it can arrive while the screen is mid-transition or
 * coming back from background, which is precisely when a transparent native
 * modal is orphaned as an invisible tap-eating window. And the callbacks the
 * hosts wire to money: close backs out, a successful purchase and a successful
 * restore both report back and then close.
 *
 * Nothing below touches the entrance fade/spring — it is timing-driven and
 * asserting on it is how a suite starts flaking.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('expo-linear-gradient', () => {
    const { View } = require('react-native');
    return { LinearGradient: View };
});

// The overlay has its own suite; here it only has to be the thing used.
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
        visible ? <>{children}</> : null,
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: {},
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));

jest.mock('../lib/studentVerification', () => ({
    getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }),
}));

jest.mock('../lib/trialEligibility', () => ({
    eligibleTrialProducts: jest.fn().mockResolvedValue(new Set<string>()),
    freeTrialDays: () => null,
}));

const mockGetCurrentOffering = jest.fn();
const mockPurchasePackage = jest.fn();
const mockRestorePurchases = jest.fn();
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: (...args: unknown[]) => mockGetCurrentOffering(...args),
    isExpoGo: false,
    isFamilyPackage: (pkg: any) => String(pkg?.product?.identifier ?? '').toLowerCase().includes('family'),
    isLifetimePackage: (pkg: any) => String(pkg?.product?.identifier ?? '').toLowerCase().includes('lifetime'),
    purchasePackage: (...args: unknown[]) => mockPurchasePackage(...args),
    restorePurchases: (...args: unknown[]) => mockRestorePurchases(...args),
}));

jest.mock('../lib/analytics', () => ({
    Analytics: {
        paywallViewed: jest.fn(),
        subscriptionStarted: jest.fn(),
        freeTrialStarted: jest.fn(),
    },
}));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn() }));
jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn() }));

import { ProPaywallModal } from '../components/ProPaywallModal';

const HEADING = 'Know how many days your money lasts.';

const annual = {
    identifier: '$rc_annual',
    packageType: 'ANNUAL',
    product: {
        identifier: 'stash_ai_pro_annual',
        price: 49.99,
        priceString: '£49.99',
        currencyCode: 'GBP',
        subscriptionPeriod: 'P1Y',
        introPrice: null,
    },
};

type Overrides = Partial<{
    visible: boolean;
    onClose: () => void;
    onSubscribe: () => void;
}>;

async function renderPaywall(overrides: Overrides = {}) {
    const props = { visible: true, onClose: jest.fn(), onSubscribe: jest.fn(), ...overrides };
    const utils = render(<ProPaywallModal {...props} trigger="upgrade" />);
    // The offering resolves a tick after mount; flush it so the state it sets
    // does not land outside act().
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    return { ...utils, props };
}

describe('ProPaywallModal', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetCurrentOffering.mockResolvedValue({
            identifier: 'default',
            metadata: {},
            availablePackages: [annual],
        });
        mockPurchasePackage.mockResolvedValue({ success: true, isPro: true });
        mockRestorePurchases.mockResolvedValue({ isPro: true });
    });

    it('renders nothing while hidden', async () => {
        const { queryByText, queryByLabelText } = await renderPaywall({ visible: false });
        expect(queryByText(HEADING)).toBeNull();
        expect(queryByText('STASH PRO')).toBeNull();
        expect(queryByLabelText('Close paywall')).toBeNull();
    });

    it('shows the offer and the plan it loaded when visible', async () => {
        const { getByText } = await renderPaywall();
        expect(getByText('STASH PRO')).toBeTruthy();
        expect(getByText(HEADING)).toBeTruthy();
        await waitFor(() => expect(getByText('£49.99')).toBeTruthy());
        expect(getByText('Get Annual — Best Value')).toBeTruthy();
    });

    it('closes on the close button', async () => {
        const onClose = jest.fn();
        const { getByLabelText } = await renderPaywall({ onClose });
        fireEvent.press(getByLabelText('Close paywall'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('reports back and closes after a successful purchase', async () => {
        const onClose = jest.fn();
        const onSubscribe = jest.fn();
        const { getByText } = await renderPaywall({ onClose, onSubscribe });
        await waitFor(() => expect(getByText('£49.99')).toBeTruthy());

        await act(async () => { fireEvent.press(getByText('Get Annual — Best Value')); });

        await waitFor(() => expect(onSubscribe).toHaveBeenCalledTimes(1));
        expect(mockPurchasePackage).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('leaves the paywall open when the purchase is cancelled', async () => {
        mockPurchasePackage.mockResolvedValue({ userCancelled: true });
        const onClose = jest.fn();
        const onSubscribe = jest.fn();
        const { getByText } = await renderPaywall({ onClose, onSubscribe });
        await waitFor(() => expect(getByText('£49.99')).toBeTruthy());

        await act(async () => { fireEvent.press(getByText('Get Annual — Best Value')); });

        expect(onSubscribe).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(getByText(HEADING)).toBeTruthy();
    });

    it('reports back and closes when a restore finds Pro', async () => {
        const onClose = jest.fn();
        const onSubscribe = jest.fn();
        const { getByText } = await renderPaywall({ onClose, onSubscribe });

        await act(async () => { fireEvent.press(getByText('Restore Purchase')); });

        await waitFor(() => expect(onSubscribe).toHaveBeenCalledTimes(1));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('stays open when a restore finds nothing', async () => {
        mockRestorePurchases.mockResolvedValue({ isPro: false });
        const onClose = jest.fn();
        const onSubscribe = jest.fn();
        const { getByText } = await renderPaywall({ onClose, onSubscribe });

        await act(async () => { fireEvent.press(getByText('Restore Purchase')); });

        expect(onSubscribe).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    // Opened off a 402 / quota gate rather than a tap, so it can present onto a
    // screen that is still transitioning — the transparent-native-modal zombie.
    it('is presented through ScreenOverlay, never a transparent native modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'ProPaywallModal.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the close button.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});
