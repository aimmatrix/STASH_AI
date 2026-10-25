/**
 * __tests__/accessStatusBanner.test.tsx
 *
 * The free-Pro status on Home (components/access/AccessStatusBanner.tsx; P4, P5,
 * P10, design benchmark 25 Oct 2026):
 *   - the green "Start my free Pro" card shows ONLY if the automatic start failed
 *     (or never opened within 15 s), so Home never carries two filled green buttons;
 *   - the active state is one quiet line, "Free Pro until Fri 6 Nov · 13 days left"
 *     ("Last day" on the last), a ring and a chevron, no price, no "Details" word;
 *   - the ending-soon banner leads with the end and one personal line, shows the
 *     real price with both prices at equal weight (never blank), and escalates its
 *     button from outlined to filled in the last 24 hours;
 *   - the expired banner says what to do without overstating what is lost.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

const H = 3_600_000;
const mockNow = Date.parse('2026-10-24T09:00:00Z');
const END = Date.parse('2026-11-06T12:00:00Z');
type Access = {
    phase: string; startFailed: boolean; enforcementEnabled: boolean; endsAt: number | null; now: number;
};
let mockA: Access = { phase: 'active', startFailed: false, enforcementEnabled: true, endsAt: END, now: mockNow };
const mockOpenStart = jest.fn();
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        phase: mockA.phase,
        grant: mockA.endsAt ? { id: 'g1', startedAt: mockA.endsAt - 336 * 3_600_000, endsAt: mockA.endsAt } : null,
        state: { grantHours: 336, enforcementEnabled: mockA.enforcementEnabled, experiment: null },
        startFailed: mockA.startFailed,
        openStart: (...a: unknown[]) => mockOpenStart(...a),
        serverNow: () => mockA.now,
    }),
}));

let mockOffer: { status: string; terms?: unknown } = { status: 'unavailable' };
jest.mock('../hooks/useAccessOffer', () => ({ useAccessOffer: () => mockOffer }));
jest.mock('../lib/access/accessRecap', () => ({
    ...jest.requireActual('../lib/access/accessRecap'),
    loadAccessRecapFacts: async () => ({ manualExpenses: 20, scannedExpenses: 3, statementRows: 0, billsSetUp: 4, goalsCreated: 0, planSaved: true }),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { AccessStatusBanner, START_CARD_GRACE_MS, activeLineParts, splitAtToken } from '../components/access/AccessStatusBanner';

const intro = { kind: 'intro', productId: 'p', firstPriceString: '£3.99', renewalPriceString: '£6.99', firstAmount: 3.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'A', armMismatch: false };
const flat = (el: { props: { style?: unknown } }) => Object.assign({}, ...[el.props.style].flat(Infinity).filter(Boolean));

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockA = { phase: 'active', startFailed: false, enforcementEnabled: true, endsAt: END, now: mockNow };
    mockOffer = { status: 'unavailable' };
});
afterEach(() => jest.useRealTimers());

const settle = async () => { await act(async () => {}); };

describe('P4 the green start card is a fallback, not a second primary', () => {
    it.each(['eligible', 'not_started'])('%s: nothing while the automatic start is on its way', async phase => {
        mockA = { ...mockA, phase, endsAt: null };
        render(<AccessStatusBanner />);
        await settle();
        expect(screen.queryByTestId('access-banner-start')).toBeNull();
    });

    it('it shows at once when the automatic start failed, with a 48px / radius 14 button', async () => {
        mockA = { ...mockA, phase: 'eligible', endsAt: null, startFailed: true };
        render(<AccessStatusBanner />);
        await settle();
        expect(screen.getByText('14 days of Stash Pro, free')).toBeTruthy();
        const cta = screen.getByTestId('access-banner-start-cta');
        const style = flat(cta);
        expect(style.minHeight).toBe(48);
        expect(style.borderRadius).toBe(14);
        fireEvent.press(cta);
        expect(mockOpenStart).toHaveBeenCalledWith('home_banner');
    });

    it('and it shows anyway if the notice never opened, so there is always a way in', async () => {
        mockA = { ...mockA, phase: 'not_started', endsAt: null };
        render(<AccessStatusBanner />);
        await settle();
        expect(screen.queryByTestId('access-banner-start')).toBeNull();
        await act(async () => { jest.advanceTimersByTime(START_CARD_GRACE_MS + 100); });
        expect(screen.getByTestId('access-banner-start')).toBeTruthy();
    });
});

describe('P4 the active line', () => {
    it('is one quiet row: ring, "Free Pro until <date> · n days left", a chevron, no "Details" word, no price', async () => {
        render(<AccessStatusBanner />);
        await settle();
        const row = screen.getByTestId('access-banner-active');
        expect(screen.getByText('Fri 6 Nov')).toBeTruthy();
        expect(row.props.accessibilityLabel).toBe('Free Pro until Fri 6 Nov · 13 days left. Free Pro details');
        // Decoration: the label carries the days left, so the ring is hidden from screen readers.
        expect(screen.getByTestId('access-banner-ring', { includeHiddenElements: true })).toBeTruthy();
        expect(screen.queryByText('Details')).toBeNull();
        expect(screen.queryByText(/£/)).toBeNull();
        fireEvent.press(row);
        expect(mockPush).toHaveBeenCalledWith('/access?source=home_banner');
    });

    it('says "Last day" on the last calendar day and "1 day left" the day before', () => {
        expect(activeLineParts(0, 'Fri 6 Nov').spoken).toBe('Free Pro until Fri 6 Nov · Last day');
        expect(activeLineParts(1, 'Fri 6 Nov').spoken).toBe('Free Pro until Fri 6 Nov · 1 day left');
        expect(activeLineParts(12, 'Fri 6 Nov').spoken).toBe('Free Pro until Fri 6 Nov · 12 days left');
        expect(splitAtToken('Free Pro until {date} · Last day', '{date}')).toEqual(['Free Pro until ', ' · Last day']);
        expect(splitAtToken('no token here', '{date}')).toEqual(['no token here', '']);
    });

    it('the date is the heavier part of the line', async () => {
        render(<AccessStatusBanner />);
        await settle();
        expect(flat(screen.getByText('Fri 6 Nov')).fontWeight).toBe('600');
    });
});

describe('P5 the ending-soon banner', () => {
    const ending = (hoursLeft: number) => { mockA = { ...mockA, phase: 'ending_soon', now: END - hoursLeft * H }; };

    it('leads with the end and one personal line from what was recorded', async () => {
        ending(60);
        render(<AccessStatusBanner />);
        await settle();
        expect(screen.getByText('Your free Pro ends Fri 6 Nov')).toBeTruthy();
        expect(screen.getByText('at 12:00')).toBeTruthy();
        expect(screen.getByTestId('access-banner-personal').props.children).toBe("You've logged 23 expenses and set up 4 bills.");
    });

    it('with the real terms: both prices at equal weight and the cancel line, never a blank', async () => {
        ending(60);
        mockOffer = { status: 'ready', terms: intro };
        render(<AccessStatusBanner />);
        await settle();
        const block = screen.getByLabelText(/£3\.99 for your first month, then £6\.99 a month/);
        expect(block).toBeTruthy();
        expect(screen.getByText('Cancel any time in your store settings.')).toBeTruthy();
        expect(screen.queryByText('Nothing is charged unless you choose to subscribe.')).toBeNull();
    });

    it.each([['loading', { status: 'loading' }], ['unavailable', { status: 'unavailable' }]])('terms %s: the honest line instead of an empty price', async (_n, offer) => {
        ending(60);
        mockOffer = offer;
        render(<AccessStatusBanner />);
        await settle();
        expect(screen.getByText('Nothing is charged unless you choose to subscribe.')).toBeTruthy();
    });

    it('more than 24 hours left: Keep Pro is outlined; the exact time shows', async () => {
        ending(60);
        render(<AccessStatusBanner />);
        await settle();
        const cta = flat(screen.getByTestId('access-banner-keep'));
        expect(cta.backgroundColor).toBe('transparent');
        expect(cta.borderWidth).toBe(1.5);
        expect(cta.minHeight).toBe(48);
        expect(screen.getByTestId('access-banner-time')).toBeTruthy();
    });

    it('24 hours or less: Keep Pro is filled amber and the time line is gone', async () => {
        ending(20);
        render(<AccessStatusBanner />);
        await settle();
        const cta = flat(screen.getByTestId('access-banner-keep'));
        expect(cta.backgroundColor).toBe('#f59e0b');
        expect(screen.queryByTestId('access-banner-time')).toBeNull();
    });

    it('Keep Pro opens the membership screen; See my recap is a text link to the recap', async () => {
        ending(60);
        render(<AccessStatusBanner />);
        await settle();
        fireEvent.press(screen.getByTestId('access-banner-keep'));
        expect(mockPush).toHaveBeenLastCalledWith('/access?source=home_banner');
        fireEvent.press(screen.getByTestId('access-banner-recap'));
        expect(mockPush).toHaveBeenLastCalledWith('/access/recap');
        expect(flat(screen.getByTestId('access-banner-recap')).minHeight).toBe(44);
    });
});

describe('P10 the expired banner', () => {
    it('with the server enforcing it offers new things with Pro, not "to keep using Stash"', async () => {
        mockA = { ...mockA, phase: 'expired', now: END + H };
        render(<AccessStatusBanner />);
        await settle();
        expect(screen.getByText('Your free Pro has ended')).toBeTruthy();
        expect(screen.getByText('No payment was taken. Your records are still here.')).toBeTruthy();
        expect(screen.getByText('Add new things with Pro')).toBeTruthy();
        expect(screen.queryByText(/keep using Stash/)).toBeNull();
    });

    it('with enforcement off nothing is lost, so the plain offer stays', async () => {
        mockA = { ...mockA, phase: 'expired', now: END + H, enforcementEnabled: false };
        render(<AccessStatusBanner />);
        await settle();
        expect(screen.getByText('Keep Pro')).toBeTruthy();
        expect(screen.queryByText('Add new things with Pro')).toBeNull();
    });
});

describe('outside the pilot', () => {
    it.each(['not_in_pilot', 'subscribed', 'loading', 'unknown'])('%s renders nothing', async phase => {
        mockA = { ...mockA, phase, endsAt: null };
        render(<AccessStatusBanner />);
        await settle();
        expect(screen.toJSON()).toBeNull();
    });
});
