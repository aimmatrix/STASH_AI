/**
 * E14: opening /access from Home's status banner.
 *
 * During the 25 Oct run, taps on the ending-soon banner's "Keep Pro" appeared to do nothing (twice) while "See my
 * recap" from the same banner, and "See how to keep Pro" inside the recap, opened their screens. This pins what the code
 * does, end to end, with the REAL banner and the REAL membership screen:
 *
 *   1. every Home entry (Keep Pro in both ending-soon looks, the expired button with the server enforcing or not, the
 *      active row) calls router.push once with '/access?source=home_banner';
 *   2. the membership screen mounted from that href, as an ending-soon, expired or active member, never hands off,
 *      dismisses itself or opens the paywall: it stays on screen, across the clock moving the phase on and across the
 *      account answer still loading;
 *   3. the hand-offs that DO exist (an account the pilot never had, one that has not started) are still detected by
 *      this harness, so (2) is not vacuous.
 *
 * The press and the screen's mount effects are therefore not the cause of a "dead" Keep Pro; see the report.
 */
// Europe/London: the grant ends on 6 Nov (GMT), and "today" / "tomorrow" are the viewer's local days.
process.env.TZ = 'Europe/London';

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockHref = '/access';
jest.mock('expo-router', () => ({
    router: {
        push: (...a: unknown[]) => { mockPush(...a); mockHref = String(a[0]); },
        replace: (...a: unknown[]) => mockReplace(...a),
    },
    // The screen reads its source from the href the banner pushed.
    useLocalSearchParams: () => Object.fromEntries(new URLSearchParams(mockHref.split('?')[1] ?? '')),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/navigation', () => ({ dismissModal: jest.fn(), safeGoBack: jest.fn() }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
const mockOpenPaywall = jest.fn();
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ refreshProStatus: jest.fn(), openPaywall: mockOpenPaywall }) }));
jest.mock('../components/onboarding/plan/ui/useIsRtl', () => ({ useIsRtl: () => false }));

const H = 3_600_000;
const END = Date.parse('2026-11-06T12:00:00Z');
type A = { phase: string; endsAt: number | null; now: number; enforcementEnabled: boolean; startPending?: boolean };
let mockA: A = { phase: 'ending_soon', endsAt: END, now: END - 60 * H, enforcementEnabled: true };
const mockAccessRefresh = jest.fn();
const mockOpenStart = jest.fn();
// Stable between renders for the same scenario, like the real context.
let mockAccessCache: { source: unknown; value: unknown } | null = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => {
        if (mockAccessCache?.source !== mockA) {
            const a = mockA;
            const grant = a.endsAt ? { id: 'g1', startedAt: a.endsAt - 336 * H, endsAt: a.endsAt } : null;
            const state = { grantHours: 336, enforcementEnabled: a.enforcementEnabled, experiment: null };
            const serverNow = () => a.now;
            mockAccessCache = {
                source: a,
                value: {
                    phase: a.phase, grant, state, serverNow, storeSubscribed: false, proUntil: null, startFailed: false,
                    startPending: a.startPending ?? false, openStart: (...x: unknown[]) => mockOpenStart(...x),
                    refresh: (...x: unknown[]) => mockAccessRefresh(...x),
                },
            };
        }
        return mockAccessCache.value;
    },
}));

const intro = { kind: 'intro', productId: 'p', firstPriceString: '£3.99', renewalPriceString: '£6.99', firstAmount: 3.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'A', armMismatch: false };
jest.mock('../hooks/useAccessOffer', () => ({
    useAccessOffer: () => ({ status: 'ready', terms: intro, reload: jest.fn() }),
    loadAccessOffer: async () => ({ status: 'ready', terms: intro, pkg: { id: 'pkg' } }),
}));
jest.mock('../lib/access/accessRecap', () => ({
    ...jest.requireActual('../lib/access/accessRecap'),
    loadAccessRecapFacts: async () => ({ manualExpenses: 20, scannedExpenses: 3, statementRows: 0, billsSetUp: 4, goalsCreated: 2, planSaved: true }),
}));
jest.mock('../lib/access/exportRecords', () => ({ exportTransactionsCsv: jest.fn(async () => 'shared') }));
jest.mock('../lib/subscription', () => ({
    purchasePackage: jest.fn(), restorePurchases: jest.fn(), ensureStashProSync: jest.fn(async () => ({ isPro: true })),
}));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));

import AccessScreen from '../app/access/index';
import { AccessStatusBanner } from '../components/access/AccessStatusBanner';
import { dismissModal } from '../lib/navigation';

const settle = async () => { await act(async () => {}); await act(async () => {}); };
const HOME_HREF = '/access?source=home_banner';

beforeEach(() => {
    jest.clearAllMocks();
    mockHref = '/access';
    mockA = { phase: 'ending_soon', endsAt: END, now: END - 60 * H, enforcementEnabled: true };
});

