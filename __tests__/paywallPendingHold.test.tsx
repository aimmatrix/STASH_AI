/**
 * __tests__/paywallPendingHold.test.tsx
 *
 * F15: while the free-Pro answer is not final (the first read is running, or a "not decided yet" answer
 * is being asked again) the account reads as outside the pilot, so a Pro door used to open the legacy
 * PRICED paywall for someone who was about to be offered 14 days free. Every opener renders
 * components/ProPaywallModal, so that is where the door waits: it renders nothing, asks the gate registry to
 * settle (a re-read, at most four seconds), then opens the pilot's start / membership screen if the account is
 * in the pilot and this paywall if it is not. The registry's own behaviour (the re-read, the 4 s cap, which
 * phase goes where) is tested against the real provider in accessProvider.test.tsx.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/upgrade' }));
jest.mock('../lib/studentVerification', () => ({ getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }) }));
jest.mock('lucide-react-native', () => {
    const { View } = require('react-native');
    return { Check: View, ChevronRight: View, WifiOff: View, X: View };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: async () => ({}) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));
const mockGetCurrentOffering = jest.fn();
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: (...a: unknown[]) => mockGetCurrentOffering(...a),
    isExpoGo: false,
    isLifetimePackage: () => false,
    purchasePackage: jest.fn(),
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

import { ProPaywallModal } from '../components/ProPaywallModal';
import { setAccessGateRegistry } from '../lib/access/accessGateRegistry';

jest.setTimeout(30000);

const monthly = {
    identifier: '$rc_monthly',
    packageType: 'MONTHLY',
    product: { identifier: 'm', price: 6.99, priceString: '£6.99', currencyCode: 'GBP', subscriptionPeriod: 'P1M', introPrice: null },
};
const PAYWALL_TEXT = 'Know how many days your money lasts.';

const deferred = <T,>() => {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>(r => { resolve = r; });
    return { promise, resolve };
};
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

let pending = false;
let settle: ReturnType<typeof deferred<boolean>>;
const openFor = jest.fn();
const settleCalls = jest.fn();

beforeEach(() => {
    jest.clearAllMocks();
    mockGetCurrentOffering.mockResolvedValue({ identifier: 'default', metadata: {}, availablePackages: [monthly] });
    pending = true;
    settle = deferred<boolean>();
    setAccessGateRegistry({
        door: () => 'allow',
        redirectsPaywall: () => false, // legacy rules while the answer is pending: the phase reads "not in the pilot"
        openFor: (t: string) => openFor(t),
        pending: () => pending,
        settle: () => { settleCalls(); return settle.promise; },
    });
});
afterEach(() => setAccessGateRegistry(null));

describe('a Pro door in the pending window', () => {
    it('shows nothing while it waits, then opens the START screen if the account turns out to be in the pilot', async () => {
        const onClose = jest.fn();
        const ui = render(<ProPaywallModal visible onClose={onClose} trigger="upgrade" />);
        await flush();
        expect(settleCalls).toHaveBeenCalledTimes(1);
        // No price, no paywall, nothing to tap while the answer is pending.
        expect(ui.queryByText(PAYWALL_TEXT)).toBeNull();
        expect(ui.toJSON()).toBeNull();
        expect(openFor).not.toHaveBeenCalled();

        pending = false;
        await act(async () => { settle.resolve(true); });
        expect(openFor).toHaveBeenCalledTimes(1);
        expect(openFor).toHaveBeenCalledWith('upgrade');
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(ui.queryByText(PAYWALL_TEXT)).toBeNull();
    });

    it('shows the legacy paywall once the answer is "not in the pilot"', async () => {
        const onClose = jest.fn();
        const ui = render(<ProPaywallModal visible onClose={onClose} trigger="upgrade" />);
        await flush();
        expect(ui.queryByText(PAYWALL_TEXT)).toBeNull();
        pending = false;
        await act(async () => { settle.resolve(false); });
        await flush();
        expect(ui.getByText(PAYWALL_TEXT)).toBeTruthy();
        expect(openFor).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        // A later re-render does not hold it again.
        ui.rerender(<ProPaywallModal visible onClose={onClose} trigger="upgrade" />);
        await flush();
        expect(ui.getByText(PAYWALL_TEXT)).toBeTruthy();
    });

    it('asks only once per opening', async () => {
        const ui = render(<ProPaywallModal visible onClose={jest.fn()} trigger="upgrade" />);
        await flush();
        ui.rerender(<ProPaywallModal visible onClose={jest.fn()} trigger="upgrade" />);
        await flush();
        expect(settleCalls).toHaveBeenCalledTimes(1);
    });

    it('closed while waiting: the late answer opens nothing', async () => {
        const onClose = jest.fn();
        const ui = render(<ProPaywallModal visible onClose={onClose} trigger="upgrade" />);
        await flush();
        ui.rerender(<ProPaywallModal visible={false} onClose={onClose} trigger="upgrade" />);
        await flush();
        await act(async () => { settle.resolve(true); });
        expect(openFor).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('a second opening waits again if the answer is still pending', async () => {
        const first = render(<ProPaywallModal visible onClose={jest.fn()} trigger="upgrade" />);
        await flush();
        pending = false;
        await act(async () => { settle.resolve(false); });
        await flush();
        expect(first.getByText(PAYWALL_TEXT)).toBeTruthy();
        first.rerender(<ProPaywallModal visible={false} onClose={jest.fn()} trigger="upgrade" />);
        await flush();
        pending = true;
        settle = deferred<boolean>();
        first.rerender(<ProPaywallModal visible onClose={jest.fn()} trigger="upgrade" />);
        await flush();
        expect(first.queryByText(PAYWALL_TEXT)).toBeNull();
        expect(settleCalls).toHaveBeenCalledTimes(2);
    });
});

describe('when nothing is pending the paywall is exactly as before', () => {
    it('opens at once and never asks the registry to settle', async () => {
        pending = false;
        const ui = render(<ProPaywallModal visible onClose={jest.fn()} trigger="upgrade" />);
        await flush();
        expect(ui.getByText(PAYWALL_TEXT)).toBeTruthy();
        expect(settleCalls).not.toHaveBeenCalled();
    });

    it('the pilot off (nothing registered): the paywall opens at once', async () => {
        setAccessGateRegistry(null);
        const ui = render(<ProPaywallModal visible onClose={jest.fn()} trigger="upgrade" />);
        await flush();
        expect(ui.getByText(PAYWALL_TEXT)).toBeTruthy();
    });

    it('a pilot member is still redirected at once, with no waiting', async () => {
        const onClose = jest.fn();
        setAccessGateRegistry({
            door: () => 'allow', redirectsPaywall: () => true, openFor: (t: string) => openFor(t), pending: () => false, settle: () => settle.promise,
        });
        const ui = render(<ProPaywallModal visible onClose={onClose} trigger="upgrade" />);
        await flush();
        expect(openFor).toHaveBeenCalledWith('upgrade');
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(ui.queryByText(PAYWALL_TEXT)).toBeNull();
    });
});
