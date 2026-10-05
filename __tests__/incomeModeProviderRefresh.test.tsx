/**
 * Regression guard: IncomeModeProvider (hooks/useIncomeMode.ts) must show the
 * mode of the account signed in now, from its newest read.
 *
 * The bug this locks down: refresh() applied whichever read finished last. The
 * SIGNED_IN read could land after the re-read the onboarding plan save triggers
 * (notifyProfileChanged) and put 'unset' back over 'irregular', so a student
 * with no paycheck got payday copy until a restart. A read still in flight at
 * sign-out brought the signed-out account's mode back, and a moment where
 * getSession() came back empty reset a signed-in user to 'unset'. Same fix as
 * CurrencyProvider (__tests__/currencyProviderRefresh.test.tsx, 0010f6df).
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

type Session = { user: { id: string } } | null;
type AuthListener = (event: string, session: Session) => unknown;
type Row = { income_mode: string; income_sources: string[] };

/** profiles rows by user id. A read answers with the row as it was when the read began. */
const mockProfiles: Record<string, Row> = {};
const mockAuth: { session: Session } = { session: null };
const mockAuthListeners = new Set<AuthListener>();
/** The user id of every profiles read, in call order. */
const mockReads: string[] = [];
/** Reads for these user ids wait until the test releases them. */
const mockHeld = new Set<string>();
const mockPending: (() => void)[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: jest.fn(async () => ({ data: { session: mockAuth.session } })),
            onAuthStateChange: jest.fn((listener: AuthListener) => {
                mockAuthListeners.add(listener);
                return { data: { subscription: { unsubscribe: () => mockAuthListeners.delete(listener) } } };
            }),
        },
        from: jest.fn(() => {
            let userId = '';
            let patch: Partial<Row> | null = null;
            const builder: any = {
                select: jest.fn(() => builder),
                update: jest.fn((values: Partial<Row>) => {
                    patch = values;
                    return builder;
                }),
                eq: jest.fn((_column: string, value: string) => {
                    userId = value;
                    if (!patch) return builder;
                    mockProfiles[userId] = { ...mockProfiles[userId], ...patch };
                    return Promise.resolve({ error: null });
                }),
                single: jest.fn(() => {
                    mockReads.push(userId);
                    const row = mockProfiles[userId];
                    const answer = row
                        ? { data: { ...row }, error: null }
                        : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
                    if (!mockHeld.has(userId)) return Promise.resolve(answer);
                    return new Promise((resolve) => mockPending.push(() => resolve(answer)));
                }),
            };
            return builder;
        }),
    },
}));
jest.mock('../lib/analytics', () => ({
    Analytics: { copyModeActive: jest.fn(), incomeModeChanged: jest.fn() },
    setIncomeModeProperty: jest.fn(),
}));
// A saved mode brings the payday alerts in line (cancel / rebuild); the real
// notification module cannot load under jest, and these tests are not about it
// (incomeModeCancelsPaydayAlerts.test.tsx is).
jest.mock('../lib/notificationService', () => ({
    cancelPaydayNotification: jest.fn(async () => {}),
    cancelHourlyHoursNotification: jest.fn(async () => {}),
    rescheduleSavedIncomeNotification: jest.fn(async () => {}),
}));

import { IncomeModeProvider, useIncomeMode } from '../hooks/useIncomeMode';
import { notifyProfileChanged } from '../lib/profileEvents';

let ctx: ReturnType<typeof useIncomeMode>;
const Probe = () => {
    ctx = useIncomeMode();
    return <Text testID="mode">{`${ctx.incomeMode} payday:${ctx.hidePaydayFeatures ? 'hidden' : 'shown'}`}</Text>;
};

function mountProvider() {
    const ui = render(
        <IncomeModeProvider>
            <Probe />
        </IncomeModeProvider>,
    );
    const mode = () => ui.getByTestId('mode').props.children as string;
    return { ...ui, mode };
}

/** What supabase-js does: move the session, then tell every listener. */
async function emit(event: string, session: Session) {
    mockAuth.session = session;
    await act(async () => {
        for (const listener of Array.from(mockAuthListeners)) listener(event, session);
    });
}

const signedIn = (id: string): Session => ({ user: { id } });
const irregular: Row = { income_mode: 'irregular', income_sources: ['side_hustle'] };
const salaried: Row = { income_mode: 'salary', income_sources: ['job'] };

/** Let pending reads and the state updates they cause settle. */
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const releaseHeld = () => act(async () => { mockPending.splice(0).forEach((release) => release()); });

beforeEach(() => {
    for (const id of Object.keys(mockProfiles)) delete mockProfiles[id];
    mockAuth.session = null;
    mockAuthListeners.clear();
    mockReads.length = 0;
    mockHeld.clear();
    mockPending.length = 0;
});

