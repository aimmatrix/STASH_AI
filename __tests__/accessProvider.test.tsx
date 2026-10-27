/**
 * __tests__/accessProvider.test.tsx
 *
 * The real AccessProvider against stand-in server, store and notification
 * modules (context/AccessContext.tsx).
 *
 * P2 — an answer that is not decided yet ("store country unknown", "profile not
 * written", a failed read) is PENDING, not "no": it is asked again after 3 s,
 * 10 s and 30 s and on reconnect, the last good store hint is reused, and Home
 * is told through startPending / autoStartArmed / startFailed.
 * P7 — reminders are scheduled again when notification permission changes.
 * P10 — the widget freezes only while the server really enforces.
 * F5  — a read never overwrites a newer write (prepareOffer / start), and a purchase that lands
 *       while a read is in flight chains one more read after it.
 * F11 — the end of a non-store Pro window (proUntil).
 * F15 — a Pro door waits (at most 4 s) for a pending answer through the gate registry.
 * R6  — one predicate sends a Pro door to the pilot, so an eligible account reaches the same screen on both paths.
 * R7  — a prepareOffer answer read back from the cache is not a write.
 * R8  — prepareOffer and start drop an answer that comes back for an account that is no longer signed in.
 */
import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import type { AccessServerState } from '../lib/access/accessPolicy';

let mockOnline = true;
jest.mock('../lib/featureFlags', () => ({ isAccessPilotEnabled: () => true }));
let mockUserId = 'user-1';
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUserId, is_anonymous: false } }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/offlineQueue', () => ({ countAccessBlocked: async () => 0, countQueuedAllowanceUses: async () => 0, flushQueueSafe: async () => {} }));
const mockWidget = jest.fn();
jest.mock('../lib/widgetSnapshot', () => ({ setWidgetAccessUnavailable: (...a: unknown[]) => mockWidget(...a) }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('../lib/access/accessMilestones', () => ({ clearAccessMilestones: async () => {} }));
const mockSubStatus = jest.fn();
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: (...a: unknown[]) => mockSubStatus(...a),
    syncServerEntitlementNow: async () => true,
}));
// The listeners the provider registered, so a test can play a purchase or a redemption landing.
const mockSubListeners = new Set<() => void>();
jest.mock('../lib/subscriptionEvents', () => ({
    notifySubscriptionsChanged: jest.fn(),
    subscribeToSubscriptionChanges: (cb: () => void) => { mockSubListeners.add(cb); return () => { mockSubListeners.delete(cb); }; },
}));

const mockFetch = jest.fn();
const mockPrepare = jest.fn();
const mockStartPeriod = jest.fn();
jest.mock('../lib/access/accessClient', () => ({
    monoNow: () => 0,
    fetchAccessState: (...a: unknown[]) => mockFetch(...a),
    prepareAccessOffer: (...a: unknown[]) => mockPrepare(...a),
    startAccessPeriod: (...a: unknown[]) => mockStartPeriod(...a),
    readCachedAccess: async () => null,
    refreshOfflineLease: async () => null,
    requestScanAdmission: async () => null,
    clearAccessCaches: async () => {},
}));

const mockHint = jest.fn();
jest.mock('../lib/access/storefront', () => ({ loadStorefrontHint: () => mockHint() }));

const mockSchedule = jest.fn();
jest.mock('../lib/access/accessNotifications', () => ({
    scheduleAccessReminders: (...a: unknown[]) => mockSchedule(...a),
    cancelAccessReminders: jest.fn(async () => {}),
}));
let mockPermission = 'none';
jest.mock('../lib/notificationPermission', () => ({ getNotificationPermissionState: async () => mockPermission }));

import { router } from 'expo-router';
import { AccessProvider } from '../context/AccessContext';
import { useAccess } from '../context/accessValue';
import {
    PAYWALL_COMMIT_GRACE_MS,
    PAYWALL_PENDING_WAIT_MS,
    openAccessFor,
    paywallAnswerPending,
    paywallRedirectsToAccess,
    settlePaywallRedirect,
} from '../lib/access/accessGateRegistry';

