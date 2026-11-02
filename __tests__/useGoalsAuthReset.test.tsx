/**
 * __tests__/useGoalsAuthReset.test.tsx
 *
 * Regression coverage for the shared goals store (hooks/useGoals.tsx).
 *
 * useGoals used to be a plain hook, so each screen owned its own instance and
 * that instance's state died when the screen unmounted on sign-out. It is now
 * provided once from the ROOT (GoalsProvider in app/_layout.tsx), which never
 * unmounts — so without an explicit auth listener the next account would be
 * shown the previous account's goals, and a launch that began signed-out would
 * never load goals once the user signed in.
 *
 * These tests pin that listener's behaviour:
 *   - signing out clears the previous account's goals
 *   - switching account clears AND refetches for the new user
 *   - signing in after a signed-out launch triggers a fetch
 *   - an unrelated auth event (e.g. token refresh) does NOT refetch
 */

type AuthHandler = (event: string, session: { user: { id: string } } | null) => void;

const mockAuthHandlers: AuthHandler[] = [];
const mockUnsubscribe = jest.fn();

/** Rows returned per table, keyed by the table name passed to .from(). */
const mockTableData: Record<string, unknown> = {};
/** Tables whose read should fail, keyed by table name. */
const mockTableError: Record<string, { message: string } | undefined> = {};
/** Which user id supabase.auth.getSession() currently reports. */
const mockSessionUser: { current: string | null } = { current: 'user-a' };

/**
 * The real code chains a different number of qualifiers per table
 * (.select().eq().is().order(), .select().in().neq().is(), ...) and awaits the
 * result at whatever point the chain ends. This builder is therefore awaitable
 * at ANY depth: every method returns the builder, and `then` resolves the rows.
 */
function mockMakeBuilder(table: string) {
    const builder: Record<string, unknown> = {};
    const passthrough = () => builder;
    for (const method of ['select', 'eq', 'is', 'in', 'neq', 'order', 'maybeSingle', 'limit']) {
        builder[method] = passthrough;
    }
    builder.then = (resolve: (v: { data: unknown; error: { message: string } | null }) => unknown) =>
        Promise.resolve(mockTableError[table]
            ? { data: null, error: mockTableError[table] }
            : { data: mockTableData[table] ?? [], error: null }).then(resolve);
    return builder;
}

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: jest.fn(async () => ({
                data: { session: mockSessionUser.current ? { user: { id: mockSessionUser.current } } : null },
            })),
            onAuthStateChange: jest.fn((handler: AuthHandler) => {
                mockAuthHandlers.push(handler);
                return { data: { subscription: { unsubscribe: mockUnsubscribe } } };
            }),
        },
        from: jest.fn((table: string) => mockMakeBuilder(table)),
        channel: jest.fn(() => {
            const ch: Record<string, unknown> = {};
            ch.on = () => ch;
            ch.subscribe = () => ch;
            return ch;
        }),
        removeChannel: jest.fn(),
        rpc: jest.fn(),
    },
}));

// These pull expo-constants / expo-notifications transitively, which blow up on
// load under jest (NativeModulesProxy is undefined). None are exercised here.
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../lib/notificationService', () => ({
    scheduleGoalReachedNotification: jest.fn(async () => undefined),
}));
jest.mock('../lib/exchangeRates', () => ({ convertAmount: jest.fn(async () => null) }));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { GoalsProvider, useGoals } from '../hooks/useGoals';
import { supabase } from '../lib/supabase';

const goalRow = (id: string, userId: string, name: string) => ({
    id,
    user_id: userId,
    name,
    emoji: '🎯',
    target_amount: 100,
    current_amount: 10,
    created_at: '2026-01-01T00:00:00Z',
    is_top_goal: false,
    is_shared: false,
    invite_code: null,
});

const wrapper = ({ children }: { children: React.ReactNode }) => (
    <GoalsProvider>{children}</GoalsProvider>
);

