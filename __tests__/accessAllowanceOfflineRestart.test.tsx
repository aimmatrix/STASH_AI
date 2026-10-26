/**
 * __tests__/accessAllowanceOfflineRestart.test.tsx
 *
 * An expired member with the free weekly allowance on (DECISIONS D26) saves expenses OFFLINE up to the week's limit, then
 * the app is restarted still offline. The REAL provider, access client (cache) and offline queue: the new mount reads
 * the cached server answer and the persisted queue, and the gate must already know the free expenses are spoken for.
 * Before the tagged queue count, the restarted app read "3 of 5 left" from the cache, let a fourth be typed and
 * promised more than the server would take.
 */
import React from 'react';
import { act, renderHook } from '@testing-library/react-native';

const mockStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore[k] = v; }),
        removeItem: jest.fn(async (k: string) => { delete mockStore[k]; }),
        multiRemove: jest.fn(async (keys: string[]) => { keys.forEach(k => delete mockStore[k]); }),
    },
}));
jest.mock('uuid', () => ({ v4: () => 'uuid-1' }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/roundupSweep', () => ({ __esModule: true, maybeSweepRoundup: jest.fn(async () => null) }));
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...a),
        auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) },
        from: () => ({ insert: async () => ({ error: null }) }),
    },
}));
jest.mock('../lib/featureFlags', () => ({ isAccessPilotEnabled: () => true }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1', is_anonymous: false } }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: false }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/widgetSnapshot', () => ({ setWidgetAccessUnavailable: jest.fn() }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('../lib/access/accessMilestones', () => ({ clearAccessMilestones: async () => {} }));
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: async () => ({ isPro: false, source: 'none' }),
    syncServerEntitlementNow: async () => true,
}));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn(), subscribeToSubscriptionChanges: () => () => {} }));
jest.mock('../lib/access/storefront', () => ({ loadStorefrontHint: async () => ({ storefront: 'GBR', currency: 'GBP' }) }));
jest.mock('../lib/access/accessNotifications', () => ({ scheduleAccessReminders: jest.fn(async () => 'scheduled'), cancelAccessReminders: jest.fn(async () => {}) }));
jest.mock('../lib/notificationPermission', () => ({ getNotificationPermissionState: async () => 'granted' }));

import { router } from 'expo-router';
import { AccessProvider } from '../context/AccessContext';
import { useAccess } from '../context/accessValue';
import { enqueue, getQueue, type OfflineTransaction } from '../lib/offlineQueue';

const SERVER_ANSWER = {
    server_now: '2026-10-24T09:00:00Z', policy_version: 'fourteen_day_v1', member: true, eligibility: 'member',
    starts_enabled: true, enforcement_enabled: true, grant_hours: 336,
    grant: { id: 'g1', started_at: '2026-10-09T09:00:00Z', ends_at: '2026-10-23T09:00:00Z' }, experiment: null,
    entitled: false, independent_entitlement: false, core_enforced: true,
    expired_allowance: {
        enabled: true, per_week: 5, applies: true, used_this_week: 2, remaining: 3,
        week_start: '2026-10-19', resets_at: '2026-10-26T00:00:00+00:00',
    },
};

/** What QuickExpenseModal queues offline for an expired member on the allowance. */
const freeExpense = (localId: string): OfflineTransaction => ({
    localId, user_id: 'user-1', amount: -4.5, merchant: 'Greggs', category: 'Food', type: 'expense',
    created_at: '2026-10-24T10:00:00.000Z', queued_at: '2026-10-24T10:00:00.000Z', allowance_save: true,
});

const wrapper = ({ children }: { children: React.ReactNode }) => <AccessProvider>{children}</AccessProvider>;
const mount = async () => {
    const hook = renderHook(() => useAccess(), { wrapper });
    await act(async () => {});
    await act(async () => {});
    return hook;
};
const tryManualExpense = (hook: Awaited<ReturnType<typeof mount>>) => {
    let allowed = false;
    act(() => { allowed = hook.result.current.requireAccess('manualExpense', 'quick_expense'); });
    return allowed;
};

beforeEach(() => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];
    mockRpc.mockReset();
    (router.push as jest.Mock).mockClear();
    // Online for the first session: the answer is read and cached.
    mockRpc.mockImplementation(async (fn: string) => (fn === 'access_state' ? { data: SERVER_ANSWER, error: null } : { data: null, error: null }));
});

/** The app is closed and opened again with no connection: the server cannot be asked, the cache and the queue are all there is. */
const goOffline = () => {
    mockRpc.mockReset();
    mockRpc.mockRejectedValue(new Error('Network request failed'));
};

test('three saved offline with 3 free left: a restart offline blocks the fourth, and says why', async () => {
    const first = await mount();
    expect(first.result.current.expiredAllowance).toMatchObject({ remaining: 3 });
    first.unmount();

    for (const id of ['a', 'b', 'c']) await enqueue(freeExpense(id), { silent: true });
    expect((await getQueue()).filter(r => r.allowance_save)).toHaveLength(3);
    goOffline();

    const restarted = await mount();
    expect(restarted.result.current.fromCache).toBe(true);
    expect(restarted.result.current.phase).toBe('expired');
    // The cache alone says 3; the three waiting in the queue take them all.
    expect(restarted.result.current.expiredAllowance).toMatchObject({ applies: true, remaining: 0, usedThisWeek: 5 });
    expect(tryManualExpense(restarted)).toBe(false);
    expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense&reason=allowance_used');
});

test('two saved offline with 3 free left: the restart allows exactly one more, and the quiet line says 1', async () => {
    (await mount()).unmount();
    for (const id of ['a', 'b']) await enqueue(freeExpense(id), { silent: true });
    goOffline();

    const restarted = await mount();
    expect(restarted.result.current.expiredAllowance).toMatchObject({ remaining: 1 });
    expect(tryManualExpense(restarted)).toBe(true);
    expect(router.push).not.toHaveBeenCalled();

    // The sheet queues that one (non-silent enqueue = the queue-changed event): the same mounted provider now blocks.
    await act(async () => { await enqueue(freeExpense('c')); });
    expect(restarted.result.current.expiredAllowance).toMatchObject({ remaining: 0 });
    expect(tryManualExpense(restarted)).toBe(false);
});

test('an expense that is NOT a free one (an active member\'s, a scan\'s) is never counted against the week', async () => {
    (await mount()).unmount();
    await enqueue({ ...freeExpense('a'), allowance_save: undefined }, { silent: true });
    await enqueue({ ...freeExpense('b'), allowance_save: undefined, source: 'statement_scan' }, { silent: true });
    goOffline();
    const restarted = await mount();
    expect(restarted.result.current.expiredAllowance).toMatchObject({ remaining: 3 });
    expect(tryManualExpense(restarted)).toBe(true);
});

test('another account\'s queued free expenses on the same phone are not this account\'s', async () => {
    (await mount()).unmount();
    await enqueue({ ...freeExpense('a'), user_id: 'user-2' }, { silent: true });
    goOffline();
    const restarted = await mount();
    expect(restarted.result.current.expiredAllowance).toMatchObject({ remaining: 3 });
});
