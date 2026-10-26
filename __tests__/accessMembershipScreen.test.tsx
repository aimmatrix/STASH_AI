/**
 * __tests__/accessMembershipScreen.test.tsx
 *
 * The membership and expiry screen (app/access/index.tsx; P6, design benchmark
 * 25 Oct 2026):
 *   - expired: the state first, what the person built (stat tiles), what stays
 *     free and what needs Pro, the price, ONE green button;
 *   - compliance on the purchase path: the terms sentence (both prices, renewal,
 *     how to cancel) directly above a neutral button, working Terms of Use and
 *     Privacy Policy links under it;
 *   - "Manage billing" only when a store subscription exists, and then as the one quiet
 *     row (no filled button: F10); a gift or creator window says "You have Stash Pro
 *     until <date>." and never claims a store bills it (F11);
 *   - fair use sits under Details; the price waits for the last 3 days unless the
 *     person asks for it;
 *   - in the last 3 days "Keep Pro" is the screen's one primary (green) button (F16);
 *   - in the pending window (the free-Pro answer is not final) the screen waits for it
 *     (at most 4 s) before it hands a Pro door to the priced paywall (F15);
 *   - the rows mirror in right-to-left languages (F18).
 */
import React from 'react';
import { Linking, useWindowDimensions } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
    router: { push: (...a: unknown[]) => mockPush(...a), replace: (...a: unknown[]) => mockReplace(...a) },
    useLocalSearchParams: () => ({ source: 'home_banner' }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/navigation', () => ({ dismissModal: jest.fn(), safeGoBack: jest.fn() }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
const mockRefreshPro = jest.fn();
const mockOpenPaywall = jest.fn();
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ refreshProStatus: mockRefreshPro, openPaywall: mockOpenPaywall }) }));

const H = 3_600_000;
const mockNow = Date.parse('2026-11-06T13:00:00Z');
const END = Date.parse('2026-11-06T12:00:00Z');
let mockA: {
    phase: string; endsAt: number | null; now: number; enforcementEnabled: boolean; storeSubscribed: boolean;
    startPending?: boolean; proUntil?: number | null;
} = {
    phase: 'expired', endsAt: END, now: mockNow, enforcementEnabled: true, storeSubscribed: false,
};
let mockRtl = false;
jest.mock('../components/onboarding/plan/ui/useIsRtl', () => ({ useIsRtl: () => mockRtl }));
const mockAccessRefresh = jest.fn();
// Stable between renders for the same scenario, like the real context (a new grant object or
// clock function each render would re-run the recap effect forever).
let mockAccessCache: { source: unknown; value: unknown } | null = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => {
        if (mockAccessCache?.source !== mockA) {
            const a = mockA;
            const grant = a.endsAt ? { id: 'g1', startedAt: a.endsAt - 336 * 3_600_000, endsAt: a.endsAt } : null;
            const state = { enforcementEnabled: a.enforcementEnabled, experiment: null };
            const serverNow = () => a.now;
            mockAccessCache = {
                source: a,
                value: {
                    phase: a.phase, grant, state, storeSubscribed: a.storeSubscribed, serverNow,
                    startPending: a.startPending ?? false, proUntil: a.proUntil ?? null,
                    refresh: (...args: unknown[]) => mockAccessRefresh(...args),
                },
            };
        }
        return mockAccessCache.value;
    },
}));

const intro = { kind: 'intro', productId: 'p', firstPriceString: '£3.99', renewalPriceString: '£6.99', firstAmount: 3.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'A', armMismatch: false };
let mockOffer: { status: string; terms?: unknown; reload?: () => void } = { status: 'ready', terms: intro, reload: jest.fn() };
const mockLoadOffer = jest.fn();
jest.mock('../hooks/useAccessOffer', () => ({
    useAccessOffer: () => mockOffer,
    loadAccessOffer: (...a: unknown[]) => mockLoadOffer(...a),
}));

