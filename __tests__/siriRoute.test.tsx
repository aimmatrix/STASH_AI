import React from 'react';
import { AppState } from 'react-native';
import { act, render } from '@testing-library/react-native';
import SiriActionRoute from '../app/siri-action';

const mockRequest = { id: '12345678-1234-1234-1234-123456789012', action: 'safe-to-spend', text: '', expiresAt: Date.now() + 55000 };
const mockComplete = jest.fn().mockReturnValue(true);
const mockReplace = jest.fn();
const mockRouter = { replace: mockReplace };
const mockRunway = jest.fn();
const mockSession = jest.fn();
const mockAction = jest.fn();
let mockMailboxOpen = true;
let mockUnlocked = true;
let mockUser: { id: string } | null = { id: 'user-1' };
let mockDashboard: any;
let requestNumber = 0;

jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ id: mockRequest.id }) }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/BiometricVault', () => ({ useVaultUnlocked: () => mockUnlocked }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isLoading: false, hasCompletedOnboarding: true }) }));
jest.mock('../hooks/useDashboardData', () => ({ useDashboardData: () => mockDashboard }));
jest.mock('../lib/runwayStore', () => ({ loadActiveRunwayState: (...args: any[]) => mockRunway(...args) }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: (...args: any[]) => mockSession(...args) } } }));
jest.mock('../lib/siriMailbox', () => ({ readSiriRequest: () => mockMailboxOpen ? mockRequest : null, completeSiriRequest: (...args: any[]) => mockComplete(...args) }));
jest.mock('../lib/siriActions', () => ({ performSiriAction: (...args: any[]) => mockAction(...args) }));

beforeEach(() => {
    jest.clearAllMocks();
    mockRequest.id = `12345678-1234-1234-1234-${String(++requestNumber).padStart(12, '0')}`;
    mockRequest.action = 'safe-to-spend'; mockMailboxOpen = true;
    mockUnlocked = true; mockUser = { id: 'user-1' };
    mockRequest.expiresAt = Date.now() + 55000;
    mockDashboard = { data: { safeToSpend: 12.5, dailyAllowance: 30, todaySpending: 17.5, currencyCode: 'GBP' }, loading: false, error: null, lastFetchedAtRef: { current: Date.now() } };
    mockRunway.mockResolvedValue(null);
    mockSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
});

it('speaks the remaining balance, not the original allowance', async () => {
    render(<SiriActionRoute />);
    await act(async () => {});
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'You have 12.50 British pounds left in your daily safe to spend today.');
});
it('uses the active runway figure and currency', async () => {
    mockRunway.mockResolvedValue({ todaySafeToSpend: 7.125, currency: 'OMR' });
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete.mock.calls[0][1]).toContain('7.125 Omani rials');
});
it('reports no allowance left without a negative amount', async () => {
    mockDashboard.data.safeToSpend = 0;
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete.mock.calls[0][1]).toBe('You have no daily safe to spend left today.');
});
it('does not read a cached fallback as a fresh balance', async () => {
    mockDashboard.lastFetchedAtRef.current = null;
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete.mock.calls[0][1]).toContain('could not refresh');
});
it('fails closed when the runway lookup fails', async () => {
    mockRunway.mockRejectedValue(new Error('offline'));
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete.mock.calls[0][1]).toContain('could not refresh');
});
it('waits for vault unlock', async () => {
    mockUnlocked = false;
    const screen = render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete).not.toHaveBeenCalled();
    expect(mockRunway).not.toHaveBeenCalled();
    mockUnlocked = true; screen.rerender(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete).toHaveBeenCalled();
});
it('asks signed-out users to sign in instead of loading finances', async () => {
    mockUser = null;
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete.mock.calls[0][1]).toContain('sign in');
    expect(mockRunway).not.toHaveBeenCalled();
});
it('does not disclose a balance after an account switch', async () => {
    mockSession.mockResolvedValue({ data: { session: { user: { id: 'user-2' } } } });
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete).not.toHaveBeenCalled();
});

it('waits for Siri acknowledgement and foreground activation before starting Solon', async () => {
    jest.useFakeTimers();
    const previousState = AppState.currentState;
    try {
        AppState.currentState = 'inactive';
        mockRequest.action = 'call-solon';
        mockAction.mockResolvedValue({ reply: 'Calling Solon.', route: '/solon-call?freeCall=1' });
        render(<SiriActionRoute />); await act(async () => {});
        expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'Calling Solon.');
        mockMailboxOpen = false;
        act(() => jest.advanceTimersByTime(300));
        expect(mockReplace).not.toHaveBeenCalled();
        AppState.currentState = 'active';
        act(() => jest.advanceTimersByTime(300));
        expect(mockReplace).toHaveBeenCalledWith('/solon-call?freeCall=1');
    } finally {
        AppState.currentState = previousState;
        jest.useRealTimers();
    }
});

it.each(['locked', 'switched', 'unmounted'])('cancels the Solon handoff when %s', async reason => {
    jest.useFakeTimers();
    const previousState = AppState.currentState;
    try {
        AppState.currentState = 'inactive';
        mockRequest.action = 'call-solon';
        mockAction.mockResolvedValue({ reply: 'Calling Solon.', route: '/solon-call' });
        const screen = render(<SiriActionRoute />); await act(async () => {});
        if (reason === 'locked') mockUnlocked = false;
        if (reason === 'switched') mockUser = { id: 'user-2' };
        if (reason === 'unmounted') screen.unmount();
        else screen.rerender(<SiriActionRoute />);
        mockMailboxOpen = false;
        AppState.currentState = 'active';
        act(() => jest.advanceTimersByTime(600));
        expect(mockReplace).not.toHaveBeenCalled();
    } finally {
        AppState.currentState = previousState;
        jest.useRealTimers();
    }
});