const NOW = Date.parse('2026-10-24T09:00:00Z');
const state = (over: Partial<AccessServerState> = {}): AccessServerState => ({
    serverNow: NOW, policyVersion: 'fourteen_day_v1', member: false, existingAccount: false, eligibility: 'eligible', startsEnabled: true, enforcementEnabled: true,
    grantHours: 336, grant: null, experiment: null, entitled: false, independentEntitlement: false, coreEnforced: false, expiredAllowance: null, ...over,
});
const ok = (s: AccessServerState) => ({ ok: true as const, state: s, fetchedAtMono: 0, fromCache: false as const });
const pending = state({ eligibility: 'storefront_unknown' });
const eligible = state({ eligibility: 'eligible' });
const active = state({
    member: true, eligibility: 'member', entitled: true,
    grant: { id: 'g1', startedAt: NOW - 86_400_000, endsAt: NOW + 13 * 86_400_000 },
});
const expired = state({
    member: true, eligibility: 'member', coreEnforced: true,
    grant: { id: 'g1', startedAt: NOW - 15 * 86_400_000, endsAt: NOW - 3_600_000 },
});

const wrapper = ({ children }: { children: React.ReactNode }) => <AccessProvider>{children}</AccessProvider>;
const mount = async () => {
    const hook = renderHook(() => useAccess(), { wrapper });
    await act(async () => {});
    return hook;
};
const tick = async (ms: number) => { await act(async () => { jest.advanceTimersByTime(ms); }); };

beforeEach(() => {
    jest.useFakeTimers();
    mockUserId = 'user-1';
    mockSubListeners.clear();
    (router.push as jest.Mock).mockClear();
    mockOnline = true;
    mockPermission = 'none';
    mockFetch.mockReset();
    mockPrepare.mockReset();
    mockStartPeriod.mockReset();
    mockHint.mockReset();
    mockHint.mockResolvedValue({ storefront: 'GBR', currency: 'GBP' });
    mockSubStatus.mockReset();
    mockSubStatus.mockResolvedValue({ isPro: false, source: 'none' });
    mockSchedule.mockReset();
    mockSchedule.mockResolvedValue('scheduled');
    mockWidget.mockReset();
});
afterEach(() => jest.useRealTimers());

describe('P2 pending answers are asked again, bounded', () => {
    test('storefront_unknown holds Home (startPending), retries after 3 s and becomes eligible and armed', async () => {
        mockFetch.mockResolvedValueOnce(ok(pending)).mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(result.current.startPending).toBe(true);
        expect(result.current.autoStartArmed).toBe(false);
        expect(result.current.phase).toBe('not_in_pilot'); // legacy rules while it waits: nothing is blocked

        await tick(2_900);
        expect(mockFetch).toHaveBeenCalledTimes(1);
        await tick(200);
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(result.current.phase).toBe('eligible');
        expect(result.current.autoStartArmed).toBe(true);
        expect(result.current.startPending).toBe(false);
        expect(result.current.startFailed).toBe(false);
    });

    test('a pending answer is asked at 3 s, 10 s and 30 s and then it settles (four reads in all)', async () => {
        mockFetch.mockResolvedValue(ok(pending));
        const { result } = await mount();
        await tick(3_000);
        expect(mockFetch).toHaveBeenCalledTimes(2);
        await tick(9_900);
        expect(mockFetch).toHaveBeenCalledTimes(2);
        await tick(200);
        expect(mockFetch).toHaveBeenCalledTimes(3);
        await tick(30_000);
        expect(mockFetch).toHaveBeenCalledTimes(4);
        expect(result.current.startPending).toBe(false);
        await tick(120_000);
        expect(mockFetch).toHaveBeenCalledTimes(4);
    });

    test('profile_pending and a failed read (offline, nothing cached) are pending too', async () => {
        mockFetch
            .mockResolvedValueOnce({ ok: false, reason: 'offline' })
            .mockResolvedValueOnce(ok(state({ eligibility: 'profile_pending' })))
            .mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        expect(result.current.startPending).toBe(true);
        await tick(3_000);
        expect(result.current.startPending).toBe(true);
        await tick(10_000);
        expect(result.current.phase).toBe('eligible');
        expect(result.current.startPending).toBe(false);
    });

    test('a final answer needs no retry and nothing is pending', async () => {
        mockFetch.mockResolvedValue(ok(active));
        const { result } = await mount();
        expect(result.current.phase).toBe('active');
        expect(result.current.startPending).toBe(false);
        expect(result.current.autoStartArmed).toBe(false);
        await tick(60_000);
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    test('the last good store hint is reused when a later lookup comes back empty', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible)).mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        expect(mockFetch.mock.calls[0][1]).toEqual({ storefront: 'GBR', currency: 'GBP' });
        mockHint.mockResolvedValue({ storefront: null, currency: null });
        await act(async () => { await result.current.refresh(); });
        expect(mockFetch.mock.calls[1][1]).toEqual({ storefront: 'GBR', currency: 'GBP' });
    });

    test('coming back online while an answer is pending asks at once, with a fresh set of retries', async () => {
        mockOnline = false;
        mockFetch.mockResolvedValueOnce({ ok: false, reason: 'offline' }).mockResolvedValue(ok(eligible));
        const hook = renderHook(() => useAccess(), { wrapper });
        await act(async () => {});
        expect(mockFetch).toHaveBeenCalledTimes(1);
        mockOnline = true;
        hook.rerender({});
        await act(async () => {});
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(hook.result.current.phase).toBe('eligible');
    });
});

