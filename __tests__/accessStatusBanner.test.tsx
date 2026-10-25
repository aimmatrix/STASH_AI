/**
 * __tests__/accessStatusBanner.test.tsx
 *
 * The free-Pro status on Home (components/access/AccessStatusBanner.tsx; P4, P5,
 * P10, design benchmark 25 Oct 2026):
 *   - the green "Start my free Pro" card shows ONLY if the automatic start failed
 *     (or never opened within 15 s), so Home never carries two filled green buttons;
 *   - the active state is one quiet line, "Free Pro until Fri 6 Nov · 13 days left",
 *     a ring and a chevron, no price, no "Details" word. (The active phase ends 72 h
 *     before the grant does, so a "Last day" / "1 day left" line could never show: F14);
 *   - the fallback start card OFFERS the days ("Start 14 days of every Pro feature...")
 *     instead of claiming them (F2);
 *   - the ending-soon banner leads with the end ("ends today at 12:00" / "ends tomorrow
 *     at 12:00" in the last 24 h) and one personal line that is left out until the
 *     recap facts are read (F9, F13), shows the real price with both prices at equal
 *     weight (never blank), and escalates its button from outlined to filled in the last
 *     24 hours;
 *   - the rows mirror in right-to-left languages (F18);
 *   - the expired banner says what to do without overstating what is lost.
 */
