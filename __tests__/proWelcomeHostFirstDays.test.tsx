/**
 * __tests__/proWelcomeHostFirstDays.test.tsx
 *
 * Quiet first days (D5) for the Pro welcome: an account under 72h is Pro
 * through a promo or gift, so the "Welcome to Pro" backfill is retired for it
 * (marked seen) instead of landing as a surprise on day 3. A real purchase
 * still celebrates. The retire must:
 *   - write at most once per session, and only while the celebration is still
 *     unseen, so it never overwrites an 'acted' row from a real purchase and
 *     costs no DB write per launch;
 *   - never show the backfill;
 *   - leave the live purchase trigger alone.
 * After the first days the backfill path runs as before.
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
const mockShouldBackfill = jest.fn<Promise<boolean>, [string]>();
const mockMarkSeen = jest.fn<Promise<void>, [string, string]>();
const mockConsume = jest.fn<Promise<ProWelcomePayload | null>, []>();
const mockShown = jest.fn();
let mockDue: ((p: ProWelcomePayload) => void) | null = null;

jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../hooks/useInFirstDays', () => ({ useInFirstDays: () => mockFirstDays.value }));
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

import { ProWelcomeHost } from '../components/pro/ProWelcomeHost';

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
    it('retires an unseen celebration once and never shows the backfill', async () => {
        const screen = await renderHost();
        expect(mockShouldBackfill).toHaveBeenCalledWith('user-1');
        expect(mockMarkSeen).toHaveBeenCalledTimes(1);
        expect(mockMarkSeen).toHaveBeenCalledWith('user-1', 'dismissed');
        expect(screen.queryByTestId('pro-welcome-modal')).toBeNull();
        expect(mockShown).not.toHaveBeenCalled();
    });

    it('does not write again when the effect re-runs in the same session', async () => {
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
        expect(mockShouldBackfill).toHaveBeenCalledTimes(1);
        expect(mockMarkSeen).toHaveBeenCalledTimes(1);
    });

    it("never overwrites a seen row (e.g. 'acted' from a day-1 purchase)", async () => {
        mockShouldBackfill.mockResolvedValue(false);
        await renderHost();
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });

    it('swallows a failed seen check without writing', async () => {
        mockShouldBackfill.mockRejectedValue(new Error('offline'));
        await renderHost();
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });

    it('still celebrates a live purchase', async () => {
        const screen = await renderHost();
        expect(mockDue).not.toBeNull();
        await act(async () => { mockDue?.({ trigger: 'purchase', arm: 'default' }); });
        await flush();
        expect(screen.getByTestId('pro-welcome-modal')).toBeTruthy();
        expect(mockShown).toHaveBeenCalledWith({ trigger: 'purchase', arm: 'default' });
    });

    it('does nothing for a free account', async () => {
        mockPro.viewerIsPro = false;
        await renderHost();
        expect(mockShouldBackfill).not.toHaveBeenCalled();
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });
});

describe('ProWelcomeHost after the first days', () => {
    beforeEach(() => { mockFirstDays.value = false; });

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
});
