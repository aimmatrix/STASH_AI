/**
 * __tests__/accessAllowanceProvider.test.tsx
 *
 * The real AccessProvider with the free weekly allowance of manual expenses on (DECISIONS D26):
 *   - `access.expiredAllowance` is the server's answer rolled over to the new week when the week it counted has ended;
 *   - requireAccess('manualExpense') lets an expired member with free expenses left add one, and is exactly the
 *     core-write door in every other case (switch off, an older server, nothing left, not expired);
 *   - with none left it opens the membership screen with reason=allowance_used and says so to analytics;
 *   - noteAllowanceUsed counts a save down at once, tells analytics, and reads the server again;
 *   - ONE derived view feeds the gate, the quiet line and the toast's count (also from a cached answer read before the
 *     grant ended), and it subtracts the free expenses waiting in the PERSISTED offline queue (A1/A2);
 *   - a flush that takes tagged rows off the queue moves the count, says access_allowance_used once per row it inserted
 *     and re-reads the server (A4); an Undo / rollback re-read gets past a read already under way (A5);
 *   - a server refusal with the hint allowance_used zeroes the count and opens the same screen;
 *   - reminders NEVER name the allowance (A3); kept expenses try again when a new week has room.
 */
import React from 'react';
import { DeviceEventEmitter } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import type { AccessServerState, ExpiredAllowance } from '../lib/access/accessPolicy';

let mockOnline = true;
jest.mock('../lib/featureFlags', () => ({ isAccessPilotEnabled: () => true }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1', is_anonymous: false } }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
const mockCountBlocked = jest.fn();
const mockCountQueued = jest.fn();
const mockFlush = jest.fn();
jest.mock('../lib/offlineQueue', () => ({
    countAccessBlocked: (...a: unknown[]) => mockCountBlocked(...a),
    countQueuedAllowanceUses: (...a: unknown[]) => mockCountQueued(...a),
    flushQueueSafe: (...a: unknown[]) => mockFlush(...a),
}));
jest.mock('../lib/widgetSnapshot', () => ({ setWidgetAccessUnavailable: jest.fn() }));
const mockEmit = jest.fn();
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: (...a: unknown[]) => mockEmit(...a) }));
jest.mock('../lib/access/accessMilestones', () => ({ clearAccessMilestones: async () => {} }));
jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: async () => ({ isPro: false, source: 'none' }),
    syncServerEntitlementNow: async () => true,
}));
jest.mock('../lib/subscriptionEvents', () => ({
    notifySubscriptionsChanged: jest.fn(),
    subscribeToSubscriptionChanges: () => () => {},
}));

let mockMono = 0;
const mockFetch = jest.fn();
jest.mock('../lib/access/accessClient', () => ({
    monoNow: () => mockMono,
    fetchAccessState: (...a: unknown[]) => mockFetch(...a),
    prepareAccessOffer: jest.fn(),
    startAccessPeriod: jest.fn(),
    readCachedAccess: async () => null,
    refreshOfflineLease: async () => null,
    requestScanAdmission: async () => null,
    clearAccessCaches: async () => {},
}));
jest.mock('../lib/access/storefront', () => ({ loadStorefrontHint: async () => ({ storefront: 'GBR', currency: 'GBP' }) }));
const mockSchedule = jest.fn();
jest.mock('../lib/access/accessNotifications', () => ({
    scheduleAccessReminders: (...a: unknown[]) => mockSchedule(...a),
    cancelAccessReminders: jest.fn(async () => {}),
}));
jest.mock('../lib/notificationPermission', () => ({ getNotificationPermissionState: async () => 'granted' }));

import { router } from 'expo-router';
import { AccessProvider } from '../context/AccessContext';
import { useAccess } from '../context/accessValue';
import { reportAllowanceFlush } from '../lib/access/allowanceQueueEvents';
import { OFFLINE_QUEUE_CHANGED_EVENT } from '../lib/offlineEvents';

const NOW = Date.parse('2026-10-24T09:00:00Z'); // Saturday; the grant ended on Friday
const MONDAY = Date.parse('2026-10-26T00:00:00Z');
const H = 3_600_000;