let mockFacts = { manualExpenses: 20, scannedExpenses: 3, statementRows: 0, billsSetUp: 4, goalsCreated: 2, planSaved: true };
jest.mock('../lib/access/accessRecap', () => ({
    ...jest.requireActual('../lib/access/accessRecap'),
    loadAccessRecapFacts: async () => mockFacts,
}));
jest.mock('../lib/access/exportRecords', () => ({ exportTransactionsCsv: jest.fn(async () => 'shared') }));
const mockPurchase = jest.fn();
jest.mock('../lib/subscription', () => ({
    purchasePackage: (...a: unknown[]) => mockPurchase(...a),
    restorePurchases: jest.fn(async () => ({ success: true, isPro: false })),
    ensureStashProSync: jest.fn(async () => ({ isPro: true })),
}));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));

import AccessScreen from '../app/access/index';
import { accent } from '../constants/designTokens';
import { PAYWALL_PENDING_WAIT_MS } from '../lib/access/accessGateRegistry';
import { dismissModal } from '../lib/navigation';

const flat = (el: { props: { style?: unknown } }) => Object.assign({}, ...[el.props.style].flat(Infinity).filter(Boolean));
const ready = async () => { await act(async () => {}); await act(async () => {}); };

let openUrl: jest.SpyInstance;
beforeEach(() => {
    jest.clearAllMocks();
    mockRtl = false;
    mockA = { phase: 'expired', endsAt: END, now: mockNow, enforcementEnabled: true, storeSubscribed: false };
    mockOffer = { status: 'ready', terms: intro, reload: jest.fn() };
    mockFacts = { manualExpenses: 20, scannedExpenses: 3, statementRows: 0, billsSetUp: 4, goalsCreated: 2, planSaved: true };
    mockLoadOffer.mockResolvedValue({ status: 'ready', terms: intro, pkg: { id: 'pkg' } });
    openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
});
afterEach(() => openUrl.mockRestore());