describe('P4/H1 the start attempt of this session', () => {
    test('a failed prepare marks the start failed (the fallback card may show) and is no longer armed', async () => {
        mockFetch.mockResolvedValue(ok(eligible));
        mockPrepare.mockResolvedValue({ ok: false, reason: 'offline' });
        const { result } = await mount();
        expect(result.current.autoStartArmed).toBe(true);
        await act(async () => { await result.current.prepareOffer(); });
        expect(result.current.startFailed).toBe(true);
        expect(result.current.autoStartArmed).toBe(false);
        // A new attempt clears it while it runs.
        mockPrepare.mockResolvedValue(ok(state({ member: true, eligibility: 'member' })));
        await act(async () => { await result.current.prepareOffer(); });
        expect(result.current.startFailed).toBe(false);
    });

    test('the start screen can report its own deadline', async () => {
        mockFetch.mockResolvedValue(ok(eligible));
        const { result } = await mount();
        act(() => result.current.noteStartFailed());
        expect(result.current.startFailed).toBe(true);
        expect(result.current.autoStartArmed).toBe(false);
    });

    test('a refused start (starts paused) leaves legacy rules, not an armed start', async () => {
        mockFetch.mockResolvedValue(ok(state({ member: false, eligibility: 'eligible', startsEnabled: false })));
        const { result } = await mount();
        expect(result.current.phase).toBe('not_in_pilot');
        expect(result.current.autoStartArmed).toBe(false);
    });
});

describe('P7 reminders follow notification permission', () => {
    test('syncReminders reads permission and schedules the reminders for an active grant right away', async () => {
        mockFetch.mockResolvedValue(ok(active));
        mockPermission = 'none';
        const { result } = await mount();
        mockSchedule.mockClear();
        mockPermission = 'full';
        await act(async () => { await result.current.syncReminders(); });
        expect(mockSchedule).toHaveBeenCalledWith(active.grant, expect.any(Number));
    });

    test('a permission that changes while the app is open schedules again (not only the next server read)', async () => {
        mockFetch.mockResolvedValue(ok(active));
        const { result } = await mount();
        const before = mockSchedule.mock.calls.length;
        mockPermission = 'full';
        await act(async () => { await result.current.syncReminders(); });
        expect(mockSchedule.mock.calls.length).toBeGreaterThan(before);
    });
});

describe('P10 the widget freezes only while the server enforces', () => {
    test('expired with enforcement on: frozen for this account', async () => {
        mockFetch.mockResolvedValue(ok(expired));
        await mount();
        expect(mockWidget).toHaveBeenLastCalledWith('user-1');
    });

    test('expired with enforcement off (a soft pilot, the operator\'s pause): the widget keeps its figure', async () => {
        mockFetch.mockResolvedValue(ok({ ...expired, enforcementEnabled: false }));
        await mount();
        expect(mockWidget).toHaveBeenLastCalledWith(null);
    });
});


const deferred = <T,>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(r => { resolve = r; });
    return { promise, resolve };
};
const notStarted = state({ member: true, eligibility: 'member' });
const startedOk = (st: AccessServerState) => ({ ok: true as const, status: 'started' as const, state: st, fetchedAtMono: 0 });

