// The Pro "hint" tile is layout-only, but it must only ever be written from a
// successful entitlement read that belongs to the CURRENT user.
import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import { ProStatusProvider } from '../context/ProStatusContext';

const mockSetCachedTile = jest.fn();
const mockGetSubscriptionStatus = jest.fn();
let mockUser: { id: string } | null = null;

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: (...args: unknown[]) => mockGetSubscriptionStatus(...args),
}));
jest.mock('../lib/subscriptionEvents', () => ({ subscribeToSubscriptionChanges: () => () => {} }));
jest.mock('../components/ProPaywallModal', () => ({ ProPaywallModal: () => null }));
jest.mock('../lib/access/accessGateRegistry', () => ({
    openAccessFor: jest.fn(),
    paywallRedirectsToAccess: () => false,
}));
jest.mock('../lib/tileCache', () => ({
    getCachedTile: jest.fn().mockResolvedValue(null),
    setCachedTile: (...args: unknown[]) => mockSetCachedTile(...args),
}));


const ok = (isPro: boolean) => ({ isPro, expiresAt: null, customerInfo: null, source: 'revenuecat', lifetime: false });
const tick = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const pro = (writes = mockSetCachedTile.mock.calls) => writes.map(([, userId, value]) => `${userId}:${value}`);

function mountProvider() {
    return render(<ProStatusProvider><></></ProStatusProvider>);
}

beforeEach(() => {
    jest.clearAllMocks();
    mockUser = null;
});

test('writes the hint from a successful read for the signed-in user', async () => {
    mockUser = { id: 'A' };
    mockGetSubscriptionStatus.mockResolvedValue(ok(true));
    mountProvider();
    await waitFor(() => expect(pro()).toEqual(['A:true']));
});

test('does not write the previous user\'s Pro value for the next user', async () => {
    mockUser = { id: 'A' };
    mockGetSubscriptionStatus.mockResolvedValue(ok(true));
    const view = mountProvider();
    await waitFor(() => expect(pro()).toEqual(['A:true']));

    // B signs in; B's read is slow, so for a while only A's old value exists.
    let resolveB: (v: unknown) => void = () => {};
    mockGetSubscriptionStatus.mockImplementation(() => new Promise((r) => { resolveB = r; }));
    mockUser = { id: 'B' };
    view.rerender(<ProStatusProvider><></></ProStatusProvider>);
    await tick();
    expect(pro().some((w) => w.startsWith('B:'))).toBe(false);

    await act(async () => { resolveB(ok(false)); });
    await waitFor(() => expect(pro()).toContain('B:false'));
    expect(pro()).not.toContain('B:true');
});

test('a late read that resolves after the user changed is dropped', async () => {
    mockUser = { id: 'A' };
    let resolveA: (v: unknown) => void = () => {};
    mockGetSubscriptionStatus.mockImplementationOnce(() => new Promise((r) => { resolveA = r; }));
    const view = mountProvider();
    mockGetSubscriptionStatus.mockResolvedValue(ok(false));
    mockUser = { id: 'B' };
    view.rerender(<ProStatusProvider><></></ProStatusProvider>);
    await waitFor(() => expect(pro()).toContain('B:false'));
    await act(async () => { resolveA(ok(true)); });
    expect(pro()).not.toContain('A:true');
    expect(pro()).not.toContain('B:true');
});

test('a failed read (thrown or unavailable) never writes pro_hint=false', async () => {
    mockUser = { id: 'A' };
    mockGetSubscriptionStatus.mockRejectedValue(new Error('offline'));
    const view = mountProvider();
    await tick();
    expect(mockSetCachedTile).not.toHaveBeenCalled();

    mockGetSubscriptionStatus.mockResolvedValue({ ...ok(false), source: 'unavailable' });
    mockUser = { id: 'A' };
    view.unmount();
    mountProvider();
    await tick();
    expect(mockSetCachedTile).not.toHaveBeenCalled();
});
