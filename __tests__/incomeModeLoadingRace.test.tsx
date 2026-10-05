/**
 * __tests__/incomeModeLoadingRace.test.tsx
 *
 * `loading` from useIncomeMode means "the mode is now known for this account".
 * BiometricVault waits on it before running the payday check, because the
 * default mode ('unset') behaves as a salary and a payday-less account that
 * races it gets paid (live, 1 Oct 2026: an income_mode 'none' account was
 * credited £800 for a payday it does not have).
 *
 * refresh() used to `return` early inside its try when getSession() was
 * momentarily empty and when the profile read failed, and the `finally` still
 * set loading false. So loading went false while the mode was still the
 * default. It now only goes false for a real answer:
 *   - a successful read of the signed-in account's row,
 *   - the anonymous onboarding-scan session (nothing to read),
 *   - a sign-out,
 *   - or, so nothing waits forever offline, after INCOME_MODE_LOADING_FALLBACK_MS
 *     with the mode still unknown. That timeout is NOT permission to pay: the
 *     payday processor reads income_mode itself (paydayIncomeModeGate.test.ts).
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

type Session = { user: { id: string; is_anonymous?: boolean } } | null;
type AuthListener = (event: string, session: Session) => unknown;
type Row = { income_mode: string; income_sources: string[] };

const mockProfiles: Record<string, Row> = {};
const mockAuth: { session: Session } = { session: null };
const mockAuthListeners = new Set<AuthListener>();
const mockReads: string[] = [];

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
            const builder: any = {
                select: jest.fn(() => builder),
                eq: jest.fn((_column: string, value: string) => {
                    userId = value;
                    return builder;
                }),
                single: jest.fn(() => {
                    mockReads.push(userId);
                    const row = mockProfiles[userId];
                    return Promise.resolve(row
                        ? { data: { ...row }, error: null }
                        : { data: null, error: { code: 'PGRST116', message: 'no rows' } });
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

import { INCOME_MODE_LOADING_FALLBACK_MS, IncomeModeProvider, useIncomeMode } from '../hooks/useIncomeMode';

let ctx: ReturnType<typeof useIncomeMode>;
const Probe = () => {
    ctx = useIncomeMode();
    return <Text testID="state">{`${ctx.incomeMode} loading:${ctx.loading ? 'yes' : 'no'}`}</Text>;
};

function mountProvider() {
    const ui = render(
        <IncomeModeProvider>
            <Probe />
        </IncomeModeProvider>,
    );
    return { ...ui, state: () => ui.getByTestId('state').props.children as string };
}

async function emit(event: string, session: Session) {
    mockAuth.session = session;
    await act(async () => {
        for (const listener of Array.from(mockAuthListeners)) listener(event, session);
    });
}

/** Let the pending getSession/read promises and their state updates settle (no timers). */
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });

const signedIn = (id: string, extra: { is_anonymous?: boolean } = {}): Session => ({ user: { id, ...extra } });
const irregular: Row = { income_mode: 'irregular', income_sources: ['side_hustle'] };
const none: Row = { income_mode: 'none', income_sources: ['nothing_regular'] };

beforeEach(() => {
    jest.useFakeTimers();
    for (const id of Object.keys(mockProfiles)) delete mockProfiles[id];
    mockAuth.session = null;
    mockAuthListeners.clear();
    mockReads.length = 0;
});
afterEach(() => jest.useRealTimers());

describe('loading stays true while the mode is still unknown', () => {
  it('an empty session at launch does not report a known mode', async () => {
    const { state } = mountProvider();
    await settle();
    expect(state()).toBe('unset loading:yes');
  });

  it('an empty session followed by a failed read does not report loading:false with an unknown mode', async () => {
    const { state } = mountProvider();
    await settle();

    // The account signs in but its row cannot be read (no row / network / RLS blip).
    await emit('SIGNED_IN', signedIn('owner'));
    await settle();
    expect(mockReads).toEqual(['owner']);
    expect(state()).toBe('unset loading:yes');

    // The read works on the next token refresh: now there is a real answer.
    mockProfiles.owner = none;
    await emit('TOKEN_REFRESHED', signedIn('owner'));
    await waitFor(() => expect(state()).toBe('none loading:no'));
  });

  it('a failed refresh() with a session never settles loading', async () => {
    mockAuth.session = signedIn('owner');
    const { state } = mountProvider();
    await settle();
    expect(state()).toBe('unset loading:yes');

    mockProfiles.owner = irregular;
    await act(async () => { await ctx.refresh(); });
    expect(state()).toBe('irregular loading:no');
  });
});