describe('F5 a read never overwrites a newer write', () => {
    test('a read in flight when start() applies its grant is dropped, so the grant is not replaced by "eligible"', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        expect(result.current.phase).toBe('eligible');

        // A read begins (a foreground, a retry...) and its RPC is slow...
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let refreshing!: Promise<void>;
        act(() => { refreshing = result.current.refresh(); });
        // ...the start lands first...
        mockStartPeriod.mockResolvedValue(startedOk(active));
        await act(async () => { await result.current.start(); });
        expect(result.current.phase).toBe('active');
        expect(result.current.grant?.id).toBe('g1');
        // ...and then the old answer (no grant yet) arrives. It must not win.
        await act(async () => { slow.resolve(ok(eligible)); await refreshing; });
        expect(result.current.phase).toBe('active');
        expect(result.current.grant?.id).toBe('g1');
        expect(result.current.autoStartArmed).toBe(false);
    });

    test('the same for prepareOffer(): a member who has not started is not turned back into "eligible"', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let refreshing!: Promise<void>;
        act(() => { refreshing = result.current.refresh(); });
        mockPrepare.mockResolvedValue(ok(notStarted));
        await act(async () => { await result.current.prepareOffer(); });
        expect(result.current.phase).toBe('not_started');
        await act(async () => { slow.resolve(ok(eligible)); await refreshing; });
        expect(result.current.phase).toBe('not_started');
    });

    test('a failed start that still answered with a state is a write too', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let refreshing!: Promise<void>;
        act(() => { refreshing = result.current.refresh(); });
        mockStartPeriod.mockResolvedValue({ ok: false, status: 'starts_paused', state: notStarted });
        await act(async () => { await result.current.start(); });
        await act(async () => { slow.resolve(ok(eligible)); await refreshing; });
        expect(result.current.phase).toBe('not_started');
    });

    test('a read that begins AFTER the write is not dropped: it is the newer answer', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        mockStartPeriod.mockResolvedValue(startedOk(active));
        await act(async () => { await result.current.start(); });
        // Later the server says the grant ended (its clock moved): a fresh read, so it applies.
        mockFetch.mockResolvedValueOnce(ok(expired));
        await act(async () => { await result.current.refresh(); });
        expect(result.current.phase).toBe('expired');
    });

    test('refresh() after a write starts a new read instead of joining the stale one still in flight', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let first!: Promise<void>;
        act(() => { first = result.current.refresh(); });
        mockStartPeriod.mockResolvedValue(startedOk(active));
        await act(async () => { await result.current.start(); });
        const callsBefore = mockFetch.mock.calls.length;
        mockFetch.mockResolvedValueOnce(ok(active));
        await act(async () => { await result.current.refresh(); });
        // A second request went out (it did not just wait for the stale one), and the answer is the fresh one.
        expect(mockFetch.mock.calls.length).toBe(callsBefore + 1);
        expect(result.current.phase).toBe('active');
        await act(async () => { slow.resolve(ok(eligible)); await first; });
        expect(result.current.phase).toBe('active');
    });

    test('a stale read does not schedule pending retries on top of the newer answer', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let refreshing!: Promise<void>;
        act(() => { refreshing = result.current.refresh(); });
        mockStartPeriod.mockResolvedValue(startedOk(active));
        await act(async () => { await result.current.start(); });
        const calls = mockFetch.mock.calls.length;
        // The stale answer is a "not decided yet" one: it must not start the 3 s / 10 s / 30 s retries.
        await act(async () => { slow.resolve(ok(pending)); await refreshing; });
        expect(result.current.startPending).toBe(false);
        await tick(60_000);
        expect(mockFetch.mock.calls.length).toBe(calls);
        expect(result.current.phase).toBe('active');
    });
});

