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
 */
import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import type { AccessServerState } from '../lib/access/accessPolicy';

let mockOnline = true;
jest.mock('../lib/featureFlags', () => ({ isAccessPilotEnabled: () => true }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1', is_anonymous: false } }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/offlineQueue', () => ({ countAccessBlocked: async () => 0, flushQueueSafe: async () => {} }));
const mockWidget = jest.fn();
jest.mock('../lib/widgetSnapshot', () => ({ setWidgetAccessUnavailable: (...a: unknown[]) => mockWidget(...a) }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('../lib/access/accessMilestones', () => ({ clearAccessMilestones: async () => {} }));
const mockSubStatus = jest.fn();
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: (...a: unknown[]) => mockSubStatus(...a),
    syncServerEntitlementNow: async () => true,
}));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn(), subscribeToSubscriptionChanges: () => () => {} }));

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

import { AccessProvider } from '../context/AccessContext';
import { useAccess } from '../context/accessValue';

const NOW = Date.parse('2026-10-24T09:00:00Z');
const state = (over: Partial<AccessServerState> = {}): AccessServerState => ({
    serverNow: NOW, policyVersion: 'fourteen_day_v1', member: false, eligibility: 'eligible', startsEnabled: true, enforcementEnabled: true,
    grantHours: 336, grant: null, experiment: null, entitled: false, independentEntitlement: false, coreEnforced: false, ...over,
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
