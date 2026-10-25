/**
 * __tests__/referralHostFreePro.test.tsx
 *
 * The 14-day free Pro needs no card; the referral invitation (components/referral/
 * ReferralGrantedHost) is a 7-day, card-backed trial. While the pilot is in play
 * the second offer would contradict the first (GAP O-G08), so the host neither
 * shows nor consumes it, and it appears normally for an account outside the
 * pilot. "In play" means the free Pro is coming or running (F8): the first read,
 * a start that is pending or armed, eligible, not started, active, ending soon.
 * Once the free Pro has EXPIRED there is nothing left to contradict, so the
 * invitation is released.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

let mockAccess: { enabled: boolean; phase: string; startPending?: boolean; autoStartArmed?: boolean } = { enabled: true, phase: 'active' };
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
jest.mock('../context/accessValue', () => ({ useAccess: () => mockAccess }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ openPaywall: jest.fn(), refreshProStatus: jest.fn(), viewerIsPro: false, proStatusLoading: false }),
}));
jest.mock('../lib/pendingReferralRedemption', () => ({ savePendingRedemption: jest.fn(), clearPendingRedemption: jest.fn() }));
jest.mock('../lib/referralOfferRedeem', () => ({ watchOfferCodeRedemption: jest.fn(() => jest.fn()) }));
jest.mock('../lib/referral', () => ({
    consumeUnseenReferralGrant: jest.fn(),
    consumeUnseenReferralFailure: jest.fn().mockResolvedValue(null),
    onReferralGranted: jest.fn(() => jest.fn()),
    onReferralFailed: jest.fn(() => jest.fn()),
}));

import { ReferralGrantedHost } from '../components/referral/ReferralGrantedHost';
import { consumeUnseenReferralGrant } from '../lib/referral';

const consume = consumeUnseenReferralGrant as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    consume.mockResolvedValue(trial);
});

it.each(['active', 'ending_soon', 'eligible', 'not_started', 'loading'])('%s: the card-backed trial is neither shown nor consumed', async phase => {
    mockAccess = { enabled: true, phase };
    const screen = render(<ReferralGrantedHost />);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(consume).not.toHaveBeenCalled();
    expect(screen.queryByText('Start my free week')).toBeNull();
});

it.each([
    ['a start that is still pending (the phase reads legacy while it waits)', { enabled: true, phase: 'not_in_pilot', startPending: true }],
    ['a start that is armed', { enabled: true, phase: 'not_in_pilot', autoStartArmed: true }],
    ['a pending read even on the expiry phase', { enabled: true, phase: 'expired', startPending: true }],
])('%s: the invitation is held, not shown and not consumed', async (_name, access) => {
    mockAccess = access;
    const screen = render(<ReferralGrantedHost />);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(consume).not.toHaveBeenCalled();
    expect(screen.queryByText('Start my free week')).toBeNull();
});

it('expired: the free Pro is over, so the invitation is released and shown', async () => {
    mockAccess = { enabled: true, phase: 'expired' };
    const screen = render(<ReferralGrantedHost />);
    expect(await screen.findByText('Start my free week')).toBeTruthy();
    expect(consume).toHaveBeenCalledTimes(1);
});

it('it is released the moment the free Pro expires, because it was never consumed while it ran', async () => {
    mockAccess = { enabled: true, phase: 'ending_soon' };
    const screen = render(<ReferralGrantedHost />);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(consume).not.toHaveBeenCalled();
    mockAccess = { enabled: true, phase: 'expired' };
    screen.rerender(<ReferralGrantedHost />);
    expect(await screen.findByText('Start my free week')).toBeTruthy();
    expect(consume).toHaveBeenCalledTimes(1);
});

it('it appears once the pilot is out of play, because it was never consumed', async () => {
    mockAccess = { enabled: true, phase: 'active' };
    const screen = render(<ReferralGrantedHost />);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(consume).not.toHaveBeenCalled();
    mockAccess = { enabled: true, phase: 'not_in_pilot' };
    screen.rerender(<ReferralGrantedHost />);
    expect(await screen.findByText('Start my free week')).toBeTruthy();
    expect(consume).toHaveBeenCalledTimes(1);
});

it.each([
    ['the pilot off', { enabled: false, phase: 'not_in_pilot' }],
    ['an account outside the pilot', { enabled: true, phase: 'not_in_pilot' }],
    ['a subscriber', { enabled: true, phase: 'subscribed' }],
])('%s: the invitation shows as before', async (_name, access) => {
    mockAccess = access;
    const screen = render(<ReferralGrantedHost />);
    expect(await screen.findByText('Start my free week')).toBeTruthy();
});