describe('loading settles for a real answer', () => {
  it('a successful read settles it with the mode', async () => {
    mockProfiles.owner = irregular;
    mockAuth.session = signedIn('owner');
    const { state } = mountProvider();
    await waitFor(() => expect(state()).toBe('irregular loading:no'));
  });

  it('the anonymous onboarding-scan session settles it (nothing to read)', async () => {
    mockAuth.session = signedIn('anon', { is_anonymous: true });
    const { state } = mountProvider();
    await waitFor(() => expect(state()).toBe('unset loading:no'));
    expect(mockReads).toEqual([]);
  });

  it('a sign-out settles it', async () => {
    const { state } = mountProvider();
    await settle();
    expect(state()).toBe('unset loading:yes');
    await emit('SIGNED_OUT', null);
    expect(state()).toBe('unset loading:no');
  });

  it('an account that is already answered keeps loading:false through an empty session and a failed read', async () => {
    mockProfiles.owner = irregular;
    mockAuth.session = signedIn('owner');
    const { state } = mountProvider();
    await waitFor(() => expect(state()).toBe('irregular loading:no'));

    mockAuth.session = null;
    await act(async () => { await ctx.refresh(); });
    expect(state()).toBe('irregular loading:no');

    mockAuth.session = signedIn('owner');
    delete mockProfiles.owner;
    await act(async () => { await ctx.refresh(); });
    expect(state()).toBe('irregular loading:no');
  });
});

describe('a different account starts unknown again', () => {
  it('signing in as someone else whose read fails is loading:true, not their predecessor\'s mode', async () => {
    mockProfiles.first = irregular;
    mockAuth.session = signedIn('first');
    const { state } = mountProvider();
    await waitFor(() => expect(state()).toBe('irregular loading:no'));

    await emit('SIGNED_IN', signedIn('second')); // no row for 'second'
    await settle();
    expect(state()).toBe('unset loading:yes');
  });

  it('signing out then in again: the new sign-in is unknown until its read lands', async () => {
    mockProfiles.owner = irregular;
    mockAuth.session = signedIn('owner');
    const { state } = mountProvider();
    await waitFor(() => expect(state()).toBe('irregular loading:no'));

    await emit('SIGNED_OUT', null);
    expect(state()).toBe('unset loading:no');

    delete mockProfiles.owner;
    await emit('SIGNED_IN', signedIn('owner'));
    await settle();
    expect(state()).toBe('unset loading:yes');

    mockProfiles.owner = none;
    await emit('TOKEN_REFRESHED', signedIn('owner'));
    await waitFor(() => expect(state()).toBe('none loading:no'));
  });
});

describe('nothing waits forever offline', () => {
  it('after the fallback delay loading resolves with the mode still unknown', async () => {
    const { state } = mountProvider();
    await settle();
    expect(state()).toBe('unset loading:yes');

    await act(async () => { jest.advanceTimersByTime(INCOME_MODE_LOADING_FALLBACK_MS - 1); });
    expect(state()).toBe('unset loading:yes');
    await act(async () => { jest.advanceTimersByTime(1); });
    expect(state()).toBe('unset loading:no');
  });

  it('a real answer that lands after the fallback still wins', async () => {
    mockAuth.session = signedIn('owner');
    const { state } = mountProvider();
    await settle();
    await act(async () => { jest.advanceTimersByTime(INCOME_MODE_LOADING_FALLBACK_MS); });
    expect(state()).toBe('unset loading:no');

    mockProfiles.owner = none;
    await emit('TOKEN_REFRESHED', signedIn('owner'));
    await waitFor(() => expect(state()).toBe('none loading:no'));
  });

  it('a read that lands in time cancels the fallback timer', async () => {
    const setSpy = jest.spyOn(global, 'setTimeout');
    const clearSpy = jest.spyOn(global, 'clearTimeout');
    const { state } = mountProvider();
    await settle();
    const fallbackTimers = () => setSpy.mock.calls
      .map((call, i) => (call[1] === INCOME_MODE_LOADING_FALLBACK_MS ? setSpy.mock.results[i].value : null))
      .filter((id) => id !== null);
    expect(fallbackTimers()).toHaveLength(1);

    mockProfiles.owner = irregular;
    await emit('SIGNED_IN', signedIn('owner'));
    await waitFor(() => expect(state()).toBe('irregular loading:no'));
    const cleared = clearSpy.mock.calls.map((call) => call[0]);
    for (const id of fallbackTimers()) expect(cleared).toContain(id);
  });
});
