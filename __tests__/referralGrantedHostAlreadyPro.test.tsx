import React from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { ReferralGrantedHost } from '../components/referral/ReferralGrantedHost';
import { consumeUnseenReferralGrant } from '../lib/referral';

// A referred user who already bought (e.g. the GBP 3.99 month at onboarding) must not
// be offered the free-week App Store code: it is new-subscribers-only and Apple rejects
// it. The host decides the variant at RENDER time from the loaded Pro status; it must
// never refuse the grant itself (the replay path has already removed the stored key).

let mockIsPro = false;
let mockProLoading = false;
const mockOpenPaywall = jest.fn();
const mockRefresh = jest.fn();
const mockSavePending = jest.fn().mockResolvedValue(undefined);
const mockWatch = jest.fn(() => jest.fn());
const trial = { kind: 'trial' as const, trialDays: 7, userId: 'u1' };

jest.mock('lucide-react-native', () => {
    const { View } = require('react-native');
    return { Gift: View, X: View };
});
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('react-native-purchases', () => ({ PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL' } }));
jest.mock('../lib/subscription', () => ({ getCurrentOffering: jest.fn().mockResolvedValue(null), isExpoGo: false }));
jest.mock('../lib/proOfferLoad', () => ({ loadProOffer: jest.fn().mockResolvedValue(null) }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, isLoading: false }) }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({
        openPaywall: mockOpenPaywall,
        refreshProStatus: mockRefresh,
        viewerIsPro: mockIsPro,
        proStatusLoading: mockProLoading,
    }),
}));
jest.mock('../lib/pendingReferralRedemption', () => ({
    savePendingRedemption: (...args: unknown[]) => mockSavePending(...args),
    clearPendingRedemption: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/referralOfferRedeem', () => ({ watchOfferCodeRedemption: (...args: unknown[]) => (mockWatch as any)(...args) }));
jest.mock('../lib/referral', () => ({
    consumeUnseenReferralGrant: jest.fn(),
    consumeUnseenReferralFailure: jest.fn().mockResolvedValue(null),
    onReferralGranted: jest.fn(() => jest.fn()),
    onReferralFailed: jest.fn(() => jest.fn()),
}));

const consume = consumeUnseenReferralGrant as jest.Mock;
const realOS = Platform.OS;
const platform = (os: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
afterAll(() => platform(realOS));

const THANKS = "Thanks for joining with a friend's invite!";
let open: jest.SpyInstance;
beforeEach(() => {
    jest.clearAllMocks();
    mockIsPro = false;
    mockProLoading = false;
    platform('ios');
    consume.mockResolvedValue(trial);
    open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
});
afterEach(() => open.mockRestore());

it('an already-Pro referred user gets the plain thank-you: no free week, no offer code, no paywall', async () => {
    mockIsPro = true;
    const screen = render(<ReferralGrantedHost />);
    expect(await screen.findByText(THANKS)).toBeTruthy();
    expect(screen.queryByText(/free week|Start my free week|Try Pro free|View Pro plans/)).toBeNull();
    fireEvent.press(screen.getByText('Awesome'));
    expect(open).not.toHaveBeenCalled();
    expect(mockOpenPaywall).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText(THANKS)).toBeNull());
});

it('a referred user without Pro keeps the free-week offer code, unchanged', async () => {
    const screen = render(<ReferralGrantedHost />);
    expect(await screen.findByText('Start my free week')).toBeTruthy();
    expect(screen.queryByText(THANKS)).toBeNull();
    fireEvent.press(screen.getByText('Start my free week'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(expect.stringContaining('STASHFRIENDWEEK')));
    expect(mockSavePending).toHaveBeenCalledWith('u1', false);
});

it('a status that has not loaded yet never eats the grant: it shows, then becomes the thank-you once loaded as Pro', async () => {
    mockProLoading = true;
    const screen = render(<ReferralGrantedHost />);
    // The stored grant is consumed (and its key removed) before the host knows the status.
    expect(await screen.findByText('Start my free week')).toBeTruthy();
    expect(consume).toHaveBeenCalledTimes(1);
    mockProLoading = false;
    mockIsPro = true;
    screen.rerender(<ReferralGrantedHost />);
    expect(await screen.findByText(THANKS)).toBeTruthy();
    expect(screen.queryByText('Start my free week')).toBeNull();
});

it('Pro that appears while THIS invitation is being redeemed is not mistaken for an already-Pro account', async () => {
    let appState!: Parameters<typeof AppState.addEventListener>[1];
    const listener = jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, cb) => {
        if (!appState) appState = cb;
        return { remove: jest.fn() };
    });
    const screen = render(<ReferralGrantedHost />);
    const start = await screen.findByText('Start my free week');
    await act(async () => { fireEvent.press(start); });
    await waitFor(() => expect(open).toHaveBeenCalled());
    // Back from Apple's sheet; RevenueCat reports Pro before the bounded watch has confirmed.
    act(() => appState('active'));
    expect(mockWatch).toHaveBeenCalledTimes(1);
    mockIsPro = true;
    screen.rerender(<ReferralGrantedHost />);
    expect(screen.queryByText(THANKS)).toBeNull();
    expect(screen.getByText('Start my free week')).toBeTruthy();
    listener.mockRestore();
});