/** Fire an auth event into every registered listener. */
function emitAuth(event: string, userId: string | null) {
    mockSessionUser.current = userId;
    act(() => {
        mockAuthHandlers.forEach((h) => h(event, userId ? { user: { id: userId } } : null));
    });
}

beforeEach(() => {
    mockAuthHandlers.length = 0;
    jest.clearAllMocks();
    mockSessionUser.current = 'user-a';
    mockTableData.goals = [goalRow('g1', 'user-a', "User A's goal")];
    mockTableData.goal_contributors = [];
    mockTableData.profiles = { currency_symbol: '£', currency_code: 'GBP' };
    delete mockTableError.goals;
});

describe('useGoals shared store — auth transitions', () => {
    it('loads goals for the signed-in user', async () => {
        const { result } = renderHook(() => useGoals(), { wrapper });
        await waitFor(() => expect(result.current.goals).toHaveLength(1));
        expect(result.current.goals[0].name).toBe("User A's goal");
    });

    it('clears the previous account\'s goals on sign-out', async () => {
        const { result } = renderHook(() => useGoals(), { wrapper });
        await waitFor(() => expect(result.current.goals).toHaveLength(1));

        emitAuth('SIGNED_OUT', null);

        // The leak this guards against: user A's goals staying on screen (and
        // contributable to) after they signed out.
        await waitFor(() => expect(result.current.goals).toHaveLength(0));
    });

    it('clears and refetches when a different account signs in', async () => {
        const { result } = renderHook(() => useGoals(), { wrapper });
        await waitFor(() => expect(result.current.goals).toHaveLength(1));

        mockTableData.goals = [goalRow('g2', 'user-b', "User B's goal")];
        emitAuth('SIGNED_IN', 'user-b');

        await waitFor(() => expect(result.current.goals).toHaveLength(1));
        expect(result.current.goals[0].name).toBe("User B's goal");
    });

    it('fetches after sign-in when the app launched signed out', async () => {
        mockSessionUser.current = null;
        mockTableData.goals = [];

        const { result } = renderHook(() => useGoals(), { wrapper });
        await waitFor(() => expect(result.current.goals).toHaveLength(0));

        mockTableData.goals = [goalRow('g3', 'user-c', "User C's goal")];
        emitAuth('SIGNED_IN', 'user-c');

        await waitFor(() => expect(result.current.goals).toHaveLength(1));
        expect(result.current.goals[0].name).toBe("User C's goal");
    });

    it('does not refetch when the auth event carries the same user', async () => {
        const { result } = renderHook(() => useGoals(), { wrapper });
        await waitFor(() => expect(result.current.goals).toHaveLength(1));

        const callsBefore = (supabase.from as jest.Mock).mock.calls.length;
        emitAuth('TOKEN_REFRESHED', 'user-a');

        // A token refresh is not an account change — it must not restart the
        // three-round-trip goals chain.
        await new Promise((r) => setTimeout(r, 20));
        expect((supabase.from as jest.Mock).mock.calls.length).toBe(callsBefore);
        expect(result.current.goals).toHaveLength(1);
    });
});

describe('useGoals shared store — load failure', () => {
    it('flags a failed read instead of reporting an empty account, and clears it on a good retry', async () => {
        mockTableError.goals = { message: 'network down' };
        const { result } = renderHook(() => useGoals(), { wrapper });

        // The Goals tab keys "Couldn't load your goals" on this flag; without it
        // a person with goals is told "No goals yet".
        await waitFor(() => expect(result.current.loadFailed).toBe(true));
        expect(result.current.goals).toHaveLength(0);
        expect(result.current.loading).toBe(false);

        delete mockTableError.goals;
        await act(async () => { await result.current.refetch(); });

        await waitFor(() => expect(result.current.goals).toHaveLength(1));
        expect(result.current.loadFailed).toBe(false);
    });
});