describe('P6 the expired screen', () => {
    it('leads with the state, then what the person built as stat tiles (expenses, bills, goals)', async () => {
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Your free Pro has ended')).toBeTruthy();
        expect(screen.getByText('No payment was taken. Your records are still here.')).toBeTruthy();
        expect(screen.getByText('What you built')).toBeTruthy();
        const tile = (key: string) => screen.getByTestId(`access-stat-${key}`);
        expect(tile('expenses').props.accessibilityLabel).toBe('23 Expenses saved');
        expect(tile('bills').props.accessibilityLabel).toBe('4 Bills set up');
        expect(tile('goals').props.accessibilityLabel).toBe('2 Goals started');
        // Each tile is the money figure in the money face, 28/34.
        expect(flat(screen.getByText('23'))).toMatchObject({ fontSize: 28, lineHeight: 34 });
    });

    it('a tile with nothing behind it is left out; with nothing countable the sentences are the fallback', async () => {
        mockFacts = { ...mockFacts, manualExpenses: 0, scannedExpenses: 0, goalsCreated: 0 };
        const first = render(<AccessScreen />);
        await ready();
        expect(screen.queryByTestId('access-stat-expenses')).toBeNull();
        expect(screen.queryByTestId('access-stat-goals')).toBeNull();
        expect(screen.getByTestId('access-stat-bills')).toBeTruthy();
        first.unmount();
        mockFacts = { manualExpenses: 0, scannedExpenses: 0, statementRows: 0, billsSetUp: 0, goalsCreated: 0, planSaved: true };
        render(<AccessScreen />);
        await ready();
        expect(screen.queryByTestId('access-stat-bills')).toBeNull();
        expect(screen.getByText('You made your spending plan.')).toBeTruthy();
    });

    it('stacks the tiles in a column at large text sizes', async () => {
        const spy = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1.6 });
        render(<AccessScreen />);
        await ready();
        expect(flat(screen.getByTestId('access-stat-bills')).flex).toBe(0);
        spy.mockRestore();
    });

    it('says what stays free and what needs Stash Pro, only while the server enforces', async () => {
        const first = render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Always free')).toBeTruthy();
        for (const row of ['See your records', 'Export them', 'Account and billing', 'Add expenses and scans', 'Atlas and Solon', 'New plans, bills and goals']) {
            expect(screen.getByText(row)).toBeTruthy();
        }
        expect(screen.getByText('Needs Stash Pro')).toBeTruthy();
        first.unmount();
        mockA = { ...mockA, enforcementEnabled: false };
        render(<AccessScreen />);
        await ready();
        expect(screen.queryByTestId('access-lists')).toBeNull();
    });

    it('one neutral button: "Subscribe", with the whole terms directly above it and the legal links under it', async () => {
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Subscribe')).toBeTruthy();
        expect(screen.queryByText(/Subscribe —|Subscribe for/)).toBeNull();
        expect(screen.getByTestId('access-terms-line').props.children)
            .toBe('£3.99 for your first month, then £6.99 a month. Renews monthly until you cancel. Billed by Apple. Cancel any time in your store settings.');
        // Equal weight: the terms sentence is one run of text; the price block draws both prices the same.
        expect(screen.getByTestId('access-price-block').props.accessibilityLabel).toMatch(/^£3\.99 for your first month, then £6\.99 a month/);
        fireEvent.press(screen.getByTestId('access-link-terms'));
        fireEvent.press(screen.getByTestId('access-link-privacy'));
        expect(openUrl).toHaveBeenNthCalledWith(1, 'https://stashai.co.uk/terms');
        expect(openUrl).toHaveBeenNthCalledWith(2, 'https://stashai.co.uk/privacy');
    });

    it('offers Restore first and no "Manage billing" (nothing to manage), then records, export, account', async () => {
        render(<AccessScreen />);
        await ready();
        expect(screen.queryByText('Manage billing')).toBeNull();
        expect(screen.getByTestId('access-link-restore')).toBeTruthy();
        for (const id of ['access-link-records', 'access-link-export', 'access-link-account']) expect(screen.getByTestId(id)).toBeTruthy();
        // Quiet 48px rows, not buttons.
        expect(flat(screen.getByTestId('access-link-records')).minHeight).toBe(48);
        expect(screen.queryByText('Details')).toBeNull();
    });

    it('a store price that cannot load never leaves a blank: the honest line and a retry; the button waits', async () => {
        mockOffer = { status: 'unavailable', reload: jest.fn() };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText("The price couldn't load from your store. Nothing is charged until you see it and choose.")).toBeTruthy();
        expect(screen.queryByTestId('access-terms-line')).toBeNull();
    });

    it('subscribing re-reads the store, buys, and moves on to "You have Stash Pro"', async () => {
        mockPurchase.mockResolvedValue({ success: true, isPro: true });
        render(<AccessScreen />);
        await ready();
        await act(async () => { fireEvent.press(screen.getByText('Subscribe')); });
        await waitFor(() => expect(mockPurchase).toHaveBeenCalledWith({ id: 'pkg' }));
        expect(mockLoadOffer).toHaveBeenCalledTimes(1);
        expect(await screen.findByText('You have Stash Pro')).toBeTruthy();
    });

    it('terms that changed since they were shown are shown again and nothing is bought', async () => {
        mockLoadOffer.mockResolvedValue({ status: 'ready', terms: { ...intro, renewalPriceString: '£7.99' }, pkg: { id: 'pkg' } });
        render(<AccessScreen />);
        await ready();
        await act(async () => { fireEvent.press(screen.getByText('Subscribe')); });
        expect(mockPurchase).not.toHaveBeenCalled();
        expect(await screen.findByText('The price for your account has changed. Check the new terms, then tap Subscribe again.')).toBeTruthy();
    });
});

describe('the free days', () => {
    const active = { phase: 'active', endsAt: Date.parse('2026-11-20T12:00:00Z'), now: Date.parse('2026-11-08T09:00:00Z'), enforcementEnabled: true, storeSubscribed: false };

    it('active: the end, no price and no button — the price waits for the last 3 days unless asked', async () => {
        mockA = active;
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Stash Pro until')).toBeTruthy();
        expect(screen.queryByText('Subscribe')).toBeNull();
        expect(screen.queryByText('Keep Pro')).toBeNull();
        expect(screen.queryByText(/£/)).toBeNull();
        expect(screen.getByTestId('access-price-now')).toBeTruthy();
        fireEvent.press(screen.getByTestId('access-price-now'));
        expect(screen.getByTestId('access-terms')).toBeTruthy();
        expect(screen.getByText('Keep Pro')).toBeTruthy();
    });

    it('fair use is under a Details disclosure, closed until asked', async () => {
        mockA = active;
        render(<AccessScreen />);
        await ready();
        expect(screen.queryByText(/Fair use applies/)).toBeNull();
        fireEvent.press(screen.getByText('Details'));
        expect(screen.getByText('Fair use applies: up to 2,500 AI requests and 100 statement scans a month.')).toBeTruthy();
    });

    it('ending soon: the button is "Keep Pro" (not "Subscribe"), the price is shown, and so are the legal links', async () => {
        mockA = { ...active, phase: 'ending_soon', now: Date.parse('2026-11-18T09:00:00Z') };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Keep Pro')).toBeTruthy();
        expect(screen.queryByText('Subscribe')).toBeNull();
        expect(screen.getByTestId('access-terms-line')).toBeTruthy();
        expect(screen.getByTestId('access-link-terms')).toBeTruthy();
        expect(screen.getByTestId('access-link-recap')).toBeTruthy();
    });

    it('from day 7 the first-week recap is one tap away, still with no price', async () => {
        // Started 11 Nov, ends 25 Nov: day 8 is inside the first-week window (day 7 until the last 3 days).
        mockA = { ...active, endsAt: Date.parse('2026-11-25T12:00:00Z'), now: Date.parse('2026-11-19T09:00:00Z') };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByTestId('access-link-recap')).toBeTruthy();
        expect(screen.queryByTestId('access-terms')).toBeNull();
    });
});

