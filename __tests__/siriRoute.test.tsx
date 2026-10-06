import React from 'react';
import { AppState } from 'react-native';
import { act, render } from '@testing-library/react-native';
import SiriActionRoute from '../app/siri-action';
import { consumeVoiceExpenseLaunch } from '../lib/voiceExpenseLaunch';

const mockRequest: { id: string; action: string; text: string; expiresAt: number; protocol?: number } = { id: '12345678-1234-1234-1234-123456789012', action: 'safe-to-spend', text: '', expiresAt: Date.now() + 55000, protocol: 2 };
const mockComplete = jest.fn().mockReturnValue(true);
const mockReplace = jest.fn();
const mockRouter = { replace: mockReplace };
const mockRunway = jest.fn();
const mockSession = jest.fn();
const mockAction = jest.fn();
const mockConsumeAcknowledgement = jest.fn();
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
jest.mock('../lib/siriMailbox', () => ({ readSiriRequest: () => mockMailboxOpen ? mockRequest : null, completeSiriRequest: (...args: any[]) => mockComplete(...args), consumeSiriAcknowledgement: (...args: any[]) => mockConsumeAcknowledgement(...args) }));
jest.mock('../lib/siriActions', () => ({ performSiriAction: (...args: any[]) => mockAction(...args) }));

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockConsumeAcknowledgement.mockReturnValue(true);
    mockRequest.id = `12345678-1234-1234-1234-${String(++requestNumber).padStart(12, '0')}`;
    mockRequest.action = 'safe-to-spend'; mockMailboxOpen = true; mockRequest.protocol = 2;
    mockUnlocked = true; mockUser = { id: 'user-1' };
    mockRequest.expiresAt = Date.now() + 55000;
    mockDashboard = { data: { safeToSpend: 12.5, dailyAllowance: 30, todaySpending: 17.5, currencyCode: 'GBP' }, loading: false, error: null, lastFetchedAtRef: { current: Date.now() } };
    mockRunway.mockResolvedValue(null);
    mockSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
});

afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

it('authorizes direct dictation only after native acknowledgement and foreground activation', async () => {
    const previousState = AppState.currentState;
    try {
        AppState.currentState = 'active';
        mockRequest.action = 'dictate-expense';
        mockAction.mockResolvedValue({ reply: 'Opening voice logging.', route: '/voice-expense' });
        mockConsumeAcknowledgement.mockReturnValue(false);
        render(<SiriActionRoute />); await act(async () => {});
        mockMailboxOpen = false;
        act(() => jest.advanceTimersByTime(300));
        expect(mockReplace).not.toHaveBeenCalled();
        expect(consumeVoiceExpenseLaunch(mockRequest.id, 'user-1')).toBe(false);
        mockConsumeAcknowledgement.mockReturnValue(true);
        act(() => jest.advanceTimersByTime(300));
        expect(mockReplace).toHaveBeenCalledWith({ pathname: '/voice-expense', params: { requestId: mockRequest.id } });
        expect(consumeVoiceExpenseLaunch(mockRequest.id, 'user-1')).toBe(true);
        expect(consumeVoiceExpenseLaunch(mockRequest.id, 'user-1')).toBe(false);
    } finally { AppState.currentState = previousState; }
});

it('keeps the handoff working for native builds that predate the acknowledgement', async () => {
    const previousState = AppState.currentState;
    try {
        AppState.currentState = 'active';
        mockRequest.action = 'dictate-expense';
        delete mockRequest.protocol;
        mockAction.mockResolvedValue({ reply: 'Opening voice logging.', route: '/voice-expense' });
        mockConsumeAcknowledgement.mockReturnValue(false);
        render(<SiriActionRoute />); await act(async () => {});
        act(() => jest.advanceTimersByTime(300));
        expect(mockReplace).not.toHaveBeenCalled();
        mockMailboxOpen = false;
        act(() => jest.advanceTimersByTime(300));
        expect(mockReplace).toHaveBeenCalledWith({ pathname: '/voice-expense', params: { requestId: mockRequest.id } });
        expect(mockConsumeAcknowledgement).not.toHaveBeenCalled();
    } finally { AppState.currentState = previousState; }
});

it('does not offer Continue to Stash while Siri is still handing off', async () => {
    const previousState = AppState.currentState;
    try {
        AppState.currentState = 'active';
        mockRequest.action = 'dictate-expense';
        mockAction.mockResolvedValue({ reply: 'Opening voice logging.', route: '/voice-expense' });
        mockConsumeAcknowledgement.mockReturnValue(false);
        const screen = render(<SiriActionRoute />); await act(async () => {});
        expect(screen.getByText('Opening voice logging.')).toBeTruthy();
        expect(screen.queryByText('Continue to Stash')).toBeNull();
        act(() => jest.advanceTimersByTime(10_300));
        expect(screen.getByText('Continue to Stash')).toBeTruthy();
        expect(mockReplace).not.toHaveBeenCalled();
    } finally { AppState.currentState = previousState; }
});