const allowance = (over: Partial<ExpiredAllowance> = {}): ExpiredAllowance => ({
    enabled: true, perWeek: 5, applies: true, usedThisWeek: 2, remaining: 3, resetsAt: MONDAY, ...over,
});
const state = (over: Partial<AccessServerState> = {}): AccessServerState => ({
    serverNow: NOW, policyVersion: 'fourteen_day_v1', member: true, existingAccount: false, eligibility: 'member', startsEnabled: true, enforcementEnabled: true,
    grantHours: 336, grant: { id: 'g1', startedAt: NOW - 15 * 86_400_000, endsAt: NOW - 20 * H }, experiment: null,
    entitled: false, independentEntitlement: false, coreEnforced: true, expiredAllowance: allowance(), ...over,
});
const ok = (s: AccessServerState) => ({ ok: true as const, state: s, fetchedAtMono: 0, fromCache: false as const });

const wrapper = ({ children }: { children: React.ReactNode }) => <AccessProvider>{children}</AccessProvider>;
const mount = async () => {
    const hook = renderHook(() => useAccess(), { wrapper });
    await act(async () => {});
    return hook;
};
const gateEvents = () => mockEmit.mock.calls.filter(([name]) => name === 'access_gate_shown');
const allowanceEvents = (name: string) => mockEmit.mock.calls.filter(([n]) => n === name).map(([, props]) => props);

beforeEach(() => {
    jest.useFakeTimers();
    mockOnline = true;
    mockMono = 0;
    mockFetch.mockReset();
    mockEmit.mockReset();
    mockSchedule.mockReset();
    mockSchedule.mockResolvedValue('scheduled');
    mockCountBlocked.mockReset();
    mockCountBlocked.mockResolvedValue(0);
    mockCountQueued.mockReset();
    mockCountQueued.mockResolvedValue(0);
    mockFlush.mockReset();
    mockFlush.mockResolvedValue(undefined);
    (router.push as jest.Mock).mockClear();
});
afterEach(() => jest.useRealTimers());

describe('access.expiredAllowance', () => {
    test('is the server\'s answer for an expired member', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        expect(result.current.phase).toBe('expired');
        expect(result.current.expiredAllowance).toEqual(allowance());
    });

    test('is null when the server does not say (an older server)', async () => {
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: null })));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toBeNull();
    });

    test('rolls over to the new week when the clock passes the reset, with nothing used in it', async () => {
        mockFetch.mockResolvedValue(ok(state({
            serverNow: MONDAY - H, expiredAllowance: allowance({ usedThisWeek: 5, remaining: 0 }),
            grant: { id: 'g1', startedAt: NOW - 15 * 86_400_000, endsAt: NOW - 20 * H },
        })));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 0, usedThisWeek: 5 });
        // An hour passes on the monotonic clock: it is Monday 00:00 in London. The minute tick re-reads the clock.
        mockMono = H + 1_000;
        await act(async () => { jest.advanceTimersByTime(60_000); });
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 5, usedThisWeek: 0, resetsAt: Date.parse('2026-11-02T00:00:00Z') });
    });
});

describe('an answer read before the grant ended', () => {
    // Active at the answer, ends two hours later; the allowance (switch on) says it does not apply yet.
    const beforeEnd = (over: Partial<AccessServerState> = {}) => state({
        grant: { id: 'g1', startedAt: NOW - 12 * 86_400_000, endsAt: NOW + 2 * H }, entitled: true, coreEnforced: false,
        expiredAllowance: allowance({ applies: false, remaining: 0, usedThisWeek: 0 }), ...over,
    });

    test('once the end passes while the app is open, the allowance applies with the whole week, and a Save is allowed', async () => {
        mockFetch.mockResolvedValue(ok(beforeEnd()));
        const { result } = await mount();
        expect(result.current.phase).toBe('ending_soon');
        expect(result.current.expiredAllowance).toMatchObject({ applies: false, remaining: 0 });
        mockMono = 3 * H;
        await act(async () => { jest.advanceTimersByTime(60_000); });
        expect(result.current.phase).toBe('expired');
        expect(result.current.expiredAllowance).toMatchObject({ applies: true, remaining: 5, usedThisWeek: 0 });
        let allowed = false;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(true);
    });

    test('the same goes for a cached answer read offline after the end', async () => {
        mockFetch.mockResolvedValue({ ok: true, state: beforeEnd({ serverNow: NOW + 3 * H }), fetchedAtMono: 0, fromCache: true as const, cachedAt: NOW });
        const { result } = await mount();
        expect(result.current.phase).toBe('expired');
        expect(result.current.expiredAllowance).toMatchObject({ applies: true, remaining: 5 });
    });

    test('but not for a member the server did not call entitled (then "does not apply" is the server\'s word)', async () => {
        mockFetch.mockResolvedValue(ok(beforeEnd({ serverNow: NOW + 3 * H, entitled: false })));
        const { result } = await mount();
        expect(result.current.phase).toBe('expired');
        expect(result.current.expiredAllowance).toMatchObject({ applies: false, remaining: 0 });
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense');
    });

    test('and never with the allowance switched off', async () => {
        mockFetch.mockResolvedValue(ok(beforeEnd({ serverNow: NOW + 3 * H, expiredAllowance: allowance({ enabled: false, applies: false, remaining: 0 }) })));
        const { result } = await mount();
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
    });
});