describe('F5 a superseded read never leaves the retry state stuck', () => {
    test('a retry-triggered read that a start supersedes still clears "pending", so Home is not held forever', async () => {
        mockFetch.mockResolvedValueOnce(ok(pending));
        const { result } = await mount();
        expect(result.current.startPending).toBe(true);
        // The 3 s retry fires; its RPC is slow...
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        await tick(3_100);
        expect(result.current.startPending).toBe(true);
        // ...the start lands first (this account turned out to be a member)...
        mockStartPeriod.mockResolvedValue(startedOk(active));
        await act(async () => { await result.current.start(); });
        // ...and the superseded read finishes without applying anything.
        await act(async () => { slow.resolve(ok(pending)); });
        expect(result.current.phase).toBe('active');
        expect(result.current.startPending).toBe(false);
        const calls = mockFetch.mock.calls.length;
        await tick(60_000);
        expect(mockFetch.mock.calls.length).toBe(calls);
    });
});

describe('F5 a purchase that lands while a read is in flight chains one more read', () => {
    const purchase = async () => { await act(async () => { Array.from(mockSubListeners).forEach(cb => cb()); }); };

    test('the read under way may predate the purchase, so one more is made after it', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        mockSubStatus.mockResolvedValue({ isPro: false, source: 'revenuecat' });
        const { result } = await mount();
        expect(result.current.storeSubscribed).toBe(false);

        // A read starts; its store lookup says "not Pro" (it was sent before the purchase finished)...
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let refreshing!: Promise<void>;
        act(() => { refreshing = result.current.refresh(); });
        await act(async () => {}); // the read reaches its RPC and waits there
        const callsMid = mockFetch.mock.calls.length;
        // ...the purchase lands. Nothing new may go out until the read in flight is done...
        mockSubStatus.mockResolvedValue({ isPro: true, source: 'revenuecat' });
        mockFetch.mockResolvedValue(ok(active));
        await purchase();
        expect(mockFetch.mock.calls.length).toBe(callsMid);
        // ...and then exactly one more read follows it.
        await act(async () => { slow.resolve(ok(eligible)); await refreshing; });
        await act(async () => {});
        expect(mockFetch.mock.calls.length).toBe(callsMid + 1);
        expect(result.current.storeSubscribed).toBe(true);
        expect(result.current.phase).toBe('subscribed');
    });

    test('with no read in flight a purchase makes exactly one read', async () => {
        mockFetch.mockResolvedValue(ok(active));
        await mount();
        const before = mockFetch.mock.calls.length;
        await purchase();
        expect(mockFetch.mock.calls.length).toBe(before + 1);
    });

    test('two purchases during one read still make only one more read', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let refreshing!: Promise<void>;
        act(() => { refreshing = result.current.refresh(); });
        await act(async () => {});
        const callsMid = mockFetch.mock.calls.length;
        mockFetch.mockResolvedValue(ok(active));
        await purchase();
        await purchase();
        await act(async () => { slow.resolve(ok(eligible)); await refreshing; });
        await act(async () => {});
        expect(mockFetch.mock.calls.length).toBe(callsMid + 1);
    });
});

describe('F11 the end of a Pro window that is not a store subscription', () => {
    test('a gift or creator window (profile source) is named by its end; it is not a store subscription', async () => {
        const ends = Date.parse('2026-12-01T00:00:00Z');
        mockFetch.mockResolvedValue(ok(state({ member: true, eligibility: 'member', independentEntitlement: true, entitled: true })));
        mockSubStatus.mockResolvedValue({ isPro: true, source: 'profile', expiresAt: new Date(ends) });
        const { result } = await mount();
        expect(result.current.phase).toBe('subscribed');
        expect(result.current.storeSubscribed).toBe(false);
        expect(result.current.proUntil).toBe(ends);
    });

    test('a store subscription, a window with no end, or no Pro at all has none', async () => {
        mockFetch.mockResolvedValue(ok(active));
        mockSubStatus.mockResolvedValue({ isPro: true, source: 'revenuecat', expiresAt: new Date('2027-01-01T00:00:00Z') });
        const store = await mount();
        expect(store.result.current.storeSubscribed).toBe(true);
        expect(store.result.current.proUntil).toBeNull();
        store.unmount();
        mockSubStatus.mockResolvedValue({ isPro: true, source: 'cache', expiresAt: null });
        const open = await mount();
        expect(open.result.current.proUntil).toBeNull();
        open.unmount();
        mockSubStatus.mockResolvedValue({ isPro: false, source: 'profile', expiresAt: new Date('2027-01-01T00:00:00Z') });
        const none = await mount();
        expect(none.result.current.proUntil).toBeNull();
    });
});