describe('P-G10 billing only when there is something to manage', () => {
    it('a store subscriber: "Manage billing" is ONE quiet row, with no filled button on the screen (F10)', async () => {
        mockA = { phase: 'subscribed', endsAt: END, now: mockNow, enforcementEnabled: true, storeSubscribed: true };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('You have Stash Pro')).toBeTruthy();
        // It used to be both a green button and a row: two ways to do one thing.
        expect(screen.getAllByText('Manage billing')).toHaveLength(1);
        const row = screen.getByTestId('access-link-billing');
        expect(flat(row).minHeight).toBe(48);
        expect(screen.queryAllByRole('button').filter(b => flat(b).backgroundColor === accent.base)).toHaveLength(0);
        fireEvent.press(row);
        expect(mockPush).toHaveBeenCalledWith('/customer-center');
        // A store subscription is billed by the store, and the screen says so.
        expect(screen.getByText('Your membership is billed and managed by your store. Everything you set up carries on.')).toBeTruthy();
        expect(screen.queryByTestId('access-pro-until')).toBeNull();
    });

    it('covered by something else (a gift, a creator offer): there is no store subscription, so no billing to manage', async () => {
        mockA = { phase: 'subscribed', endsAt: END, now: mockNow, enforcementEnabled: true, storeSubscribed: false };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('You have Stash Pro')).toBeTruthy();
        expect(screen.queryByText('Manage billing')).toBeNull();
        expect(screen.queryByText('Subscribe')).toBeNull();
    });
});

describe('F11 the subscribed copy only claims what is true', () => {
    it('a gift or creator window names when it ends and never says a store bills it', async () => {
        mockA = { phase: 'subscribed', endsAt: END, now: mockNow, enforcementEnabled: true, storeSubscribed: false, proUntil: Date.parse('2026-12-01T12:00:00Z') };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('You have Stash Pro')).toBeTruthy();
        expect(screen.getByTestId('access-pro-until').props.children).toBe('You have Stash Pro until Tue 1 Dec.');
        expect(screen.queryByText(/billed and managed by your store/)).toBeNull();
        expect(screen.queryByText('Manage billing')).toBeNull();
    });

    it('a window with no known end says nothing about billing or a date', async () => {
        mockA = { phase: 'subscribed', endsAt: END, now: mockNow, enforcementEnabled: true, storeSubscribed: false, proUntil: null };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('You have Stash Pro')).toBeTruthy();
        expect(screen.queryByText(/billed and managed by your store/)).toBeNull();
        expect(screen.queryByTestId('access-pro-until')).toBeNull();
    });

    it('a store subscription ignores any other window: the store copy stands', async () => {
        mockA = { phase: 'subscribed', endsAt: END, now: mockNow, enforcementEnabled: true, storeSubscribed: true, proUntil: Date.parse('2026-12-01T12:00:00Z') };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText(/billed and managed by your store/)).toBeTruthy();
        expect(screen.queryByTestId('access-pro-until')).toBeNull();
    });

    it('a purchase just made here is a store purchase even before the subscription is re-read', async () => {
        mockPurchase.mockResolvedValue({ success: true, isPro: true });
        mockA = { ...mockA, phase: 'expired', storeSubscribed: false, proUntil: null };
        render(<AccessScreen />);
        await ready();
        await act(async () => { fireEvent.press(screen.getByText('Subscribe')); });
        expect(await screen.findByText('You have Stash Pro')).toBeTruthy();
        expect(screen.getByText(/billed and managed by your store/)).toBeTruthy();
    });
});