describe('requireAccess("manualExpense")', () => {
    test('lets an expired member with free expenses left add one: no screen, no gate event', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        let allowed = false;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(true);
        expect(router.push).not.toHaveBeenCalled();
        expect(gateEvents()).toEqual([]);
    });

    test('the same member through the core-write door is still sent to subscribe (nothing else was opened up)', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('coreWrite', 'add_cash'); });
        expect(allowed).toBe(false);
        expect(router.push).toHaveBeenCalledWith('/access?source=add_cash');
        let premium = true;
        act(() => { premium = result.current.requireAccess('premium', 'quick_expense_scan'); });
        expect(premium).toBe(false);
        expect(router.push).toHaveBeenLastCalledWith('/access?source=quick_expense_scan');
    });

    test('with none left it opens the membership screen with reason=allowance_used and tells analytics once each way', async () => {
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 5, remaining: 0 }) })));
        const { result } = await mount();
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense&reason=allowance_used');
        // A manual expense is core work for the gate event: the catalogue's kinds are coreWrite and premium.
        expect(gateEvents()).toEqual([['access_gate_shown', { kind: 'coreWrite', phase: 'expired', door: 'subscribe', trigger: 'quick_expense' }]]);
        expect(allowanceEvents('access_allowance_exhausted')).toEqual([{ via: 'gate', trigger: 'quick_expense' }]);
    });

    test('switch off: exactly today\'s door (subscribe, no reason, no allowance event)', async () => {
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ enabled: false, applies: false, remaining: 0 }) })));
        const { result } = await mount();
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense');
        expect(allowanceEvents('access_allowance_exhausted')).toEqual([]);
    });

    test('an older server (no allowance at all): exactly today\'s door', async () => {
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: null })));
        const { result } = await mount();
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense');
        expect(allowanceEvents('access_allowance_exhausted')).toEqual([]);
    });

    test('enforcement off: nothing is refused at all, as before', async () => {
        mockFetch.mockResolvedValue(ok(state({ enforcementEnabled: false, expiredAllowance: null })));
        const { result } = await mount();
        let allowed = false;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(true);
    });

    test('an active member is allowed and nothing is opened', async () => {
        mockFetch.mockResolvedValue(ok(state({
            grant: { id: 'g1', startedAt: NOW - 86_400_000, endsAt: NOW + 13 * 86_400_000 }, entitled: true, coreEnforced: false,
            expiredAllowance: allowance({ applies: false, remaining: 0 }),
        })));
        const { result } = await mount();
        expect(result.current.phase).toBe('active');
        let allowed = false;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(true);
        expect(router.push).not.toHaveBeenCalled();
    });
});

