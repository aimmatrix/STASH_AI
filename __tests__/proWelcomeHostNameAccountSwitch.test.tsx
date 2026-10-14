/**
 * The Pro welcome headline names the signed-in person. The host outlives
 * sign-out, so the first name must be reset when the account changes and a
 * late profile response for a previous account must never be applied.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import type { ProWelcomePayload } from '../lib/proWelcome';

const mockAuth = {
    user: { id: 'user-1' } as { id: string } | null,
    avatarUrl: null,
    username: null,
    nickname: null as string | null,
    hasCompletedOnboarding: true as boolean | null,
};
type Row = { data: { full_name: string | null; nickname: string | null } | null; error: null };
const mockReads = new Map<string, (row: Row) => void>();

jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ viewerIsPro: true }) }));
jest.mock('../hooks/useInFirstDays', () => ({ useInFirstDays: () => false }));
jest.mock('../hooks/useInQuietDays', () => ({ useInQuietDays: () => false }));
jest.mock('../lib/analytics', () => ({ Analytics: { proWelcomeShown: jest.fn(), proWelcomeDismissed: jest.fn() } }));
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => ({
            select: () => ({
                eq: (_col: string, id: string) => ({
                    maybeSingle: () => new Promise<Row>((resolve) => { mockReads.set(id, resolve); }),
                }),
            }),
        }),
    },
}));
jest.mock('../lib/proWelcome', () => ({
    consumeUnseenProWelcome: async (): Promise<ProWelcomePayload | null> => ({ trigger: 'purchase' } as ProWelcomePayload),
    markProWelcomeSeen: jest.fn(async () => {}),
    onProWelcomeDue: () => () => {},
    shouldBackfillProWelcome: async () => false,
}));
jest.mock('../components/pro/ProWelcomeModal', () => {
    const { Text } = jest.requireActual('react-native');
    return { ProWelcomeModal: ({ firstName }: { firstName: string | null }) => <Text testID="welcome-name">{`name:${firstName ?? 'none'}`}</Text> };
});

import { ProWelcomeHost } from '../components/pro/ProWelcomeHost';

async function flush() {
    for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); });
}
const shownName = (ui: ReturnType<typeof render>) => ui.getByTestId('welcome-name').props.children;

beforeEach(() => {
    mockReads.clear();
    mockAuth.user = { id: 'user-1' };
    mockAuth.nickname = null;
});

it('does not keep the previous account\'s name while the next account\'s profile loads', async () => {
    const ui = render(<ProWelcomeHost enabled />);
    await flush();
    await act(async () => { mockReads.get('user-1')!({ data: { full_name: 'Sam Doe', nickname: null }, error: null }); });
    await flush();
    expect(shownName(ui)).toBe('name:Sam');

    mockAuth.user = { id: 'user-2' };
    ui.rerender(<ProWelcomeHost enabled />);
    await flush();
    expect(shownName(ui)).toBe('name:none');

    await act(async () => { mockReads.get('user-2')!({ data: { full_name: 'Priya Rao', nickname: null }, error: null }); });
    await flush();
    expect(shownName(ui)).toBe('name:Priya');
});

it('ignores a late profile response that belongs to the previous account', async () => {
    const ui = render(<ProWelcomeHost enabled />);
    await flush();
    const lateForUser1 = mockReads.get('user-1')!;

    mockAuth.user = { id: 'user-2' };
    ui.rerender(<ProWelcomeHost enabled />);
    await flush();
    await act(async () => { lateForUser1({ data: { full_name: 'Sam Doe', nickname: null }, error: null }); });
    await flush();
    expect(shownName(ui)).toBe('name:none');
});