it('speaks the remaining balance, not the original allowance', async () => {
    render(<SiriActionRoute />);
    await act(async () => {});
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'You have 12.50 British pounds left in your daily safe to spend today.');
});
it('speaks the week (and its daily average) when the dashboard has a weekly figure', async () => {
    mockDashboard.data.weekly = {
        left: 160, spent: 50, total: 210, progress: 160 / 210, daysLeft: 4, endsAtPayday: false,
        perDay: 40, nextWeek: null, noAllowance: false, poolLeft: 670, cycleDaysAfter: 17,
    };
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id,
        'You have 160.00 British pounds left to spend this week, about 40.00 British pounds a day until Sunday.');
});
it('an active runway is per day, so it keeps the daily sentence even with a weekly figure around', async () => {
    mockDashboard.data.weekly = {
        left: 160, spent: 50, total: 210, progress: 160 / 210, daysLeft: 4, endsAtPayday: false,
        perDay: 40, nextWeek: null, noAllowance: false, poolLeft: 670, cycleDaysAfter: 17,
    };
    mockRunway.mockResolvedValue({ todaySafeToSpend: 7.125, currency: 'OMR', isExpired: false, daysLeft: 3 });
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete.mock.calls[0][1]).toBe('You have 7.125 Omani rials left in your daily safe to spend today.');
});
it('uses the active runway figure and currency', async () => {
    mockRunway.mockResolvedValue({ todaySafeToSpend: 7.125, currency: 'OMR', isExpired: false, daysLeft: 3 });
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete.mock.calls[0][1]).toContain('7.125 Omani rials');
});
it('does not use an expired runway zero in place of the dashboard balance', async () => {
    mockRunway.mockResolvedValue({ todaySafeToSpend: 0, currency: 'OMR', isExpired: true, daysLeft: 0 });
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'You have 12.50 British pounds left in your daily safe to spend today.');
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
it('does not disclose a claimed safe-to-spend request after remounting under another account', async () => {
    const first = render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete).toHaveBeenCalledTimes(1);
    first.unmount();
    jest.clearAllMocks();
    mockUser = { id: 'user-2' };
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'The signed-in account changed. Please ask Siri again.');
    expect(mockRunway).toHaveBeenCalledTimes(0);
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

it('does not start Solon when Siri cancels without consuming its result', async () => {
    const previousState = AppState.currentState;
    try {
        AppState.currentState = 'inactive';
        mockRequest.action = 'call-solon';
        mockAction.mockResolvedValue({ reply: 'Calling Solon.', route: '/solon-call' });
        mockConsumeAcknowledgement.mockReturnValue(false);
        render(<SiriActionRoute />); await act(async () => {});
        mockMailboxOpen = false;
        AppState.currentState = 'active';
        act(() => jest.advanceTimersByTime(600));
        expect(mockReplace).not.toHaveBeenCalled();
    } finally { AppState.currentState = previousState; }
});

it('cancels Solon after a brief vault lock even if unlocked before the next poll', async () => {
    const previousState = AppState.currentState;
    try {
        AppState.currentState = 'inactive';
        mockRequest.action = 'call-solon';
        mockAction.mockResolvedValue({ reply: 'Calling Solon.', route: '/solon-call' });
        const screen = render(<SiriActionRoute />); await act(async () => {});
        mockUnlocked = false; screen.rerender(<SiriActionRoute />);
        mockUnlocked = true; screen.rerender(<SiriActionRoute />);
        mockMailboxOpen = false;
        AppState.currentState = 'active';
        act(() => jest.advanceTimersByTime(600));
        expect(mockReplace).not.toHaveBeenCalled();
    } finally { AppState.currentState = previousState; }
});

it('does not leave a repeated deep link joined to an unmounted operation', async () => {
    mockRequest.action = 'expense';
    let resolveFirst!: (result: any) => void;
    let resolveSecond!: (result: any) => void;
    mockAction.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
        .mockImplementationOnce(() => new Promise(resolve => { resolveSecond = resolve; }));
    const first = render(<SiriActionRoute />); await act(async () => {});
    expect(mockAction).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockAction).toHaveBeenCalledTimes(2);
    await act(async () => { resolveFirst({ reply: 'First result.' }); resolveSecond({ reply: 'Second result.' }); });
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'Second result.');
});

it('does not replay a claimed request into another account after remount', async () => {
    mockRequest.action = 'expense';
    mockAction.mockImplementation(() => new Promise(() => {}));
    const first = render(<SiriActionRoute />); await act(async () => {});
    expect(mockAction).toHaveBeenCalledTimes(1);
    first.unmount();
    mockUser = { id: 'user-2' };
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockAction).toHaveBeenCalledTimes(1);
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'The signed-in account changed. Please ask Siri again.');
});

it('finishes an in-flight request when its signed-in account changes', async () => {
    mockRequest.action = 'expense';
    mockAction.mockImplementation(() => new Promise(() => {}));
    const screen = render(<SiriActionRoute />); await act(async () => {});
    expect(mockAction).toHaveBeenCalledTimes(1);
    mockUser = { id: 'user-2' };
    screen.rerender(<SiriActionRoute />); await act(async () => {});
    expect(mockAction).toHaveBeenCalledTimes(1);
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'The signed-in account changed. Please ask Siri again.');
});

it('returns a generic failure when an action rejects unexpectedly', async () => {
    mockRequest.action = 'expense';
    mockAction.mockRejectedValue(new Error('network'));
    render(<SiriActionRoute />); await act(async () => {});
    expect(mockComplete).toHaveBeenCalledWith(mockRequest.id, 'I could not complete that request. Please check Stash AI and try again.');
});

it('does not start Solon after the native acknowledgement handoff deadline', async () => {
    jest.useFakeTimers();
    const previousState = AppState.currentState;
    try {
        AppState.currentState = 'inactive';
        mockRequest.action = 'call-solon';
        mockAction.mockResolvedValue({ reply: 'Calling Solon.', route: '/solon-call' });
        const screen = render(<SiriActionRoute />); await act(async () => {});
        mockMailboxOpen = false;
        act(() => jest.advanceTimersByTime(10_200));
        expect(mockReplace).not.toHaveBeenCalled();
        expect(screen.getByText('The call could not start while Siri was open. Please try calling Solon again.')).toBeTruthy();
    } finally {
        AppState.currentState = previousState;
        jest.useRealTimers();
    }
});