describe('noteAllowanceUsed', () => {
    test('counts the save down at once, tells analytics how many are left, and reads the server again', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        mockFetch.mockClear();
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 3, remaining: 2 }) })));
        let left: number | null = null;
        await act(async () => { left = result.current.noteAllowanceUsed(); });
        expect(left).toBe(2);
        expect(result.current.expiredAllowance).toMatchObject({ usedThisWeek: 3, remaining: 2 });
        expect(allowanceEvents('access_allowance_used')).toEqual([{ remaining: 2 }]);
        await act(async () => {});
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 2 });
    });

    test('two quick saves count twice, 3 → 2 → 1, before React has rendered the first', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        const left: (number | null)[] = [];
        await act(async () => {
            left.push(result.current.noteAllowanceUsed());
            left.push(result.current.noteAllowanceUsed());
        });
        expect(left).toEqual([2, 1]);
        expect(allowanceEvents('access_allowance_used')).toEqual([{ remaining: 2 }, { remaining: 1 }]);
    });

    test('the last one takes it to 0, and the next Save is sent to the membership screen with the reason', async () => {
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 4, remaining: 1 }) })));
        const { result } = await mount();
        // What the server says when it is asked again after the save.
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 5, remaining: 0 }) })));
        let left: number | null = null;
        await act(async () => { left = result.current.noteAllowanceUsed(); });
        expect(left).toBe(0);
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense&reason=allowance_used');
    });

    test('with no allowance to count it does nothing and says null', async () => {
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: null })));
        const { result } = await mount();
        mockFetch.mockClear();
        let left: number | null = 7;
        await act(async () => { left = result.current.noteAllowanceUsed(); });
        expect(left).toBeNull();
        expect(allowanceEvents('access_allowance_used')).toEqual([]);
        expect(mockFetch).not.toHaveBeenCalled();
    });
});

describe('handleServerRefusal', () => {
    test('allowanceUsed: this week\'s are gone now, analytics hears it from the server, the screen opens with the reason, the count is read again', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        mockFetch.mockClear();
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 5, remaining: 0 }) })));
        await act(async () => { result.current.handleServerRefusal('quick_expense_refused', { allowanceUsed: true }); });
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 0, usedThisWeek: 5 });
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense_refused&reason=allowance_used');
        expect(allowanceEvents('access_allowance_exhausted')).toEqual([{ via: 'server', trigger: 'quick_expense_refused' }]);
        await act(async () => {});
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    test('the server saying "used up" is believed over a stale answer that had the allowance off', async () => {
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ enabled: false, applies: false, remaining: 0, usedThisWeek: 0 }) })));
        const { result } = await mount();
        mockFetch.mockClear();
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 5, remaining: 0 }) })));
        await act(async () => { result.current.handleServerRefusal('quick_expense_refused', { allowanceUsed: true }); });
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense_refused&reason=allowance_used');
        expect(result.current.expiredAllowance).toMatchObject({ enabled: true, applies: true, remaining: 0 });
    });

    test('the plain refusal is what it always was: the screen, no reason, no allowance event', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        act(() => { result.current.handleServerRefusal('add_cash_refused'); });
        expect(router.push).toHaveBeenCalledWith('/access?source=add_cash_refused');
        expect(allowanceEvents('access_allowance_exhausted')).toEqual([]);
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 3 });
    });
});

describe('reminders and kept expenses', () => {
    const active = (over: Partial<AccessServerState> = {}) => state({
        grant: { id: 'g1', startedAt: NOW - 86_400_000, endsAt: NOW + 13 * 86_400_000 }, entitled: true, coreEnforced: false,
        expiredAllowance: allowance({ applies: false, remaining: 0, usedThisWeek: 0 }), ...over,
    });

    test('the free-Pro reminders are scheduled exactly as before, whatever the switch says: they never name the allowance', async () => {
        // The note is shown days after it is scheduled; the operator's switch can change in between (A3).
        for (const expiredAllowance of [allowance({ applies: false, remaining: 0, usedThisWeek: 0 }),
            allowance({ enabled: false, applies: false, remaining: 0 }), null]) {
            mockSchedule.mockClear();
            mockFetch.mockResolvedValue(ok(active({ expiredAllowance })));
            const { result, unmount } = await mount();
            await act(async () => { await result.current.refresh(); });
            expect(mockSchedule).toHaveBeenCalled();
            expect(mockSchedule.mock.calls.every(call => call.length === 2)).toBe(true);
            expect(mockSchedule).toHaveBeenCalledWith(expect.objectContaining({ id: 'g1' }), expect.any(Number));
            unmount();
        }
    });

    test('syncReminders (right after the OS prompt) is the same two-argument call', async () => {
        mockFetch.mockResolvedValue(ok(active()));
        const { result } = await mount();
        mockSchedule.mockClear();
        await act(async () => { await result.current.syncReminders(); });
        expect(mockSchedule).toHaveBeenCalledTimes(1);
        expect(mockSchedule.mock.calls[0]).toHaveLength(2);
    });

    test('expenses kept on the phone try again when an expired member has free ones left', async () => {
        mockCountBlocked.mockResolvedValue(2);
        mockFetch.mockResolvedValue(ok(state()));
        await mount();
        expect(mockFlush).toHaveBeenCalledWith(expect.anything(), undefined, expect.objectContaining({ retryAccessBlocked: true }));
    });

    test('but not when none are left, and not when the allowance is off', async () => {
        mockCountBlocked.mockResolvedValue(2);
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 5, remaining: 0 }) })));
        await mount();
        expect(mockFlush).not.toHaveBeenCalled();
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: null })));
        await mount();
        expect(mockFlush).not.toHaveBeenCalled();
    });
});

