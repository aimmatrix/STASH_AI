/**
 * __tests__/launchTakeovers.test.tsx
 *
 * The username gate and the native Pro welcome used to be two root-mounted
 * native modal windows presented ~1s apart at launch; iOS left the gate's
 * window on screen, empty, swallowing every tap (2026-09-30). LaunchTakeovers
 * draws the gate in-tree and holds the Pro welcome until the gate is answered
 * and gone. Pins, for the legacy cohort: the Pro welcome is never enabled
 * while the profile read is pending or the form is up, and the form waits for
 * the splash. A new account is never gated and never reads the profile.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';

import { LaunchTakeovers } from '../components/UsernameGateHost';

const mockAuth = {
    user: { id: 'user-1', created_at: '2026-04-01T10:00:00Z' } as { id: string; created_at: string } | null,
    isLoading: false,
    username: null as string | null,
    hasCompletedOnboarding: true as boolean | null,
    signOut: jest.fn(),
};
const mockProWelcomeEnabled: boolean[] = [];
const mockFrom = jest.fn();
const mockMaybeSingle = jest.fn();

jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../lib/supabase', () => {
    const builder: Record<string, unknown> = {};
    builder.select = () => builder;
    builder.eq = () => builder;
    builder.maybeSingle = () => mockMaybeSingle();
    return { supabase: { from: (table: string) => { mockFrom(table); return builder; } } };
});
jest.mock('../components/pro/ProWelcomeHost', () => ({
    ProWelcomeHost: ({ enabled }: { enabled: boolean }) => {
        mockProWelcomeEnabled.push(enabled);
        return null;
    },
}));
jest.mock('../components/UsernameGate', () => {
    const { Text } = jest.requireActual('react-native');
    return { UsernameForm: () => <Text testID="username-form">form</Text> };
});

const lastEnabled = () => mockProWelcomeEnabled[mockProWelcomeEnabled.length - 1];

/** Queue a profile read the test resolves by hand, so "pending" is observable. */
function deferProfileRead() {
    let answer!: (username: string | null) => void;
    mockMaybeSingle.mockReturnValueOnce(new Promise((resolve) => {
        answer = (username) => resolve({ data: { username }, error: null });
    }));
    return async (username: string | null) => { await act(async () => { answer(username); }); };
}

beforeEach(() => {
    mockProWelcomeEnabled.length = 0;
    mockFrom.mockClear();
    mockMaybeSingle.mockReset();
    mockAuth.user = { id: 'user-1', created_at: '2026-04-01T10:00:00Z' };
    mockAuth.isLoading = false;
    mockAuth.username = null;
    mockAuth.hasCompletedOnboarding = true;
});

describe('LaunchTakeovers', () => {
    it('legacy account: holds the Pro welcome while the read is pending and while the form is up', async () => {
        const answer = deferProfileRead();
        const ui = render(<LaunchTakeovers splashDone />);
        expect(mockFrom).toHaveBeenCalledWith('profiles');
        expect(lastEnabled()).toBe(false);
        expect(ui.queryByTestId('username-form')).toBeNull();

        await answer(null);
        expect(ui.getByTestId('username-form')).toBeTruthy();
        expect(mockProWelcomeEnabled).not.toContain(true);
    });

    it('legacy account: the form waits for the splash, then shows', async () => {
        const answer = deferProfileRead();
        const ui = render(<LaunchTakeovers splashDone={false} />);
        await answer(null);
        expect(ui.queryByTestId('username-form')).toBeNull();
        expect(mockProWelcomeEnabled).not.toContain(true);

        ui.rerender(<LaunchTakeovers splashDone />);
        expect(ui.getByTestId('username-form')).toBeTruthy();
        expect(lastEnabled()).toBe(false);
    });

    it('legacy account that already has a username: no form, Pro welcome resumes once the server says so', async () => {
        const answer = deferProfileRead();
        const ui = render(<LaunchTakeovers splashDone />);
        expect(lastEnabled()).toBe(false);

        await answer('sam');
        expect(ui.queryByTestId('username-form')).toBeNull();
        expect(lastEnabled()).toBe(true);
    });

    it('new account: never gated, never reads the profile, Pro welcome enabled', async () => {
        mockAuth.user = { id: 'user-2', created_at: '2026-09-20T10:00:00Z' };
        const ui = render(<LaunchTakeovers splashDone />);
        await act(async () => { await Promise.resolve(); });

        expect(ui.queryByTestId('username-form')).toBeNull();
        expect(mockFrom).not.toHaveBeenCalled();
        expect(lastEnabled()).toBe(true);
    });
});
