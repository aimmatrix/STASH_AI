import React from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import AddFriendScreen from '../app/add-friend/[username]';
import { watchOfferCodeRedemption } from '../lib/referralOfferRedeem';

let mockUser = { id: 'u1' };
let mockProLoading = false;
let mockIsPro = false;
let mockGrant: (payload: unknown) => void;
const mockOpenPaywall = jest.fn();
const mockCancel = jest.fn();
jest.mock('expo-router', () => ({
    useLocalSearchParams: () => ({ username: 'friend', ref: 'ABCD2345' }),
    useRouter: () => ({ back: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser, username: 'me' }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({
    openPaywall: mockOpenPaywall, refreshProStatus: jest.fn(), viewerIsPro: mockIsPro, proStatusLoading: mockProLoading,
}) }));
jest.mock('../hooks/useFriends', () => ({
    findUserByUsername: jest.fn().mockResolvedValue(null), sendFriendRequest: jest.fn(),
}));
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../components/VerifiedBadge', () => ({ VerifiedBadge: () => null }));
jest.mock('../lib/analytics', () => ({ Analytics: { referralLinkOpened: jest.fn() } }));
jest.mock('../lib/proOfferLoad', () => ({ loadProOffer: jest.fn().mockResolvedValue(null) }));
jest.mock('../lib/referralOfferRedeem', () => ({ watchOfferCodeRedemption: jest.fn(() => mockCancel) }));
jest.mock('../lib/referral', () => ({
    captureReferralFromDeepLink: jest.fn(), resolveReferralCode: jest.fn().mockResolvedValue('friend'),
    consumeUnseenReferralGrant: jest.fn().mockResolvedValue(null),
    consumeUnseenReferralFailure: jest.fn().mockResolvedValue(null),
    onReferralGranted: (cb: typeof mockGrant) => { mockGrant = cb; return jest.fn(); },
    onReferralFailed: () => jest.fn(),
}));
const realOS = Platform.OS;
const platform = (os: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
afterAll(() => platform(realOS));
beforeEach(() => { jest.clearAllMocks(); mockUser = { id: 'u1' }; mockProLoading = false; mockIsPro = false; });

it('the direct Android referral opens the paywall from the invitation', async () => {
    platform('android');
    const screen = render(<AddFriendScreen />);
    await act(async () => mockGrant({ kind: 'trial', trialDays: 7, userId: 'u1' }));
    fireEvent.press(screen.getByText('View Pro plans'));
    expect(mockOpenPaywall).toHaveBeenCalledWith('referral');
});

it('the direct iOS referral watches return for the linked account and cancels on account change', async () => {
    platform('ios');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    let appState!: Parameters<typeof AppState.addEventListener>[1];
    const listener = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, cb) => {
        if (!appState) appState = cb;
        return { remove: jest.fn() };
    });
    const screen = render(<AddFriendScreen />);
    await act(async () => mockGrant({ kind: 'trial', trialDays: 7, userId: 'u1' }));
    await act(async () => { fireEvent.press(screen.getByText('Start my free week')); });
    await waitFor(() => expect(open).toHaveBeenCalled());
    act(() => appState('active'));
    expect(watchOfferCodeRedemption).toHaveBeenCalledWith(expect.any(Function), 'u1', expect.any(Function));
    mockUser = { id: 'u2' };
    screen.rerender(<AddFriendScreen />);
    expect(mockCancel).toHaveBeenCalledTimes(1);
    await act(async () => mockGrant({ kind: 'trial', trialDays: 7, userId: 'u1' }));
    expect(screen.queryByText('Start my free week')).toBeNull();
    open.mockRestore(); listener.mockRestore();
});

it('keeps the invitation retryable after an opened Apple sheet returns without a trial', async () => {
    platform('ios');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    let appState!: Parameters<typeof AppState.addEventListener>[1];
    const listener = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, cb) => {
        if (!appState) appState = cb; return { remove: jest.fn() };
    });
    const screen = render(<AddFriendScreen />);
    await act(async () => mockGrant({ kind: 'trial', trialDays: 7, userId: 'u1' }));
    await act(async () => { fireEvent.press(screen.getByText('Start my free week')); });
    act(() => appState('active'));
    // No onFound callback means Apple cancelled/rejected or the receipt is delayed.
    expect(screen.getByText('Start my free week')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByText('Start my free week')); });
    expect(open).toHaveBeenCalledTimes(2);
    expect(mockCancel).toHaveBeenCalled();
    act(() => appState('active'));
    const found = (watchOfferCodeRedemption as jest.Mock).mock.calls[1][0];
    act(() => found());
    expect(screen.queryByText('Start my free week')).toBeNull();
    open.mockRestore(); listener.mockRestore();
});

it('waits for the Pro baseline: a viewer who then loads as Pro gets a plain thank-you and nothing is redeemed', async () => {
    platform('ios');
    mockProLoading = true;
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    let appState!: Parameters<typeof AppState.addEventListener>[1];
    const listener = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, cb) => {
        if (!appState) appState = cb; return { remove: jest.fn() };
    });
    const screen = render(<AddFriendScreen />);
    await act(async () => mockGrant({ kind: 'trial', trialDays: 7, userId: 'u1' }));
    await act(async () => { fireEvent.press(screen.getByText('Start my free week')); });
    expect(open).not.toHaveBeenCalled();
    mockProLoading = false; mockIsPro = true;
    screen.rerender(<AddFriendScreen />);
    // Already Pro once loaded: the App Store free-week code is for new subscribers only,
    // so the card says thanks and offers no redemption (and never a paywall).
    expect(screen.queryByText(/free week|Start my free week/)).toBeNull();
    expect(screen.getByText("Thanks for joining with a friend's invite!")).toBeTruthy();
    fireEvent.press(screen.getByText('Awesome'));
    expect(open).not.toHaveBeenCalled();
    expect(mockOpenPaywall).not.toHaveBeenCalled();
    act(() => appState('active'));
    expect(watchOfferCodeRedemption).not.toHaveBeenCalled();
    open.mockRestore(); listener.mockRestore();
});

it('quietly leaves normal plans one tap away when Apple rejects/cancels or the cap is reached', async () => {
    platform('ios');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    let appState!: Parameters<typeof AppState.addEventListener>[1];
    const listener = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, cb) => {
        if (!appState) appState = cb; return { remove: jest.fn() };
    });
    const screen = render(<AddFriendScreen />);
    await act(async () => mockGrant({ kind: 'trial', trialDays: 7, userId: 'u1' }));
    await act(async () => { fireEvent.press(screen.getByText('Start my free week')); });
    act(() => appState('active'));
    const exhausted = (watchOfferCodeRedemption as jest.Mock).mock.calls[0][2];
    act(() => exhausted());
    expect(screen.queryByText(/free week|free trial/)).toBeNull();
    fireEvent.press(screen.getByText('View Pro plans'));
    expect(mockOpenPaywall).toHaveBeenCalledWith('referral');
    open.mockRestore(); listener.mockRestore();
});