describe('free expenses waiting in the offline queue (A1)', () => {
    const queueChanged = async () => { await act(async () => { DeviceEventEmitter.emit(OFFLINE_QUEUE_CHANGED_EVENT); }); };

    test('they come off the remaining the gate and the quiet line both use: 3 left on the server, 2 waiting, 1 left', async () => {
        mockCountQueued.mockResolvedValue(2);
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        expect(mockCountQueued).toHaveBeenCalledWith('user-1');
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 1, usedThisWeek: 4, perWeek: 5 });
        let allowed = false;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(true);
    });

    test('with as many waiting as the server has room for, the gate blocks and the membership screen says why', async () => {
        mockCountQueued.mockResolvedValue(3);
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 0, usedThisWeek: 5 });
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense&reason=allowance_used');
        expect(allowanceEvents('access_allowance_exhausted')).toEqual([{ via: 'gate', trigger: 'quick_expense' }]);
    });

    test('more waiting than the week holds never goes below zero', async () => {
        mockCountQueued.mockResolvedValue(9);
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 0, usedThisWeek: 5 });
    });

    test('the queue is read from storage on a cold mount, including offline from a cached answer (a restart)', async () => {
        mockCountQueued.mockResolvedValue(3);
        mockFetch.mockResolvedValue({ ok: true, state: state(), fetchedAtMono: 0, fromCache: true as const, cachedAt: NOW });
        const { result } = await mount();
        expect(result.current.fromCache).toBe(true);
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
    });

    test('a queue change counts again: three saved offline in a row close the gate', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 3 });
        mockCountQueued.mockResolvedValue(3);
        await queueChanged();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 0 });
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
        // A row that left the queue unsent (parked, removed by the person) gives its slot back.
        mockCountQueued.mockResolvedValue(1);
        await queueChanged();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 2 });
    });

    test('the server\'s own room decides whether kept rows are tried again: 5 free and 5 kept still sends them', async () => {
        mockCountBlocked.mockResolvedValue(5);
        mockCountQueued.mockResolvedValue(5);
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 0, remaining: 5 }) })));
        const { result } = await mount();
        // Net of the kept rows nothing is left to promise, yet they are the first in line for the week's slots.
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 0 });
        expect(mockFlush).toHaveBeenCalledWith(expect.anything(), undefined, expect.objectContaining({ retryAccessBlocked: true }));
    });

    test('and none is sent when the server has no room, however many are kept', async () => {
        mockCountBlocked.mockResolvedValue(5);
        mockCountQueued.mockResolvedValue(5);
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 5, remaining: 0 }) })));
        await mount();
        expect(mockFlush).not.toHaveBeenCalled();
    });

    test('switch off: the queue changes nothing, today\'s door stays', async () => {
        mockCountQueued.mockResolvedValue(2);
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ enabled: false, applies: false, remaining: 0 }) })));
        const { result } = await mount();
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
        expect(router.push).toHaveBeenCalledWith('/access?source=quick_expense');
    });
});