describe('F15 a Pro door waits for a pending free-Pro answer (gate registry)', () => {
    /** Run the wait and play the clock; resolves with the answer. */
    const settle = async (ms: number) => {
        let out: boolean | undefined;
        const p = settlePaywallRedirect().then(v => { out = v; });
        await act(async () => {}); // the re-read resolves
        await act(async () => { jest.advanceTimersByTime(ms); }); // the provider's state commits
        await act(async () => { await p; });
        return out;
    };

    test('the registry says "pending" while the first answer is a not-decided one, and "final" afterwards', async () => {
        mockFetch.mockResolvedValue(ok(pending));
        const { result } = await mount();
        expect(result.current.startPending).toBe(true);
        expect(paywallAnswerPending()).toBe(true);
        // Legacy rules while it waits: the registry does not redirect by itself.
        expect(paywallRedirectsToAccess()).toBe(false);
        await tick(3_100);
        await tick(10_100);
        await tick(30_100);
        expect(result.current.startPending).toBe(false);
        expect(paywallAnswerPending()).toBe(false);
    });

    test('it re-reads, and an account that turns out eligible goes to the START screen, not the priced paywall', async () => {
        mockFetch.mockResolvedValueOnce(ok(pending)).mockResolvedValue(ok(eligible));
        const { result } = await mount();
        expect(paywallAnswerPending()).toBe(true);
        const callsBefore = mockFetch.mock.calls.length;
        expect(await settle(PAYWALL_COMMIT_GRACE_MS + 20)).toBe(true);
        expect(mockFetch.mock.calls.length).toBe(callsBefore + 1);
        expect(result.current.phase).toBe('eligible');
        openAccessFor('atlas');
        expect(router.push).toHaveBeenCalledWith('/access/start?source=atlas');
    });

    test('a member who has not started goes to the start screen too', async () => {
        mockFetch.mockResolvedValueOnce(ok(pending)).mockResolvedValue(ok(notStarted));
        await mount();
        expect(await settle(PAYWALL_COMMIT_GRACE_MS + 20)).toBe(true);
        openAccessFor('scan');
        expect(router.push).toHaveBeenCalledWith('/access/start?source=scan');
    });

    test('an active or expired member goes to the membership screen', async () => {
        mockFetch.mockResolvedValueOnce(ok(pending)).mockResolvedValue(ok(expired));
        await mount();
        expect(await settle(PAYWALL_COMMIT_GRACE_MS + 20)).toBe(true);
        openAccessFor('atlas');
        expect(router.push).toHaveBeenCalledWith('/access?source=atlas');
    });

    test('an account outside the pilot gets the legacy paywall (false)', async () => {
        mockFetch.mockResolvedValueOnce(ok(pending)).mockResolvedValue(ok(state({ eligibility: 'not_new' })));
        const { result } = await mount();
        expect(await settle(PAYWALL_COMMIT_GRACE_MS + 20)).toBe(false);
        expect(result.current.phase).toBe('not_in_pilot');
        expect(router.push).not.toHaveBeenCalled();
    });

    test('it waits at most four seconds when the re-read never comes back, then uses what is known', async () => {
        mockFetch.mockResolvedValueOnce(ok(pending)).mockReturnValue(new Promise(() => {}));
        await mount();
        let out: boolean | undefined;
        void settlePaywallRedirect().then(v => { out = v; });
        await act(async () => { jest.advanceTimersByTime(PAYWALL_PENDING_WAIT_MS - 100); });
        expect(out).toBeUndefined();
        await act(async () => { jest.advanceTimersByTime(200); });
        expect(out).toBe(false); // still legacy rules: nothing better is known
    });

    test('with nothing pending the door is never held', async () => {
        mockFetch.mockResolvedValue(ok(active));
        await mount();
        expect(paywallAnswerPending()).toBe(false);
        expect(paywallRedirectsToAccess()).toBe(true);
    });
});