describe('F16 the one primary action', () => {
    const buttonFill = (name: string) => flat(screen.getByRole('button', { name })).backgroundColor;

    it('ending soon: "Keep Pro" is the full green button', async () => {
        mockA = { phase: 'ending_soon', endsAt: Date.parse('2026-11-20T12:00:00Z'), now: Date.parse('2026-11-18T09:00:00Z'), enforcementEnabled: true, storeSubscribed: false };
        render(<AccessScreen />);
        await ready();
        expect(buttonFill('Keep Pro')).toBe(accent.base);
    });

    it('expired: "Subscribe" is the same green button', async () => {
        render(<AccessScreen />);
        await ready();
        expect(buttonFill('Subscribe')).toBe(accent.base);
    });

    it('an early buyer (the price asked for during the free days) keeps the quieter outlined button: nothing is ending yet', async () => {
        mockA = { phase: 'active', endsAt: Date.parse('2026-11-20T12:00:00Z'), now: Date.parse('2026-11-08T09:00:00Z'), enforcementEnabled: true, storeSubscribed: false };
        render(<AccessScreen />);
        await ready();
        fireEvent.press(screen.getByTestId('access-price-now'));
        expect(buttonFill('Keep Pro')).toBe(accent.wash);
    });

    it('there is never more than one green button on the screen', async () => {
        mockA = { phase: 'ending_soon', endsAt: Date.parse('2026-11-20T12:00:00Z'), now: Date.parse('2026-11-18T09:00:00Z'), enforcementEnabled: true, storeSubscribed: false };
        render(<AccessScreen />);
        await ready();
        expect(screen.getAllByRole('button').filter(b => flat(b).backgroundColor === accent.base)).toHaveLength(1);
    });
});

describe('G-h the early-buy line says when the paid month starts, and does not read as a penalty', () => {
    const EARLY = 'If you subscribe now, your paid month starts today.';
    const penalty = /remaining free days|added on|aren't added/i;

    it('an early buyer (the price asked for during the free days) reads one plain sentence', async () => {
        mockA = { phase: 'active', endsAt: Date.parse('2026-11-20T12:00:00Z'), now: Date.parse('2026-11-08T09:00:00Z'), enforcementEnabled: true, storeSubscribed: false };
        render(<AccessScreen />);
        await ready();
        fireEvent.press(screen.getByTestId('access-price-now'));
        expect(screen.getByText(EARLY)).toBeTruthy();
        expect(screen.queryByText(penalty)).toBeNull();
    });

    it('the last 3 days carry it too, and an expired screen (nothing free left) does not', async () => {
        mockA = { phase: 'ending_soon', endsAt: Date.parse('2026-11-20T12:00:00Z'), now: Date.parse('2026-11-18T09:00:00Z'), enforcementEnabled: true, storeSubscribed: false };
        const soon = render(<AccessScreen />);
        await ready();
        expect(screen.getByText(EARLY)).toBeTruthy();
        expect(screen.queryByText(penalty)).toBeNull();
        soon.unmount();
        mockA = { phase: 'expired', endsAt: END, now: mockNow, enforcementEnabled: true, storeSubscribed: false };
        render(<AccessScreen />);
        await ready();
        expect(screen.queryByText(EARLY)).toBeNull();
    });
});