describe('one derived view for the gate, the quiet line and noteAllowanceUsed (A2)', () => {
    // A cached answer read before the grant ended: the allowance says it does not apply yet; the member is expired now.
    const beforeEnd = (over: Partial<AccessServerState> = {}) => state({
        grant: { id: 'g1', startedAt: NOW - 12 * 86_400_000, endsAt: NOW + 2 * H }, entitled: true, coreEnforced: false,
        expiredAllowance: allowance({ applies: false, remaining: 0, usedThisWeek: 0 }), ...over,
    });
    const cachedAfterEnd = (s: AccessServerState) => ({ ok: true as const, state: { ...s, serverNow: NOW + 3 * H }, fetchedAtMono: 0, fromCache: true as const, cachedAt: NOW });

    test('the toast count matches the quiet line: 5 shown, one saved, 4 left (not "that was the last")', async () => {
        mockFetch.mockResolvedValue(cachedAfterEnd(beforeEnd()));
        const { result } = await mount();
        expect(result.current.phase).toBe('expired');
        expect(result.current.expiredAllowance).toMatchObject({ applies: true, remaining: 5 });
        let left: number | null = null;
        act(() => { left = result.current.noteAllowanceUsed(); });
        expect(left).toBe(4);
        expect(result.current.expiredAllowance).toMatchObject({ applies: true, remaining: 4, usedThisWeek: 1 });
        expect(allowanceEvents('access_allowance_used')).toEqual([{ remaining: 4 }]);
    });

    test('the same through the queue: 5 shown, 1 waiting, 4 shown; a save returns 3 and the line reads 3', async () => {
        mockCountQueued.mockResolvedValue(1);
        mockFetch.mockResolvedValue(cachedAfterEnd(beforeEnd()));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 4 });
        let left: number | null = null;
        act(() => { left = result.current.noteAllowanceUsed(); });
        expect(left).toBe(3);
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 3 });
    });

    test('and the last one is the last on both: 1 shown, saved, 0 returned, the gate then blocks', async () => {
        mockFetch.mockResolvedValue(cachedAfterEnd(beforeEnd({ expiredAllowance: allowance({ applies: false, remaining: 0, usedThisWeek: 4 }) })));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 1 });
        let left: number | null = null;
        act(() => { left = result.current.noteAllowanceUsed(); });
        expect(left).toBe(0);
        let allowed = true;
        act(() => { allowed = result.current.requireAccess('manualExpense', 'quick_expense'); });
        expect(allowed).toBe(false);
    });

    test('a week that rolled over while the app was open counts from the new week\'s full count', async () => {
        mockFetch.mockResolvedValue(ok(state({ serverNow: MONDAY - H, expiredAllowance: allowance({ usedThisWeek: 5, remaining: 0 }) })));
        const { result } = await mount();
        mockMono = H + 1_000;
        await act(async () => { jest.advanceTimersByTime(60_000); });
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 5 });
        let left: number | null = null;
        act(() => { left = result.current.noteAllowanceUsed(); });
        expect(left).toBe(4);
    });
});