describe('R6 one predicate sends a Pro door to the pilot, on both paths', () => {
    test('an eligible account reaches the START screen by the plain redirect and by the pending settle alike', async () => {
        // Path 1: the answer is final (eligible), the door redirects at once.
        mockFetch.mockResolvedValue(ok(eligible));
        const first = await mount();
        expect(first.result.current.phase).toBe('eligible');
        expect(paywallAnswerPending()).toBe(false);
        expect(paywallRedirectsToAccess()).toBe(true);
        openAccessFor('atlas');
        const direct = (router.push as jest.Mock).mock.calls.map(c => c[0]);
        first.unmount();
        (router.push as jest.Mock).mockClear();

        // Path 2: the answer is pending, the door waits and settles on the same account turning out eligible.
        mockFetch.mockReset();
        mockFetch.mockResolvedValueOnce(ok(pending)).mockResolvedValue(ok(eligible));
        await mount();
        expect(paywallAnswerPending()).toBe(true);
        let settled: boolean | undefined;
        const p = settlePaywallRedirect().then(v => { settled = v; });
        await act(async () => {});
        await act(async () => { jest.advanceTimersByTime(PAYWALL_COMMIT_GRACE_MS + 20); });
        await act(async () => { await p; });
        expect(settled).toBe(true);
        openAccessFor('atlas');
        const viaSettle = (router.push as jest.Mock).mock.calls.map(c => c[0]);

        expect(direct).toEqual(['/access/start?source=atlas']);
        expect(viaSettle).toEqual(direct);
    });

    test.each([
        ['eligible', eligible, true],
        ['not_started', notStarted, true],
        ['active', active, true],
        ['expired', expired, true],
        ['not_in_pilot', state({ eligibility: 'not_new' }), false],
    ])('%s: the plain redirect and the settle give the same answer', async (_name, st, expected) => {
        mockFetch.mockResolvedValueOnce(ok(pending)).mockResolvedValue(ok(st));
        await mount();
        let settled: boolean | undefined;
        const p = settlePaywallRedirect().then(v => { settled = v; });
        await act(async () => {});
        await act(async () => { jest.advanceTimersByTime(PAYWALL_COMMIT_GRACE_MS + 20); });
        await act(async () => { await p; });
        expect(settled).toBe(expected);
        expect(paywallRedirectsToAccess()).toBe(expected);
    });
});

describe('R7 an answer read back from the cache is not a write', () => {
    test('prepareOffer served from the cache does not make a read that is already in flight look stale', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        // A read begins and is slow (it will bring the server's own, newer answer: started elsewhere)...
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let refreshing!: Promise<void>;
        act(() => { refreshing = result.current.refresh(); });
        // ...prepareOffer's call fails, and the last good answer from this device's cache stands in.
        mockPrepare.mockResolvedValue({ ok: true, state: notStarted, fetchedAtMono: 0, fromCache: true, cachedAt: 0 });
        await act(async () => { await result.current.prepareOffer(); });
        expect(result.current.fromCache).toBe(true);
        // The server's answer arrives and wins: the cache was never a newer write.
        await act(async () => { slow.resolve(ok(active)); await refreshing; });
        expect(result.current.phase).toBe('active');
        expect(result.current.grant?.id).toBe('g1');
        expect(result.current.fromCache).toBe(false);
    });

    test('...while a prepareOffer answered by the server still beats a read in flight (F5 is unchanged)', async () => {
        mockFetch.mockResolvedValueOnce(ok(eligible));
        const { result } = await mount();
        const slow = deferred<ReturnType<typeof ok>>();
        mockFetch.mockReturnValueOnce(slow.promise);
        let refreshing!: Promise<void>;
        act(() => { refreshing = result.current.refresh(); });
        mockPrepare.mockResolvedValue(ok(notStarted));
        await act(async () => { await result.current.prepareOffer(); });
        await act(async () => { slow.resolve(ok(eligible)); await refreshing; });
        expect(result.current.phase).toBe('not_started');
    });
});