// Europe/London: the ends below are on 6 Nov (GMT), and "today" / "tomorrow" are the viewer's local days.
process.env.TZ = 'Europe/London';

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
const mockLoadFacts = jest.fn();
jest.mock('../lib/access/accessRecap', () => ({
    ...jest.requireActual('../lib/access/accessRecap'),
    loadAccessRecapFacts: (...a: unknown[]) => mockLoadFacts(...a),
}));
const FACTS = { manualExpenses: 20, scannedExpenses: 3, statementRows: 0, billsSetUp: 4, goalsCreated: 0, planSaved: true };
let mockRtl = false;
jest.mock('../components/onboarding/plan/ui/useIsRtl', () => ({ useIsRtl: () => mockRtl }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { AccessStatusBanner, START_CARD_GRACE_MS, activeLineParts, splitAtToken } from '../components/access/AccessStatusBanner';

const intro = { kind: 'intro', productId: 'p', firstPriceString: '£3.99', renewalPriceString: '£6.99', firstAmount: 3.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'A', armMismatch: false };
const flat = (el: { props: { style?: unknown } }) => Object.assign({}, ...[el.props.style].flat(Infinity).filter(Boolean));

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockA = { phase: 'active', startFailed: false, enforcementEnabled: true, endsAt: END, now: mockNow };
    mockOffer = { status: 'unavailable' };
    mockRtl = false;
    mockLoadFacts.mockReset();
    mockLoadFacts.mockResolvedValue(FACTS);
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
        // F2: an offer, not possession - the grant does not exist yet, so the body must not say "is yours".
        expect(screen.getByText('Start 14 days of every Pro feature. No card, nothing to pay.')).toBeTruthy();
        expect(screen.queryByText(/is yours/)).toBeNull();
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

    it('is always "n days left": the active phase ends 72 h out, so "Last day" and "1 day left" were dead branches (F14)', () => {
        expect(activeLineParts(12, 'Fri 6 Nov').spoken).toBe('Free Pro until Fri 6 Nov · 12 days left');
        expect(activeLineParts(3, 'Fri 6 Nov').spoken).toBe('Free Pro until Fri 6 Nov · 3 days left');
        expect(activeLineParts(2, 'Fri 6 Nov').template).toBe('Free Pro until {date} · 2 days left');
        expect(splitAtToken('Free Pro until {date} · 12 days left', '{date}')).toEqual(['Free Pro until ', ' · 12 days left']);
        expect(splitAtToken('no token here', '{date}')).toEqual(['no token here', '']);
    });

    it('no source for the dead lines is left to translate', () => {
        const { ACCESS_PILOT_UI_STRINGS } = jest.requireActual('../constants/i18n/accessPilotStrings') as typeof import('../constants/i18n/accessPilotStrings');
        const sources: readonly string[] = ACCESS_PILOT_UI_STRINGS;
        expect(sources).not.toContain('Free Pro until {date} · Last day');
        expect(sources).not.toContain('Free Pro until {date} · 1 day left');
        expect(sources).toContain('Free Pro until {date} · {count} days left');
    });

    // F18: the row mirrors like AccessTimeline does.
    it('left-to-right: a plain row ending in a right chevron', async () => {
        render(<AccessStatusBanner />);
        await settle();
        expect(flat(screen.getByTestId('access-banner-active')).flexDirection).toBe('row');
        expect(screen.getByTestId('access-banner-chevron-right')).toBeTruthy();
        expect(screen.queryByTestId('access-banner-chevron-left')).toBeNull();
    });

    it('in Arabic the active row is reversed and ends in a left chevron', async () => {
        mockRtl = true;
        render(<AccessStatusBanner />);
        await settle();
        expect(flat(screen.getByTestId('access-banner-active')).flexDirection).toBe('row-reverse');
        expect(screen.getByTestId('access-banner-chevron-left')).toBeTruthy();
        expect(screen.queryByTestId('access-banner-chevron-right')).toBeNull();
        expect(flat(screen.getByText(/Free Pro until/)).textAlign).toBe('right');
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

    // F13: the final day names the time it ends, on the viewer's local calendar days.
    describe('the final 24 hours name the end time (F13)', () => {
        it('the end is later today: "ends today at 12:00"', async () => {
            ending(5); // 07:00 on 6 Nov, end 12:00 the same day
            render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByText('Your free Pro ends today at 12:00')).toBeTruthy();
            expect(screen.queryByText(/ends Fri 6 Nov/)).toBeNull();
            expect(screen.queryByTestId('access-banner-time')).toBeNull();
        });

        it('the end is on the next calendar day: "ends tomorrow at 12:00"', async () => {
            ending(20); // 16:00 on 5 Nov, end 12:00 on 6 Nov
            render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByText('Your free Pro ends tomorrow at 12:00')).toBeTruthy();
        });

        it('judges "today" by local calendar days, not by hours: 23h left at 13:00 is tomorrow', async () => {
            mockA = { ...mockA, phase: 'ending_soon', now: Date.parse('2026-11-05T13:00:00Z') };
            render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByText('Your free Pro ends tomorrow at 12:00')).toBeTruthy();
        });

        it('an end just after midnight: 23:50 the night before is still "tomorrow", at 00:45', async () => {
            const endsAt = Date.parse('2026-11-06T00:45:00Z');
            mockA = { ...mockA, phase: 'ending_soon', endsAt, now: Date.parse('2026-11-05T23:50:00Z') };
            render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByText('Your free Pro ends tomorrow at 00:45')).toBeTruthy();
        });

        it('across the 25 Oct clock change the time is the clock\'s: 00:30 UTC is 01:30 BST, 01:30 UTC is 01:30 GMT', async () => {
            // The first 01:30 (BST) on the 25th, seen from 01:10 BST the same day.
            const first = Date.parse('2026-10-25T00:30:00Z');
            mockA = { ...mockA, phase: 'ending_soon', endsAt: first, now: first - 20 * 60_000 };
            const one = render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByText('Your free Pro ends today at 01:30')).toBeTruthy();
            one.unmount();
            // The second 01:30 (GMT), seen from 23:30 BST on the 24th: tomorrow, and still "01:30", not 02:30.
            const second = Date.parse('2026-10-25T01:30:00Z');
            mockA = { ...mockA, phase: 'ending_soon', endsAt: second, now: Date.parse('2026-10-24T22:30:00Z') };
            render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByText('Your free Pro ends tomorrow at 01:30')).toBeTruthy();
        });

        it('with more than 24 hours left it is still the date, with the time on its own line', async () => {
            ending(30);
            render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByText('Your free Pro ends Fri 6 Nov')).toBeTruthy();
            expect(screen.getByText('at 12:00')).toBeTruthy();
        });
    });

    // F9: no guess before the numbers are read.
    describe('the personal line (F9)', () => {
        it('is left out until the recap facts have been read, then says what was recorded', async () => {
            let release: (v: typeof FACTS) => void = () => {};
            mockLoadFacts.mockReturnValue(new Promise(resolve => { release = resolve; }));
            ending(60);
            render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByTestId('access-banner-ending')).toBeTruthy();
            expect(screen.queryByTestId('access-banner-personal')).toBeNull();
            expect(screen.queryByText(/set up/)).toBeNull();
            await act(async () => { release(FACTS); });
            expect(screen.getByTestId('access-banner-personal').props.children).toBe("You've logged 23 expenses and set up 4 bills.");
        });

        it('with no bills and nothing logged it says only that the plan is set up, never that bills are', async () => {
            mockLoadFacts.mockResolvedValue({ ...FACTS, manualExpenses: 0, scannedExpenses: 0, billsSetUp: 0 });
            ending(60);
            render(<AccessStatusBanner />);
            await settle();
            expect(screen.getByTestId('access-banner-personal').props.children).toBe('Your plan is set up.');
            expect(screen.queryByText(/bill/)).toBeNull();
        });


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
