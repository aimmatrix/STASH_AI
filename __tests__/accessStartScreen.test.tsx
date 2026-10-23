/**
 * __tests__/accessStartScreen.test.tsx
 *
 * S01 after D15/D16 (app/access/start.tsx): opening the screen joins the
 * cohort and starts free Pro with no tap and no "Not now"; it says how many
 * days and when it ends, and never shows a price. An ineligible account is
 * told why and nothing starts; a failed start keeps one retry.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockDismiss = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ source: 'home_first_visit' }) }));
jest.mock('../lib/navigation', () => ({ dismissModal: () => mockDismiss() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockEvents: Array<[string, Record<string, unknown>]> = [];
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: (e: string, p: Record<string, unknown>) => mockEvents.push([e, p]) }));

const START = Date.parse('2026-10-23T12:00:00Z');
const END = START + 336 * 3_600_000;
const grant = { id: 'g1', startedAt: START, endsAt: END };
const member = { member: true, eligibility: 'member', grant: null, experiment: { arm: 'A' } };
const mockPrepare = jest.fn();
const mockStart = jest.fn();
let mockGrant: typeof grant | null = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        grant: mockGrant,
        state: null,
        prepareOffer: mockPrepare,
        start: mockStart,
        serverNow: () => Date.now(),
    }),
}));

import StartAccessScreen from '../app/access/start';

beforeEach(() => {
    mockDismiss.mockReset();
    mockPrepare.mockReset();
    mockStart.mockReset();
    mockEvents.length = 0;
    mockGrant = null;
});

test('starts free Pro on arrival: no tap, no "Not now", the days and end shown, no price', async () => {
    mockPrepare.mockResolvedValue(member);
    mockStart.mockResolvedValue({ ok: true, status: 'started', state: { ...member, grant } });
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-started');
    expect(mockPrepare).toHaveBeenCalledTimes(1);
    expect(mockStart).toHaveBeenCalledTimes(1);
    expect(screen.getByText('14 days of Stash Pro, free')).toBeTruthy();
    expect(screen.getByText(/6 November/)).toBeTruthy();
    expect(screen.queryByText('Not now')).toBeNull();
    expect(screen.queryByText(/£/)).toBeNull();
    expect(mockEvents).toContainEqual(['access_start_result', expect.objectContaining({ result: 'started', arm: 'A' })]);
    expect(mockEvents).toContainEqual(['access_offer_viewed', expect.objectContaining({ offer_status: 'ready', terms_kind: 'none' })]);
    fireEvent.press(screen.getByTestId('access-start-go'));
    expect(mockDismiss).toHaveBeenCalled();
});

test('an account that already has its grant is shown it and nothing is requested again', async () => {
    mockGrant = grant;
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-started');
    expect(mockPrepare).not.toHaveBeenCalled();
    expect(mockStart).not.toHaveBeenCalled();
});

test('ineligible: says why, starts nothing', async () => {
    mockPrepare.mockResolvedValue({ member: false, eligibility: 'already_used', grant: null, experiment: null });
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-ineligible');
    expect(screen.getByText('This account has already had its free Pro.')).toBeTruthy();
    expect(mockStart).not.toHaveBeenCalled();
});

test('a failed start offers one retry, which starts it', async () => {
    mockPrepare.mockResolvedValue(member);
    mockStart.mockResolvedValueOnce({ ok: false, status: 'offline', state: null });
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-failed');
    expect(screen.getByText(/You're offline, so your free Pro hasn't started/)).toBeTruthy();
    mockStart.mockResolvedValueOnce({ ok: true, status: 'started', state: { ...member, grant } });
    fireEvent.press(screen.getByTestId('access-start-retry'));
    await waitFor(() => expect(screen.getByTestId('access-start-started')).toBeTruthy());
    expect(mockStart).toHaveBeenCalledTimes(2);
});