describe('R8 an answer for an account that is no longer signed in is dropped', () => {
    const switchTo = async (hook: ReturnType<typeof renderHook>, id: string) => {
        mockUserId = id;
        hook.rerender({});
        await act(async () => {});
    };

    test('prepareOffer: the first account\'s membership never lands on the account that signed in meanwhile', async () => {
        mockFetch.mockResolvedValue(ok(eligible));
        const hook = await mount();
        const slow = deferred<ReturnType<typeof ok>>();
        mockPrepare.mockReturnValue(slow.promise);
        let preparing!: Promise<AccessServerState | null>;
        act(() => { preparing = hook.result.current.prepareOffer(); });
        await act(async () => {}); // the store lookup is done, the RPC is out
        await switchTo(hook, 'user-2');
        expect(hook.result.current.phase).toBe('eligible');
        let out: AccessServerState | null | undefined;
        await act(async () => { slow.resolve(ok(notStarted)); out = await preparing; });
        // Nothing applied to the second account: still "eligible", not user-1's "not_started".
        expect(out).toBeNull();
        expect(hook.result.current.phase).toBe('eligible');
        expect(hook.result.current.startFailed).toBe(false);
        // And no write was recorded, so the second account's own reads are not discarded as stale.
        mockFetch.mockResolvedValueOnce(ok(active));
        await act(async () => { await hook.result.current.refresh(); });
        expect(hook.result.current.phase).toBe('active');
    });

    test('prepareOffer: a failed answer for the first account does not mark the second account\'s start as failed', async () => {
        mockFetch.mockResolvedValue(ok(eligible));
        const hook = await mount();
        const slow = deferred<{ ok: false; reason: 'offline' }>();
        mockPrepare.mockReturnValue(slow.promise);
        act(() => { void hook.result.current.prepareOffer(); });
        await act(async () => {});
        await switchTo(hook, 'user-2');
        await act(async () => { slow.resolve({ ok: false, reason: 'offline' }); });
        expect(hook.result.current.startFailed).toBe(false);
        expect(hook.result.current.autoStartArmed).toBe(true);
    });

    test('prepareOffer: the account changing while the store country is read drops the answer too', async () => {
        mockFetch.mockResolvedValue(ok(eligible));
        const hook = await mount();
        const hint = deferred<{ storefront: string; currency: string }>();
        mockHint.mockReturnValue(hint.promise);
        let preparing!: Promise<AccessServerState | null>;
        act(() => { preparing = hook.result.current.prepareOffer(); });
        await switchTo(hook, 'user-2');
        mockPrepare.mockClear();
        let out: AccessServerState | null | undefined;
        await act(async () => { hint.resolve({ storefront: 'GBR', currency: 'GBP' }); out = await preparing; });
        expect(out).toBeNull();
        expect(mockPrepare).not.toHaveBeenCalled();
    });

    test('start: the first account\'s grant never lands on the account that signed in meanwhile', async () => {
        mockFetch.mockResolvedValue(ok(eligible));
        const hook = await mount();
        const slow = deferred<ReturnType<typeof startedOk>>();
        mockStartPeriod.mockReturnValue(slow.promise);
        let starting!: Promise<{ ok: boolean; status: string }>;
        act(() => { starting = hook.result.current.start(); });
        await switchTo(hook, 'user-2');
        let res: { ok: boolean; status: string } | undefined;
        await act(async () => { slow.resolve(startedOk(active)); res = await starting; });
        // The caller is not told this account started; nothing was applied, no refresh was triggered.
        expect(res).toEqual({ ok: false, status: 'error', state: null });
        expect(hook.result.current.phase).toBe('eligible');
        expect(hook.result.current.grant).toBeNull();
        expect(hook.result.current.startFailed).toBe(false);
    });

    test('start: a refused start for the first account does not mark the second account failed or apply its state', async () => {
        mockFetch.mockResolvedValue(ok(eligible));
        const hook = await mount();
        const slow = deferred<{ ok: false; status: 'starts_paused'; state: AccessServerState }>();
        mockStartPeriod.mockReturnValue(slow.promise);
        act(() => { void hook.result.current.start(); });
        await switchTo(hook, 'user-2');
        await act(async () => { slow.resolve({ ok: false, status: 'starts_paused', state: notStarted }); });
        expect(hook.result.current.phase).toBe('eligible');
        expect(hook.result.current.startFailed).toBe(false);
    });

    test('the same account is unaffected: a normal prepareOffer and start still apply', async () => {
        mockFetch.mockResolvedValue(ok(eligible));
        const { result } = await mount();
        mockPrepare.mockResolvedValue(ok(notStarted));
        await act(async () => { await result.current.prepareOffer(); });
        expect(result.current.phase).toBe('not_started');
        mockStartPeriod.mockResolvedValue(startedOk(active));
        await act(async () => { await result.current.start(); });
        expect(result.current.phase).toBe('active');
    });
});
