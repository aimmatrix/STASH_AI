/**
 * __tests__/proWelcomeHostFirstDays.test.tsx
 *
 * Quiet first days (D5) for the Pro welcome: an account under 72h is Pro
 * through a promo or gift, so the "Welcome to Pro" backfill is retired for it
 * (marked seen) instead of landing as a surprise on day 3. A real purchase
 * still celebrates. The retire must:
 *   - be unconditional: no seen-read first, because that read fails closed
 *     offline and would skip the retire (markProWelcomeSeen writes the local
 *     flag before the DB row, so the retire holds offline);
 *   - run once per session PER ACCOUNT: the host outlives sign-out, so a
 *     second account signing in without a cold start is retired too;
 *   - never show the backfill, and leave the live purchase trigger alone.
 * After the first days the backfill path runs as before, also per account.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import type { ProWelcomePayload } from '../lib/proWelcome';

const mockAuth = {
    user: { id: 'user-1' } as { id: string } | null,
    avatarUrl: null,
    username: null,
    nickname: 'Sam',
    hasCompletedOnboarding: true as boolean | null,
};
const mockPro = { viewerIsPro: true };
const mockFirstDays = { value: true };
const mockQuietDays = { value: false };
const mockShouldBackfill = jest.fn<Promise<boolean>, [string]>();
const mockMarkSeen = jest.fn<Promise<void>, [string, string]>();
const mockConsume = jest.fn<Promise<ProWelcomePayload | null>, []>();
const mockShown = jest.fn();
let mockDue: ((p: ProWelcomePayload) => void) | null = null;

jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../hooks/useInFirstDays', () => ({ useInFirstDays: () => mockFirstDays.value }));
jest.mock('../hooks/useInQuietDays', () => ({ useInQuietDays: () => mockFirstDays.value || mockQuietDays.value }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        proWelcomeShown: (p: unknown) => mockShown(p),
        proWelcomeDismissed: jest.fn(),
    },
}));
jest.mock('../lib/supabase', () => {
    const builder: Record<string, unknown> = {};
    builder.select = () => builder;
    builder.eq = () => builder;
    builder.maybeSingle = async () => ({ data: { full_name: 'Sam Doe' }, error: null });
    return { supabase: { from: () => builder } };
});
jest.mock('../lib/proWelcome', () => ({
    consumeUnseenProWelcome: () => mockConsume(),
    markProWelcomeSeen: (userId: string, reason: string) => mockMarkSeen(userId, reason),
    onProWelcomeDue: (cb: (p: ProWelcomePayload) => void) => {
        mockDue = cb;
        return () => { mockDue = null; };
    },
    shouldBackfillProWelcome: (userId: string) => mockShouldBackfill(userId),
}));
jest.mock('../components/pro/ProWelcomeModal', () => {
    const { Text } = jest.requireActual('react-native');
    return {
        ProWelcomeModal: ({ visible }: { visible: boolean }) => (visible ? <Text testID="pro-welcome-modal">welcome</Text> : null),
    };
});

import { ProWelcomeHost, chooseProWelcomeName } from '../components/pro/ProWelcomeHost';

async function flush() {
    for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
}

async function renderHost(enabled = true) {
    const screen = render(<ProWelcomeHost enabled={enabled} />);
    await flush();
    return screen;
}

beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.user = { id: 'user-1' };
    mockAuth.hasCompletedOnboarding = true;
    mockPro.viewerIsPro = true;
    mockFirstDays.value = true;
    mockDue = null;
    mockShouldBackfill.mockResolvedValue(true);
    mockMarkSeen.mockResolvedValue(undefined);
    mockConsume.mockResolvedValue(null);
});

describe('ProWelcomeHost in the first days (D5)', () => {
    it('retires the backfill without reading the seen state, and never shows it', async () => {
        const screen = await renderHost();
        expect(mockShouldBackfill).not.toHaveBeenCalled();
        expect(mockMarkSeen).toHaveBeenCalledTimes(1);
        expect(mockMarkSeen).toHaveBeenCalledWith('user-1', 'dismissed');
        expect(screen.queryByTestId('pro-welcome-modal')).toBeNull();
        expect(mockShown).not.toHaveBeenCalled();
    });

    it('writes once per session when the effect re-runs for the same account', async () => {
        const screen = await renderHost();
        screen.rerender(<ProWelcomeHost enabled={false} />);
        await flush();
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        mockPro.viewerIsPro = false;
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        mockPro.viewerIsPro = true;
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        expect(mockMarkSeen).toHaveBeenCalledTimes(1);
    });

    it('retires a second account that signs in without a cold start', async () => {
        const screen = await renderHost();
        mockAuth.user = null;
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        mockAuth.user = { id: 'user-2' };
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        expect(mockMarkSeen).toHaveBeenCalledTimes(2);
        expect(mockMarkSeen).toHaveBeenLastCalledWith('user-2', 'dismissed');
        expect(screen.queryByTestId('pro-welcome-modal')).toBeNull();
    });

    it('swallows a failed write', async () => {
        mockMarkSeen.mockRejectedValue(new Error('offline'));
        const screen = await renderHost();
        expect(mockMarkSeen).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId('pro-welcome-modal')).toBeNull();
    });

    it('still celebrates a live purchase', async () => {
        const screen = await renderHost();
        expect(mockDue).not.toBeNull();
        await act(async () => { mockDue?.({ trigger: 'purchase', arm: 'default' }); });
        await flush();
        expect(screen.getByTestId('pro-welcome-modal')).toBeTruthy();
        expect(mockShown).toHaveBeenCalledWith({ trigger: 'purchase', arm: 'default' });
    });

    it("leaves a celebration shown this session to record its own reason", async () => {
        mockPro.viewerIsPro = false;
        const screen = await renderHost();
        await act(async () => { mockDue?.({ trigger: 'purchase', arm: 'default' }); });
        await flush();
        expect(screen.getByTestId('pro-welcome-modal')).toBeTruthy();
        // The purchase lands and Pro status catches up.
        mockPro.viewerIsPro = true;
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });

    it('does nothing for a free account', async () => {
        mockPro.viewerIsPro = false;
        await renderHost();
        expect(mockShouldBackfill).not.toHaveBeenCalled();
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });
});

describe('ProWelcomeHost after the first days', () => {
    beforeEach(() => { mockFirstDays.value = false; mockQuietDays.value = false; });

    it('waits, without retiring it, while the account has under 5 active days (plan D3)', async () => {
        mockQuietDays.value = true;
        const screen = await renderHost();
        expect(screen.queryByTestId('pro-welcome-modal')).toBeNull();
        expect(mockShouldBackfill).not.toHaveBeenCalled();
        expect(mockMarkSeen).not.toHaveBeenCalled();
        // The fifth active day: the same mount now runs the backfill.
        mockQuietDays.value = false;
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        expect(mockShouldBackfill).toHaveBeenCalledWith('user-1');
    });

    it('shows the backfill celebration and leaves the seen-stamp to the dismiss', async () => {
        const screen = await renderHost();
        expect(screen.getByTestId('pro-welcome-modal')).toBeTruthy();
        expect(mockShown).toHaveBeenCalledWith({ trigger: 'backfill', arm: undefined });
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });

    it('shows nothing when the celebration was already seen', async () => {
        mockShouldBackfill.mockResolvedValue(false);
        const screen = await renderHost();
        expect(screen.queryByTestId('pro-welcome-modal')).toBeNull();
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });

    it('checks a second account that signs in without a cold start', async () => {
        mockShouldBackfill.mockResolvedValue(false);
        const screen = await renderHost();
        mockAuth.user = { id: 'user-2' };
        screen.rerender(<ProWelcomeHost enabled />);
        await flush();
        expect(mockShouldBackfill).toHaveBeenCalledTimes(2);
        expect(mockShouldBackfill).toHaveBeenLastCalledWith('user-2');
    });
});

describe('Pro welcome name (one preferred name)', () => {
    it('nickname wins, capitalised', () => {
        expect(chooseProWelcomeName({ nickname: 'sunny', full_name: 'Sam Doe' })).toBe('Sunny');
    });
    it('falls back to the first word of full_name', () => {
        expect(chooseProWelcomeName({ nickname: null, full_name: 'sam doe' })).toBe('Sam');
    });
    it('keeps the layout guard: names over 14 characters become null', () => {
        expect(chooseProWelcomeName({ nickname: 'Bartholomew-Alexander' })).toBeNull();
    });
    it('gives null for no name, and never reads a username', () => {
        expect(chooseProWelcomeName({ nickname: null, full_name: null })).toBeNull();
        expect(chooseProWelcomeName({ nickname: null, full_name: null, username: 'handle' } as never)).toBeNull();
        expect(chooseProWelcomeName(null)).toBeNull();
    });
});
