/**
 * __tests__/accessAllowanceBanner.test.tsx
 *
 * Home's expired banner with the free weekly allowance (DECISIONS D26, components/access/AccessStatusBanner.tsx):
 *   - switch on and enforcing: the body says what is still free ("No payment was taken. You can still add 5
 *     expenses a week for free."), or, once this week's are gone, when they come back ("You've used this week's
 *     free expenses. More on Monday.");
 *   - the button is unchanged in every case: "Add new things with Pro";
 *   - anything else (switch off, an older server, enforcement off): the original body.
 */
// Europe/London: the reset below is Monday 26 Oct 00:00 GMT, and the weekday is the viewer's local one.
process.env.TZ = 'Europe/London';

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../hooks/useAccessOffer', () => ({ useAccessOffer: () => ({ status: 'unavailable' }) }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/access/accessRecap', () => ({
    ...jest.requireActual('../lib/access/accessRecap'),
    loadAccessRecapFacts: jest.fn(async () => ({})),
}));

const mockEnd = Date.parse('2026-10-23T09:00:00Z');
const MONDAY = Date.parse('2026-10-26T00:00:00Z');
type Allowance = { enabled: boolean; perWeek: number; applies: boolean; usedThisWeek: number; remaining: number; resetsAt: number };
let mockA: { enforcementEnabled: boolean; allowance: Allowance | null };
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        phase: 'expired',
        grant: { id: 'g1', startedAt: mockEnd - 336 * 3_600_000, endsAt: mockEnd },
        state: { grantHours: 336, enforcementEnabled: mockA.enforcementEnabled, experiment: null },
        expiredAllowance: mockA.allowance,
        startFailed: false,
        openStart: jest.fn(),
        serverNow: () => Date.parse('2026-10-24T09:00:00Z'),
    }),
}));

import { AccessStatusBanner } from '../components/access/AccessStatusBanner';

const allowance = (over: Partial<Allowance> = {}): Allowance => ({
    enabled: true, perWeek: 5, applies: true, usedThisWeek: 2, remaining: 3, resetsAt: MONDAY, ...over,
});
const ORIGINAL = 'No payment was taken. Your records are still here.';

beforeEach(() => {
    mockPush.mockClear();
    mockA = { enforcementEnabled: true, allowance: allowance() };
});
afterEach(() => setActiveTranslationLanguage('en'));

describe('the expired banner body', () => {
    it('with free expenses left it says they are free, with the number from the server', () => {
        render(<AccessStatusBanner />);
        expect(screen.getByTestId('access-banner-allowance').props.children).toBe('No payment was taken. You can still add 5 expenses a week for free.');
        expect(screen.queryByText(ORIGINAL)).toBeNull();
    });

    it('a weekly number of 1 is singular', () => {
        mockA.allowance = allowance({ perWeek: 1, usedThisWeek: 0, remaining: 1 });
        render(<AccessStatusBanner />);
        expect(screen.getByTestId('access-banner-allowance').props.children).toBe('No payment was taken. You can still add 1 expense a week for free.');
    });

    it('once this week\'s are used up it says when they come back', () => {
        mockA.allowance = allowance({ usedThisWeek: 5, remaining: 0 });
        render(<AccessStatusBanner />);
        expect(screen.getByTestId('access-banner-allowance').props.children).toBe("You've used this week's free expenses. More on Monday.");
    });

    it('in another language, with the weekday in that language', () => {
        setActiveTranslationLanguage('de');
        mockA.allowance = allowance({ usedThisWeek: 5, remaining: 0 });
        render(<AccessStatusBanner />);
        expect(screen.getByTestId('access-banner-allowance').props.children)
            .toBe('Du hast die kostenlosen Ausgaben dieser Woche aufgebraucht. Mehr am Montag.');
    });

    it('the allowance does not apply to this member yet (an answer from before the end): the free line, never "used up"', () => {
        mockA.allowance = allowance({ applies: false, remaining: 0, usedThisWeek: 0 });
        render(<AccessStatusBanner />);
        expect(screen.getByTestId('access-banner-allowance').props.children).toBe('No payment was taken. You can still add 5 expenses a week for free.');
    });
});

describe('the button never changes', () => {
    it.each([
        ['free expenses left', () => allowance()],
        ['used up', () => allowance({ usedThisWeek: 5, remaining: 0 })],
        ['the allowance off', () => null],
    ])('%s: "Add new things with Pro", one tap to the membership screen', (_name, build) => {
        mockA.allowance = build();
        render(<AccessStatusBanner />);
        const cta = screen.getByTestId('access-banner-subscribe');
        expect(screen.getByText('Add new things with Pro')).toBeTruthy();
        fireEvent.press(cta);
        expect(mockPush).toHaveBeenCalledWith('/access?source=home_banner');
    });
});

describe('the original body is untouched when nothing is promised', () => {
    it.each([
        ['an older server (no allowance)', null, true],
        ['the switch off', allowance({ enabled: false }), true],
        ['enforcement off', allowance(), false],
    ])('%s', (_name, a, enforcementEnabled) => {
        mockA = { enforcementEnabled, allowance: a };
        render(<AccessStatusBanner />);
        expect(screen.getByText(ORIGINAL)).toBeTruthy();
        expect(screen.queryByTestId('access-banner-allowance')).toBeNull();
    });
});