describe('a flush that takes free expenses off the queue (A4)', () => {
    const flush = async (report: { userId?: string; inserted: number; alreadyThere?: number }) => {
        await act(async () => { reportAllowanceFlush({ userId: 'user-1', alreadyThere: 0, ...report }); });
    };

    test('each row the server took now is one access_allowance_used, with the remaining after it; then the server is read', async () => {
        // 3 left on the server, 2 of them already spoken for by rows in the queue: 1 left.
        mockCountQueued.mockResolvedValue(2);
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 1 });
        mockFetch.mockClear();
        // What the server says once it has both rows.
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 4, remaining: 1 }) })));
        mockCountQueued.mockResolvedValue(0);
        await flush({ inserted: 2 });
        expect(allowanceEvents('access_allowance_used')).toEqual([{ remaining: 1 }, { remaining: 1 }]);
        // The number on screen did not jump while the queue emptied and the cached answer caught up.
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 1 });
        await act(async () => {});
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 1, usedThisWeek: 4 });
    });

    test('a row the server already had (an earlier attempt took the slot) moves the count but is not reported again', async () => {
        mockCountQueued.mockResolvedValue(1);
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        mockFetch.mockClear();
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 3, remaining: 2 }) })));
        mockCountQueued.mockResolvedValue(0);
        await flush({ inserted: 0, alreadyThere: 1 });
        expect(allowanceEvents('access_allowance_used')).toEqual([]);
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 2 });
        await act(async () => {});
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    test('mixed: one inserted now, one already there: exactly one event', async () => {
        mockCountQueued.mockResolvedValue(2);
        mockFetch.mockResolvedValue(ok(state()));
        await mount();
        mockCountQueued.mockResolvedValue(0);
        await flush({ inserted: 1, alreadyThere: 1 });
        expect(allowanceEvents('access_allowance_used')).toHaveLength(1);
    });

    test('a report for another account is ignored', async () => {
        mockCountQueued.mockResolvedValue(1);
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        mockFetch.mockClear();
        await flush({ userId: 'someone-else', inserted: 1 });
        expect(allowanceEvents('access_allowance_used')).toEqual([]);
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 2 });
        expect(mockFetch).not.toHaveBeenCalled();
    });

    test('a flush before the first answer is owed, and reported with the count once the answer arrives', async () => {
        let resolveFetch: (v: ReturnType<typeof ok>) => void = () => {};
        mockFetch.mockReturnValue(new Promise(resolve => { resolveFetch = resolve; }));
        const { result } = await mount();
        expect(result.current.expiredAllowance).toBeNull();
        await flush({ inserted: 2 });
        expect(allowanceEvents('access_allowance_used')).toEqual([]);
        await act(async () => { resolveFetch(ok(state({ expiredAllowance: allowance({ usedThisWeek: 2, remaining: 3 }) }))); });
        expect(allowanceEvents('access_allowance_used')).toEqual([{ remaining: 3 }, { remaining: 3 }]);
        // Reported once, not again on the next answer.
        await act(async () => { await result.current.refresh(); });
        expect(allowanceEvents('access_allowance_used')).toHaveLength(2);
    });

    test('with no allowance to count (an older server) nothing is emitted and nothing breaks', async () => {
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: null })));
        const { result } = await mount();
        await flush({ inserted: 1 });
        expect(allowanceEvents('access_allowance_used')).toEqual([]);
        expect(result.current.expiredAllowance).toBeNull();
    });

    // A member whose grant is running (or who subscribed meanwhile): the allowance does not apply to them any more.
    const notOnTheAllowance = () => state({
        grant: { id: 'g1', startedAt: NOW - 86_400_000, endsAt: NOW + 13 * 86_400_000 }, entitled: true, coreEnforced: false,
        expiredAllowance: allowance({ applies: false, remaining: 0, usedThisWeek: 0 }),
    });

    test('a row sent after the member stopped being on the allowance used no slot: no event, the answer is left alone', async () => {
        mockFetch.mockResolvedValue(ok(notOnTheAllowance()));
        const { result } = await mount();
        expect(result.current.phase).toBe('active');
        await flush({ inserted: 2 });
        expect(allowanceEvents('access_allowance_used')).toEqual([]);
        expect(result.current.expiredAllowance).toMatchObject({ applies: false, remaining: 0, usedThisWeek: 0 });
    });

    test('and a row owed from before the first answer is dropped when that answer says the same', async () => {
        let resolveFetch: (v: ReturnType<typeof ok>) => void = () => {};
        mockFetch.mockReturnValue(new Promise(resolve => { resolveFetch = resolve; }));
        await mount();
        await flush({ inserted: 1 });
        await act(async () => { resolveFetch(ok(notOnTheAllowance())); });
        expect(allowanceEvents('access_allowance_used')).toEqual([]);
    });
});

describe('refreshAfterChange (A5: an Undo or a rollback delete gives the slot back)', () => {
    test('reads the server again even while a read is already under way, which began before the delete', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        mockFetch.mockClear();
        let finishFirst: (v: ReturnType<typeof ok>) => void = () => {};
        mockFetch.mockReturnValueOnce(new Promise(resolve => { finishFirst = resolve; }));
        mockFetch.mockResolvedValue(ok(state({ expiredAllowance: allowance({ usedThisWeek: 1, remaining: 4 }) })));
        // A read is under way (it will say 3 left: the slot is still taken)…
        let plain: Promise<void> = Promise.resolve();
        act(() => { plain = result.current.refresh(); });
        await act(async () => {});
        expect(mockFetch).toHaveBeenCalledTimes(1);
        // …a plain refresh just joins it (no second read), but refreshAfterChange waits for it and then asks once more.
        let joined: Promise<void> = Promise.resolve();
        act(() => { joined = result.current.refresh(); });
        expect(mockFetch).toHaveBeenCalledTimes(1);
        let after: Promise<void> = Promise.resolve();
        act(() => { after = result.current.refreshAfterChange(); });
        await act(async () => { finishFirst(ok(state())); });
        await act(async () => { await plain; await joined; await after; });
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(result.current.expiredAllowance).toMatchObject({ remaining: 4, usedThisWeek: 1 });
    });

    test('with nothing under way it is just one read', async () => {
        mockFetch.mockResolvedValue(ok(state()));
        const { result } = await mount();
        mockFetch.mockClear();
        await act(async () => { await result.current.refreshAfterChange(); });
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });
});
