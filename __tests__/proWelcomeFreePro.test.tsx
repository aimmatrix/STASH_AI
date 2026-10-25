/**
 * __tests__/proWelcomeFreePro.test.tsx
 *
 * Free Pro from the 14-day pilot is Pro without a purchase (P-G16): the
 * "Welcome to Pro" backfill, which celebrates an account that is already Pro,
 * must not fire during the free days — and not in the moment before the phase is
 * known, when the grant is already mirrored into the profile. It is not
 * retired either (a later subscriber still gets it); a real purchase still
 * celebrates through the live trigger.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import type { ProWelcomePayload } from '../lib/proWelcome';

const mockAuth = { user: { id: 'user-1' }, avatarUrl: null, username: null, nickname: 'Sam', hasCompletedOnboarding: true as boolean | null };
const mockPro = { viewerIsPro: true };
let mockAccess = { enabled: true, phase: 'active' };
const mockShouldBackfill = jest.fn<Promise<boolean>, [string]>();
const mockMarkSeen = jest.fn<Promise<void>, [string, string]>();
const mockShown = jest.fn();
let mockDue: ((p: ProWelcomePayload) => void) | null = null;

jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../context/accessValue', () => ({ useAccess: () => mockAccess }));
jest.mock('../hooks/useInFirstDays', () => ({ useInFirstDays: () => false }));
jest.mock('../hooks/useInQuietDays', () => ({ useInQuietDays: () => false }));
jest.mock('../lib/analytics', () => ({ Analytics: { proWelcomeShown: (p: unknown) => mockShown(p), proWelcomeDismissed: jest.fn() } }));
jest.mock('../lib/supabase', () => {
    const builder: Record<string, unknown> = {};
    builder.select = () => builder;
    builder.eq = () => builder;
    builder.maybeSingle = async () => ({ data: { full_name: 'Sam Doe' }, error: null });
    return { supabase: { from: () => builder } };
});
jest.mock('../lib/proWelcome', () => ({
    consumeUnseenProWelcome: async () => null,
    markProWelcomeSeen: (userId: string, reason: string) => mockMarkSeen(userId, reason),
    onProWelcomeDue: (cb: (p: ProWelcomePayload) => void) => { mockDue = cb; return () => { mockDue = null; }; },
    shouldBackfillProWelcome: (userId: string) => mockShouldBackfill(userId),
}));
jest.mock('../components/pro/ProWelcomeModal', () => {
    const { Text } = jest.requireActual('react-native');
    return { ProWelcomeModal: ({ visible }: { visible: boolean }) => (visible ? <Text testID="pro-welcome-modal">welcome</Text> : null) };
});

import { ProWelcomeHost } from '../components/pro/ProWelcomeHost';

async function flush() {
    for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
}

beforeEach(() => {
    jest.clearAllMocks();
    mockPro.viewerIsPro = true;
    mockAccess = { enabled: true, phase: 'active' };
    mockDue = null;
    mockShouldBackfill.mockResolvedValue(true);
    mockMarkSeen.mockResolvedValue(undefined);
});

describe('no backfill celebration on free Pro', () => {
    it.each(['active', 'ending_soon', 'loading'])('%s: the backfill is not even checked, and nothing is retired', async phase => {
        mockAccess = { enabled: true, phase };
        const screen = render(<ProWelcomeHost enabled />);
        await flush();
        expect(mockShouldBackfill).not.toHaveBeenCalled();
        expect(mockMarkSeen).not.toHaveBeenCalled();
        expect(screen.queryByTestId('pro-welcome-modal')).toBeNull();
    });

    it('it runs once the free days are behind them (a subscriber, or no longer in the pilot)', async () => {
        const screen = render(<ProWelcomeHost enabled />);
        await flush();
        expect(mockShouldBackfill).not.toHaveBeenCalled();
        mockAccess = { enabled: true, phase: 'subscribed' };
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        expect(mockShouldBackfill).toHaveBeenCalledWith('user-1');
        expect(screen.getByTestId('pro-welcome-modal')).toBeTruthy();
    });

    it('with the pilot off nothing changes: the backfill runs as before', async () => {
        mockAccess = { enabled: false, phase: 'not_in_pilot' };
        const screen = render(<ProWelcomeHost enabled />);
        await flush();
        expect(mockShouldBackfill).toHaveBeenCalledWith('user-1');
        expect(screen.getByTestId('pro-welcome-modal')).toBeTruthy();
    });

    it('a real purchase during the free days still celebrates (the live trigger is not the backfill)', async () => {
        const screen = render(<ProWelcomeHost enabled />);
        await flush();
        await act(async () => { mockDue?.({ trigger: 'purchase' } as ProWelcomePayload); });
        await flush();
        expect(screen.getByTestId('pro-welcome-modal')).toBeTruthy();
    });
});