/** Nothing on the membership screen's way in may close it, replace it or send the person elsewhere. */
function expectNoHandoff() {
    expect(mockReplace).not.toHaveBeenCalled();
    expect(dismissModal).not.toHaveBeenCalled();
    expect(mockOpenPaywall).not.toHaveBeenCalled();
}

describe('the Home banner opens the membership screen', () => {
    it.each([
        ['ending soon, more than 24 h left (outlined Keep Pro)', { phase: 'ending_soon', now: END - 60 * H }, 'access-banner-keep'],
        ['ending soon, the last 24 h (filled Keep Pro)', { phase: 'ending_soon', now: END - 10 * H }, 'access-banner-keep'],
        ['expired, the server enforcing', { phase: 'expired', now: END + H }, 'access-banner-subscribe'],
        ['expired, enforcement off (the plain "Keep Pro")', { phase: 'expired', now: END + H, enforcementEnabled: false }, 'access-banner-subscribe'],
        ['active (the quiet row)', { phase: 'active', now: END - 200 * H }, 'access-banner-active'],
    ])('%s: one tap is one push to the home_banner source', async (_name, over, testID) => {
        mockA = { ...mockA, ...over };
        render(<AccessStatusBanner />);
        await settle();
        fireEvent.press(screen.getByTestId(testID));
        expect(mockPush).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith(HOME_HREF);
    });

    it('the recap link is a different push, and both can be used from the same banner', async () => {
        render(<AccessStatusBanner />);
        await settle();
        fireEvent.press(screen.getByTestId('access-banner-keep'));
        fireEvent.press(screen.getByTestId('access-banner-recap'));
        expect(mockPush.mock.calls).toEqual([[HOME_HREF], ['/access/recap']]);
    });
});

describe('the membership screen mounted from the Home banner stays open', () => {
    it.each([
        ['ending soon', { phase: 'ending_soon', now: END - 60 * H }, 'access-ending_soon'],
        ['ending soon, last 24 h', { phase: 'ending_soon', now: END - 10 * H }, 'access-ending_soon'],
        ['expired, enforcing', { phase: 'expired', now: END + H }, 'access-expired'],
        ['expired, enforcement off', { phase: 'expired', now: END + H, enforcementEnabled: false }, 'access-expired'],
        ['active', { phase: 'active', now: END - 200 * H }, 'access-active'],
    ])('%s', async (_name, over, root) => {
        mockA = { ...mockA, ...over };
        // The tap, then the screen it opens, with the source the tap carried.
        const banner = render(<AccessStatusBanner />);
        await settle();
        fireEvent.press(screen.getByTestId(over.phase === 'ending_soon' ? 'access-banner-keep' : over.phase === 'expired' ? 'access-banner-subscribe' : 'access-banner-active'));
        banner.unmount();
        render(<AccessScreen />);
        await settle();
        expect(screen.getByTestId(root)).toBeTruthy();
        expectNoHandoff();
        // And it is still there a moment later: no timer, retry or read closes it.
        await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
        expect(screen.getByTestId(root)).toBeTruthy();
        expectNoHandoff();
    });

    it('the clock moving the phase on while it is open (ending soon to expired) changes the screen, never closes it', async () => {
        mockA = { ...mockA, phase: 'ending_soon', now: END - H };
        mockHref = HOME_HREF;
        const ui = render(<AccessScreen />);
        await settle();
        expect(screen.getByTestId('access-ending_soon')).toBeTruthy();
        mockA = { ...mockA, phase: 'expired', now: END + H };
        ui.rerender(<AccessScreen />);
        await settle();
        expect(screen.getByTestId('access-expired')).toBeTruthy();
        expectNoHandoff();
    });

    it('while the answer is still being read it shows the spinner, and an ending-soon answer then replaces it in place', async () => {
        mockHref = HOME_HREF;
        mockA = { ...mockA, phase: 'loading', endsAt: null };
        const ui = render(<AccessScreen />);
        await settle();
        expect(screen.getByTestId('access-loading')).toBeTruthy();
        expectNoHandoff();
        mockA = { phase: 'ending_soon', endsAt: END, now: END - 60 * H, enforcementEnabled: true };
        ui.rerender(<AccessScreen />);
        await settle();
        expect(screen.getByTestId('access-ending_soon')).toBeTruthy();
        expectNoHandoff();
    });

    // The control: the harness does see the hand-offs the screen really has, so "no hand-off" above means something.
    it('the hand-offs that do exist are caught here: an account outside the pilot gets the paywall, one not started the start screen', async () => {
        mockHref = HOME_HREF;
        mockA = { ...mockA, phase: 'not_in_pilot', endsAt: null };
        const outside = render(<AccessScreen />);
        await settle();
        expect(dismissModal).toHaveBeenCalledTimes(1);
        expect(mockOpenPaywall).toHaveBeenCalledWith('home_banner');
        outside.unmount();
        jest.clearAllMocks();
        mockA = { ...mockA, phase: 'not_started', endsAt: null };
        render(<AccessScreen />);
        await settle();
        expect(mockReplace).toHaveBeenCalledWith('/access/start?source=home_banner');
    });
});