describe('IncomeModeProvider ignores reads that were overtaken', () => {
    it("a slow sign-in read cannot overwrite the plan save's mode", async () => {
        const { mode } = mountProvider();
        await flush();

        // The sign-in read sees the column default and stalls on a bad network...
        mockProfiles['new-user'] = { income_mode: 'unset', income_sources: [] };
        mockHeld.add('new-user');
        await emit('SIGNED_IN', signedIn('new-user'));
        await waitFor(() => expect(mockPending).toHaveLength(1));

        // ...while the plan save lands 'irregular' and the re-read after it returns first.
        mockHeld.delete('new-user');
        mockProfiles['new-user'] = irregular;
        await act(async () => { notifyProfileChanged(); });
        await waitFor(() => expect(mode()).toBe('irregular payday:hidden'));

        await releaseHeld();
        await flush();

        expect(mode()).toBe('irregular payday:hidden');
    });

    it('a read still in flight at sign-out cannot bring the old mode back', async () => {
        mockProfiles['student'] = irregular;
        mockHeld.add('student');
        const { mode } = mountProvider();
        await flush();

        await emit('SIGNED_IN', signedIn('student'));
        await waitFor(() => expect(mockPending).toHaveLength(1));
        await emit('SIGNED_OUT', null);

        await releaseHeld();
        await flush();

        expect(mode()).toBe('unset payday:shown');
    });

    it("a read that began before the user's own save cannot undo it", async () => {
        mockProfiles['student'] = irregular;
        mockAuth.session = signedIn('student');
        const { mode } = mountProvider();
        await waitFor(() => expect(mode()).toBe('irregular payday:hidden'));

        mockHeld.add('student');
        await act(async () => { void ctx.refresh(); });
        await waitFor(() => expect(mockPending).toHaveLength(1));

        // They switch to a paycheck in Profile; the save lands first.
        let saved = false;
        await act(async () => { saved = await ctx.setIncomeSources(['job'], 'profile'); });
        expect(saved).toBe(true);
        expect(mode()).toBe('salary payday:shown');

        await releaseHeld();
        await flush();

        expect(mode()).toBe('salary payday:shown');
    });
});

describe('IncomeModeProvider only resets on sign-out', () => {
    it('keeps a signed-in mode when getSession comes back empty for a moment', async () => {
        mockProfiles['student'] = irregular;
        mockAuth.session = signedIn('student');
        const { mode } = mountProvider();
        await waitFor(() => expect(mode()).toBe('irregular payday:hidden'));

        // No SIGNED_OUT: the session is still there, getSession just missed it.
        mockAuth.session = null;
        await act(async () => { await ctx.refresh(); });

        expect(mode()).toBe('irregular payday:hidden');
    });

    it('keeps what is shown when a read fails', async () => {
        mockProfiles['student'] = irregular;
        mockAuth.session = signedIn('student');
        const { mode } = mountProvider();
        await waitFor(() => expect(mode()).toBe('irregular payday:hidden'));

        delete mockProfiles['student'];
        await act(async () => { await ctx.refresh(); });

        expect(mode()).toBe('irregular payday:hidden');
    });

    it("never shows someone signing in over a live session the last account's mode, even if their read fails", async () => {
        mockProfiles['student'] = irregular;
        mockAuth.session = signedIn('student');
        const { mode } = mountProvider();
        await waitFor(() => expect(mode()).toBe('irregular payday:hidden'));

        // Signing in on top of a live session emits SIGNED_IN with no SIGNED_OUT,
        // and this account has no profile row yet (PGRST116).
        await emit('SIGNED_IN', signedIn('rowless-user'));

        await waitFor(() => expect(mockReads).toEqual(['student', 'rowless-user']));
        await flush();
        expect(mode()).toBe('unset payday:shown');
    });

    it('drops to unset on sign-out, then shows the next account', async () => {
        mockProfiles['student'] = irregular;
        mockProfiles['worker'] = salaried;
        mockAuth.session = signedIn('student');
        const { mode } = mountProvider();
        await waitFor(() => expect(mode()).toBe('irregular payday:hidden'));

        await emit('SIGNED_OUT', null);
        expect(mode()).toBe('unset payday:shown');

        await emit('SIGNED_IN', signedIn('worker'));
        await waitFor(() => expect(mode()).toBe('salary payday:shown'));
    });

    it('retries a launch read that failed on the next token refresh, and only then', async () => {
        mockAuth.session = signedIn('student');
        const { mode } = mountProvider();
        await waitFor(() => expect(mockReads).toEqual(['student']));
        expect(mode()).toBe('unset payday:shown');

        mockProfiles['student'] = irregular;
        await emit('TOKEN_REFRESHED', signedIn('student'));
        await waitFor(() => expect(mode()).toBe('irregular payday:hidden'));

        await emit('TOKEN_REFRESHED', signedIn('student'));
        await emit('INITIAL_SESSION', signedIn('student'));
        await flush();
        expect(mockReads).toEqual(['student', 'student']);
    });
});