describe('F15 a Pro door waits for a pending free-Pro answer before it opens the priced paywall', () => {
    const asPending = { phase: 'not_in_pilot', endsAt: null, now: mockNow, enforcementEnabled: true, storeSubscribed: false, startPending: true };
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('shows the spinner, asks once, and does NOT open the paywall while the answer is pending', async () => {
        mockA = asPending;
        render(<AccessScreen />);
        await ready();
        expect(screen.getByTestId('access-loading')).toBeTruthy();
        expect(mockAccessRefresh).toHaveBeenCalledTimes(1);
        await act(async () => { jest.advanceTimersByTime(PAYWALL_PENDING_WAIT_MS - 200); });
        expect(mockOpenPaywall).not.toHaveBeenCalled();
        expect(dismissModal).not.toHaveBeenCalled();
    });

    it('an account that turns out eligible goes to the start screen, never the paywall', async () => {
        mockA = asPending;
        const view = render(<AccessScreen />);
        await ready();
        mockA = { ...asPending, phase: 'eligible', startPending: false };
        view.rerender(<AccessScreen />);
        await ready();
        expect(mockReplace).toHaveBeenCalledWith('/access/start?source=home_banner');
        await act(async () => { jest.advanceTimersByTime(PAYWALL_PENDING_WAIT_MS * 2); });
        expect(mockOpenPaywall).not.toHaveBeenCalled();
    });

    it('an account that turns out to be outside the pilot gets the paywall as soon as the answer is final', async () => {
        mockA = asPending;
        const view = render(<AccessScreen />);
        await ready();
        mockA = { ...asPending, startPending: false };
        view.rerender(<AccessScreen />);
        await ready();
        expect(mockOpenPaywall).toHaveBeenCalledWith('home_banner');
        expect(dismissModal).toHaveBeenCalledTimes(1);
    });

    it('if the answer never comes the screen gives up after four seconds and uses what is known', async () => {
        mockA = asPending;
        render(<AccessScreen />);
        await ready();
        await act(async () => { jest.advanceTimersByTime(PAYWALL_PENDING_WAIT_MS + 100); });
        expect(mockOpenPaywall).toHaveBeenCalledTimes(1);
        expect(dismissModal).toHaveBeenCalledTimes(1);
    });

    it('with nothing pending it hands off at once, as before', async () => {
        mockA = { ...asPending, startPending: false };
        render(<AccessScreen />);
        await ready();
        expect(mockOpenPaywall).toHaveBeenCalledWith('home_banner');
        expect(mockAccessRefresh).not.toHaveBeenCalled();
    });

    it('hands off once, never in a loop', async () => {
        mockA = asPending;
        const view = render(<AccessScreen />);
        await ready();
        await act(async () => { jest.advanceTimersByTime(PAYWALL_PENDING_WAIT_MS + 100); });
        view.rerender(<AccessScreen />);
        await act(async () => { jest.advanceTimersByTime(PAYWALL_PENDING_WAIT_MS * 3); });
        expect(mockOpenPaywall).toHaveBeenCalledTimes(1);
    });
});

describe('F18 the rows mirror in right-to-left languages', () => {
    /** The flexDirection of the nearest ancestor that sets one. */
    const direction = (el: { parent: unknown } | null): string | undefined => {
        let node = el as { props?: { style?: unknown }; parent: unknown } | null;
        for (let i = 0; node && i < 6; i += 1, node = node.parent as typeof node) {
            const d = node.props ? (flat({ props: node.props }) as { flexDirection?: string }).flexDirection : undefined;
            if (d) return d;
        }
        return undefined;
    };

    it('left-to-right: plain rows and right chevrons', async () => {
        render(<AccessScreen />);
        await ready();
        expect(direction(screen.getByText('See your records'))).toBe('row');
        expect(direction(screen.getByText('Add expenses and scans'))).toBe('row');
        expect(flat(screen.getByTestId('access-link-records')).flexDirection).toBe('row');
        expect(screen.getByTestId('access-link-records-chevron-right')).toBeTruthy();
        expect(screen.queryByTestId('access-link-records-chevron-left')).toBeNull();
    });

    it('Arabic: the lists and the link rows are reversed, the text is right-aligned and the chevrons point left', async () => {
        mockRtl = true;
        render(<AccessScreen />);
        await ready();
        expect(direction(screen.getByText('See your records'))).toBe('row-reverse');
        expect(direction(screen.getByText('Add expenses and scans'))).toBe('row-reverse');
        expect(flat(screen.getByText('See your records')).textAlign).toBe('right');
        for (const id of ['access-link-records', 'access-link-export', 'access-link-account', 'access-link-restore']) {
            expect(flat(screen.getByTestId(id)).flexDirection).toBe('row-reverse');
            expect(screen.getByTestId(`${id}-chevron-left`)).toBeTruthy();
            expect(screen.queryByTestId(`${id}-chevron-right`)).toBeNull();
        }
    });
});
