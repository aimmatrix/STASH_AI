/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// Weekly safe-to-spend review R2, the cached-allowance half (re-review of 75aa1feb).
//
// The commitment inventory correctly rejects a required bill it cannot read or convert
// (lib/commitmentInventory). The dashboard's failed-refresh path then restored the
// same-day offline cache — computed before that bill existed — WITHOUT heroStale and
// cleared the error: Home showed £56.10 this week / £8.01 a day, £0 reserved, as current.
//
// Fix: a pass that fails with isUnresolvedCommitmentError records "bills unresolved at T"
// (in memory + lib/billsUnresolvedMarker). Every snapshot computed at or before T — the
// restored cache, the one already on screen, whatever the 15 s guard, hard timeout or
// queue overlay later re-applies — is heroStale, which Home and the widget show as
// "Allowance unavailable" / "Open Stash". Balances and activity stay visible. Only a
// successful pass (every bill resolved) clears it.
//
// Unlike the earlier error-path tests, the offline cache here is the REAL one
// (lib/dashboardCache over the AsyncStorage mock), so a returning user's cache is restored.
// Only Date is faked in most tests (so waitFor works); the timeout tests fake every timer.

jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));

const mockProfile = { row: {} as Record<string, unknown> };
const mockTables: Record<string, unknown[]> = {};
/** A table whose read fails (a PostgREST error, not a missing table). */
const mockTableErrors: Record<string, { message: string; code?: string }> = {};
/** Tables whose read never answers (a hung request after the session is known). */
const mockHangTables = new Set<string>();
const mockTxns = { rows: [] as { id: string; amount: number; category: string; created_at: string; currency_code?: string }[] };
const mockSession = { userId: 'user-1', hang: false };

jest.mock('../lib/supabase', () => {
    const result = (table: string) => mockTableErrors[table]
        ? { data: null, error: mockTableErrors[table] }
        : { data: mockTables[table] ?? [], error: null };
    const tableBuilder = (table: string) => {
        const b: any = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') {
                    return (res: any, rej: any) => (mockHangTables.has(table)
                        ? new Promise(() => {})
                        : Promise.resolve(result(table)).then(res, rej));
                }
                if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve({ data: null, error: null });
                return () => b;
            },
        });
        return b;
    };
    const profilesBuilder = () => {
        const b: any = {
            select: () => b,
            eq: () => b,
            single: () => Promise.resolve({ data: mockProfile.row, error: null }),
            maybeSingle: () => Promise.resolve({ data: { last_credited_payday: null }, error: null }),
        };
        return b;
    };
    const txnBuilder = () => {
        const q: { gte?: string; lt?: string } = {};
        const b: any = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') {
                    return (res: any, rej: any) => Promise.resolve(mockTableErrors.transactions
                        ? { data: null, error: mockTableErrors.transactions }
                        : {
                            data: mockTxns.rows.filter(r => (!q.gte || r.created_at >= q.gte) && (!q.lt || r.created_at < q.lt)),
                            error: null,
                        }).then(res, rej);
                }
                return (...args: unknown[]) => {
                    if (prop === 'gte' && args[0] === 'created_at') q.gte = String(args[1]);
                    if (prop === 'lt' && args[0] === 'created_at') q.lt = String(args[1]);
                    return b;
                };
            },
        });
        return b;
    };
    return {
        supabase: {
            auth: {
                getSession: jest.fn(() => mockSession.hang
                    ? new Promise(() => {})
                    : Promise.resolve({ data: { session: { user: { id: mockSession.userId } } } })),
                getUser: jest.fn().mockResolvedValue({ data: { user: null } }),
            },
            from: jest.fn((table: string) =>
                table === 'profiles' ? profilesBuilder()
                    : table === 'transactions' ? txnBuilder()
                        : tableBuilder(table)),
            channel: jest.fn(() => {
                const ch: any = { on: () => ch, subscribe: () => ch };
                return ch;
            }),
            removeChannel: jest.fn(),
            functions: { invoke: jest.fn() },
        },
    };
});

const mockQueue = { rows: [] as unknown[] };
jest.mock('../lib/offlineQueue', () => {
    // The real per-owner, 4 hour, same-day cache (lib/dashboardCache) over AsyncStorage.
    const cache = jest.requireActual('../lib/dashboardCache');
    return {
        getQueue: jest.fn(async () => mockQueue.rows),
        getCachedDashboardData: jest.fn(cache.getCachedDashboardData),
        cacheDashboardData: jest.fn(cache.cacheDashboardData),
    };
});
jest.mock('../lib/subscriptionDetector', () => ({ getUpcomingSubscriptionTotal: jest.fn().mockResolvedValue(0) }));
jest.mock('../lib/goalReserveLoader', () => ({ loadGoalReserveInputs: jest.fn().mockResolvedValue({ goals: [], prefs: {} }) }));
const mockRate: { impl: () => Promise<number | null> } = { impl: async () => 1 };
jest.mock('../lib/exchangeRates', () => ({
    hydrateRateCache: jest.fn().mockResolvedValue(undefined),
    peekRates: jest.fn().mockReturnValue(null),
    getExchangeRate: jest.fn(() => mockRate.impl()),
}));
jest.mock('../lib/notificationService', () => ({
    scheduleBankTransactionNotification: jest.fn().mockResolvedValue(undefined),
    scheduleBudgetWarning: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/currencyAggregation', () => ({ useExchangeRates: () => ({ rates: null, loading: false }) }));
jest.mock('../lib/bankNetWorth', () => ({
    computeBankNetWorth: jest.fn(() => ({ liquidMajor: 0, creditDebtMajor: 0, needsFx: false, fullyConverted: true })),
}));
// lib/widgetSnapshot's import chain reaches expo-modules-core under jest. The dashboard
// calls writeWidgetSnapshot after a complete pass, and setWidgetBillsUnresolved when a pass
// finds (or clears) unresolved bills; the widget also follows the hero's "unavailable"
// through setWidgetHeroOverride. The widget side, including a cold launch over a snapshot an
// earlier session left, is covered by widgetColdLaunchInvalidation.test.ts.
jest.mock('../lib/widgetSnapshot', () => ({
    writeWidgetSnapshot: jest.fn().mockResolvedValue(undefined),
    setWidgetBillsUnresolved: jest.fn(),
}));

import { readFileSync } from 'fs';
import { join } from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { DASHBOARD_FETCH_TIMEOUT_MS, useDashboardData, type DashboardData } from '../hooks/useDashboardData';
import { setWidgetBillsUnresolved, writeWidgetSnapshot } from '../lib/widgetSnapshot';
import { getCachedDashboardData } from '../lib/offlineQueue';
import { clearDashboardCache } from '../lib/dashboardCache';
import { resolveHeroFigure } from '../lib/heroFigure';
import { OFFLINE_QUEUE_CHANGED_EVENT } from '../lib/offlineEvents';
import {
    clearBillsUnresolvedMarkers,
    getBillsUnresolvedAt,
    recordBillsUnresolved,
    snapshotPredatesBillsUnresolved,
} from '../lib/billsUnresolvedMarker';
import * as billsMarker from '../lib/billsUnresolvedMarker';
import { CommitmentInventoryIncompleteError, CommitmentSourcesReadError, isUnresolvedCommitmentError } from '../lib/commitmentInventory';

const ALL_TIMERS_REAL = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'] as const;

const MONDAY = new Date(2026, 9, 19, 12, 0, 0);
const MIN = 60_000;
const TUITION = { id: 'fx', name: 'Tuition', amount: 500, currency_code: 'USD', frequency: 'once', next_due_date: '2026-10-25', source: 'manual' };

const profileRow = (over: Record<string, unknown> = {}) => ({
    monthly_income: 2000, income_amount: 2000, currency_symbol: '£', currency_code: 'GBP', monthly_budget: 0,
    next_payday: '2026-11-01', last_income_processed_at: null, pay_day: 1, working_days_only: false,
    primary_intent: 'General', manual_wallet_balance: 200, wallet_balance: 200, pay_frequency: 'monthly', stretch_horizon_days: 30,
    ...over,
});

let txnId = 0;
const spend = (when: Date, amount: number) =>
    ({ id: `t${++txnId}`, amount: -amount, category: 'Food', created_at: when.toISOString(), currency_code: 'GBP' });

/** What Home renders for this snapshot (app/(tabs)/index.tsx: no runway, heroStale → runwayUnavailable). */
const heroFor = (data: DashboardData | null) =>
    resolveHeroFigure({ runway: null, runwayUnavailable: !!data?.heroStale, data, pagerShowsTotal: !!data?.safeToSpendPages?.length });

type Hook = ReturnType<typeof renderHook<ReturnType<typeof useDashboardData>, unknown>>;

async function mount(): Promise<Hook> {
    const hook = renderHook(() => useDashboardData());
    await waitFor(() => expect(hook.result.current.loading).toBe(false), { timeout: 4000 });
    return hook;
}

async function refetch(hook: Hook) {
    await act(async () => { await hook.result.current.refetch(); });
}

/** The reviewer's step 1: a complete load with no required bill, kept as the same-day cache. */
async function goodFirstLoad(): Promise<{ hook: Hook; good: DashboardData }> {
    const hook = await mount();
    const good = hook.result.current.data!;
    expect(good).not.toBeNull();
    expect(good.heroStale).toBeUndefined();
    expect(good.weekly?.left).toBeCloseTo(56.1, 2);
    expect(good.dailyAllowance).toBeCloseTo(8.01, 2);
    expect(good.upcomingBillsReserve ?? 0).toBe(0);
    expect(heroFor(good).source).toBe('budget');
    // The successful payload is the cache a returning user gets back.
    await waitFor(async () => expect(await AsyncStorage.getItem('@stashai_dashboard_cache')).not.toBeNull());
    return { hook, good };
}

/** The reviewer's steps 2–3: a standalone USD 500 tuition payment due 25 October, no usable rate. */
function addUnconvertibleTuition(impl: () => Promise<number | null> = async () => null) {
    mockTables.recurring_payments = [TUITION];
    mockRate.impl = impl;
}

/** The figure is withheld everywhere it would be presented as current; the rest stays. */
function expectAllowanceUnavailable(data: DashboardData | null, good: DashboardData) {
    expect(data).not.toBeNull();
    expect(data!.heroStale).toBe(true);
    // Home: "Allowance unavailable / Pull down to retry", no pager, and the widget
    // override is { unavailable: true } ("Open Stash") — all from this one source.
    expect(heroFor(data).source).toBe('unavailable');
    expect(heroFor(data).safeToSpend).toBe(0);
    // Non-budget content is still the cached dashboard, not blanked.
    expect(data!.walletBalance).toBe(good.walletBalance);
    expect(data!.recentTransactions?.length).toBe(good.recentTransactions?.length);
}

const NULL_RATE: [string, () => Promise<number | null>] = ['returns null', async () => null];
const REJECTED_RATE: [string, () => Promise<number | null>] = ['rejects', async () => { throw new Error('rates offline'); }];

beforeEach(async () => {
    jest.useFakeTimers({ now: MONDAY, doNotFake: [...ALL_TIMERS_REAL] });
    for (const t of Object.keys(mockTables)) delete mockTables[t];
    for (const t of Object.keys(mockTableErrors)) delete mockTableErrors[t];
    mockHangTables.clear();
    mockProfile.row = profileRow();
    // £200 cash; £10 a day, Monday 12 to Sunday 18 October.
    mockTxns.rows = Array.from({ length: 7 }, (_, j) => spend(new Date(2026, 9, 12 + j, 12), 10));
    mockRate.impl = async () => 1;
    mockSession.userId = 'user-1';
    mockSession.hang = false;
    mockQueue.rows = [];
    (writeWidgetSnapshot as jest.Mock).mockClear();
    (setWidgetBillsUnresolved as jest.Mock).mockClear();
    await clearDashboardCache();
    await clearBillsUnresolvedMarkers();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

describe('R2 cache: an unconvertible required bill never leaves an older allowance looking current', () => {
    it.each([NULL_RATE, REJECTED_RATE])('initial load with a same-day cache when the rate lookup %s (the reported case)', async (_l, impl) => {
        const first = await goodFirstLoad();
        first.hook.unmount();

        addUnconvertibleTuition(impl);
        (writeWidgetSnapshot as jest.Mock).mockClear();
        const relaunch = await mount();
        const state = relaunch.result.current;

        // Before the fix: the same £56.10 / £8.01 cached figure, heroStale absent, error null.
        expectAllowanceUnavailable(state.data, first.good);
        expect(state.data!.weekly?.left).toBeCloseTo(56.1, 2); // the restored payload, now withheld
        expect(state.error).toBeNull(); // the hero itself carries "unavailable"; nothing unqualified shows
        expect(writeWidgetSnapshot).not.toHaveBeenCalled();
        expect(await getBillsUnresolvedAt('user-1')).not.toBeNull();
        // The widget is withheld by the dashboard itself, not only through Home's override.
        expect(setWidgetBillsUnresolved).toHaveBeenCalledWith('user-1', true);
    });

    it.each([NULL_RATE, REJECTED_RATE])('successful load, then the bill is added and Home refreshes (rate %s)', async (_l, impl) => {
        const { hook, good } = await goodFirstLoad();
        addUnconvertibleTuition(impl);
        (writeWidgetSnapshot as jest.Mock).mockClear();

        await refetch(hook);

        expectAllowanceUnavailable(hook.result.current.data, good);
        expect(writeWidgetSnapshot).not.toHaveBeenCalled();
    });

    it('existing in-memory data with no persisted cache: the snapshot on screen is withheld and the error stays', async () => {
        const { hook, good } = await goodFirstLoad();
        await clearDashboardCache();
        addUnconvertibleTuition();

        await refetch(hook);

        await waitFor(() => expect(hook.result.current.data?.heroStale).toBe(true));
        expectAllowanceUnavailable(hook.result.current.data, good);
        expect(hook.result.current.error).toMatch(/Unable to load your data/);
        expect(writeWidgetSnapshot).toHaveBeenCalledTimes(1); // the first, complete load only
    });

    it('first ever load with no cache at all: no figure, the error shows (unchanged)', async () => {
        addUnconvertibleTuition();
        const state = (await mount()).result.current;
        expect(state.data).toBeNull();
        expect(state.error).toMatch(/Unable to load your data/);
        expect(writeWidgetSnapshot).not.toHaveBeenCalled();
        // Home shows no hero to withhold here (no data), yet a same-day widget figure from an
        // earlier session would still predate the bill: the dashboard withholds it directly.
        expect(setWidgetBillsUnresolved).toHaveBeenCalledWith('user-1', true);
        expect(setWidgetBillsUnresolved).not.toHaveBeenCalledWith('user-1', false);
    });
});

describe('R2 cache: a required bill table that cannot be read', () => {
    // (pots are not listed: the dashboard's own pots read for balances fails first, as an
    // ordinary failure. Pot money is savings, not a bill; with it unread the inventory would
    // only over-reserve.)
    it.each(['recurring_payments', 'obligations', 'planned_cashflows', 'subscriptions'])(
        'a failed %s read restores the cache with the allowance withheld',
        async (table) => {
            const { hook, good } = await goodFirstLoad();
            mockTableErrors[table] = { message: 'permission denied', code: '42501' };
            (writeWidgetSnapshot as jest.Mock).mockClear();

            await refetch(hook);

            expectAllowanceUnavailable(hook.result.current.data, good);
            expect(writeWidgetSnapshot).not.toHaveBeenCalled();
        },
    );

    it('a missing bill table is still an empty table, not a failure', async () => {
        const { hook } = await goodFirstLoad();
        mockTableErrors.obligations = { message: 'relation "obligations" does not exist', code: '42P01' };
        await refetch(hook);
        expect(hook.result.current.data?.heroStale).toBeUndefined();
        expect(hook.result.current.error).toBeNull();
    });

    it('a failure that is not about bills (the transactions read) keeps the same-day cache current, as before', async () => {
        const { hook } = await goodFirstLoad();
        mockTableErrors.transactions = { message: 'Network request failed' };
        await refetch(hook);
        expect(hook.result.current.data?.heroStale).toBeUndefined();
        expect(heroFor(hook.result.current.data).source).toBe('budget');
        expect(await getBillsUnresolvedAt('user-1')).toBeNull();
        // An ordinary failure with no unresolved-bills marker leaves the widget alone.
        expect(setWidgetBillsUnresolved).not.toHaveBeenCalledWith('user-1', true);
    });
});

describe('R2 cache: recovery', () => {
    it('once a valid rate is available the bill is reserved and the normal allowance returns', async () => {
        const { hook, good } = await goodFirstLoad();
        addUnconvertibleTuition();
        await refetch(hook);
        expectAllowanceUnavailable(hook.result.current.data, good);
        expect(setWidgetBillsUnresolved).toHaveBeenLastCalledWith('user-1', true);
        (writeWidgetSnapshot as jest.Mock).mockClear();
        (setWidgetBillsUnresolved as jest.Mock).mockClear();

        jest.setSystemTime(MONDAY.getTime() + MIN);
        mockRate.impl = async () => 0.8; // $500 → £400
        await refetch(hook);

        const recovered = hook.result.current.data!;
        expect(recovered.heroStale).toBeUndefined();
        expect(hook.result.current.error).toBeNull();
        expect(recovered.upcomingBillsReserve).toBeCloseTo(400, 6);
        expect(recovered.allowanceDetail?.breakdown?.bills).toEqual([{ name: 'Tuition', amount: 400, due: '2026-10-25' }]);
        // £200 cash cannot cover £400 of tuition: nothing is offered as spendable.
        expect(recovered.dailyAllowance).toBe(0);
        expect(recovered.weekly?.left ?? 0).toBeLessThanOrEqual(0);
        expect(heroFor(recovered).source).toBe('budget');
        expect(writeWidgetSnapshot).toHaveBeenCalledTimes(1); // the complete figure reaches the widget
        expect(await getBillsUnresolvedAt('user-1')).toBeNull();
        // …and the widget's unresolved-bills hold is released, after that write was started.
        const widgetOrder = (setWidgetBillsUnresolved as jest.Mock).mock.invocationCallOrder;
        const clearIdx = (setWidgetBillsUnresolved as jest.Mock).mock.calls.findIndex(c => c[0] === 'user-1' && c[1] === false);
        expect(clearIdx).toBeGreaterThanOrEqual(0);
        expect(widgetOrder[clearIdx]).toBeGreaterThan((writeWidgetSnapshot as jest.Mock).mock.invocationCallOrder[0]);
    });

    it('after recovery a later ordinary failure restores the NEW cache as current, not withheld', async () => {
        const { hook } = await goodFirstLoad();
        addUnconvertibleTuition();
        await refetch(hook);
        expect(hook.result.current.data?.heroStale).toBe(true);

        jest.setSystemTime(MONDAY.getTime() + MIN);
        mockRate.impl = async () => 0.8;
        await refetch(hook);
        expect(hook.result.current.data?.heroStale).toBeUndefined();

        jest.setSystemTime(MONDAY.getTime() + 2 * MIN);
        mockTableErrors.transactions = { message: 'Network request failed' };
        await refetch(hook);
        expect(hook.result.current.data?.heroStale).toBeUndefined();
        expect(hook.result.current.data?.upcomingBillsReserve).toBeCloseTo(400, 6);
    });

    it('a relaunch that is then offline still withholds the pre-bill cache (the marker persists)', async () => {
        const first = await goodFirstLoad();
        addUnconvertibleTuition();
        await refetch(first.hook);
        first.hook.unmount();

        // New JS session: the in-memory flag is gone, the network now fails generically.
        mockTableErrors.transactions = { message: 'Network request failed' };
        (setWidgetBillsUnresolved as jest.Mock).mockClear();
        const relaunch = await mount();
        expectAllowanceUnavailable(relaunch.result.current.data, first.good);
        // The persisted marker withholds the widget in the new session too.
        expect(setWidgetBillsUnresolved).toHaveBeenCalledWith('user-1', true);
    });
});

describe('R2 cache: later fallback paths cannot drop the unavailable state', () => {
    it('a queued offline expense re-applied over the withheld snapshot keeps it withheld', async () => {
        const { hook, good } = await goodFirstLoad();
        addUnconvertibleTuition();
        await refetch(hook);
        expectAllowanceUnavailable(hook.result.current.data, good);

        mockQueue.rows = [{
            localId: 'local-1', user_id: 'user-1', amount: -4, merchant: 'Cafe', category: 'Food',
            created_at: MONDAY.toISOString(), queued_at: MONDAY.toISOString(),
        }];
        await act(async () => { DeviceEventEmitter.emit(OFFLINE_QUEUE_CHANGED_EVENT); });

        await waitFor(() => expect(hook.result.current.data?.recentTransactions?.[0]?.id).toBe('local-1'));
        expect(hook.result.current.data?.heroStale).toBe(true);
        expect(heroFor(hook.result.current.data).source).toBe('unavailable');
    });

    describe('with every timer faked', () => {
        beforeEach(() => {
            jest.useFakeTimers({ now: MONDAY });
        });

        async function withheldThenHang() {
            const hook = renderHook(() => useDashboardData());
            await waitFor(() => expect(hook.result.current.data).not.toBeNull());
            const good = hook.result.current.data!;
            expect(good.heroStale).toBeUndefined();
            await waitFor(async () => expect(await AsyncStorage.getItem('@stashai_dashboard_cache')).not.toBeNull());
            addUnconvertibleTuition();
            await act(async () => { await hook.result.current.refetch(); });
            await waitFor(() => expect(hook.result.current.data?.heroStale).toBe(true));
            // The next refetch hangs (dead network).
            mockSession.hang = true;
            await act(async () => { void hook.result.current.refetch(); });
            return { hook, good };
        }

        it('the 15 s guard restores the (pre-bill) cache again: still withheld', async () => {
            const { hook, good } = await withheldThenHang();
            const cacheReads = jest.mocked(getCachedDashboardData).mock.calls.length;
            await act(async () => { jest.advanceTimersByTime(15_000 + 50); });
            // The guard really did go back to the cache...
            await waitFor(() => expect(jest.mocked(getCachedDashboardData).mock.calls.length).toBe(cacheReads + 1));
            await act(async () => { await Promise.resolve(); });
            // ...and the snapshot it restored is still withheld.
            expectAllowanceUnavailable(hook.result.current.data, good);
            expect(hook.result.current.data!.weekly?.left).toBeCloseTo(56.1, 2);
            expect(hook.result.current.error).toBeNull();
        });

        it('the hard timeout keeps the snapshot withheld, and the next complete pass recovers', async () => {
            const { hook, good } = await withheldThenHang();
            await act(async () => { jest.advanceTimersByTime(DASHBOARD_FETCH_TIMEOUT_MS + 100); });
            await act(async () => { await Promise.resolve(); });
            expectAllowanceUnavailable(hook.result.current.data, good);

            // The abandoned pass freed the single-flight lock: a pull now runs, with a rate.
            mockSession.hang = false;
            mockRate.impl = async () => 0.8;
            jest.setSystemTime(MONDAY.getTime() + MIN);
            await act(async () => { await hook.result.current.refetch(); });
            await waitFor(() => expect(hook.result.current.data?.heroStale).toBeUndefined());
            expect(hook.result.current.data?.upcomingBillsReserve).toBeCloseTo(400, 6);
        });

        it('a relaunch whose first pass hangs shows no figure at all (nothing to restore it for)', async () => {
            const first = renderHook(() => useDashboardData());
            await waitFor(() => expect(first.result.current.data).not.toBeNull());
            await waitFor(async () => expect(await AsyncStorage.getItem('@stashai_dashboard_cache')).not.toBeNull());
            addUnconvertibleTuition();
            await act(async () => { await first.result.current.refetch(); });
            await waitFor(() => expect(first.result.current.data?.heroStale).toBe(true));
            first.unmount();

            mockSession.hang = true;
            const hook = renderHook(() => useDashboardData());
            await act(async () => { jest.advanceTimersByTime(15_000 + 50); });
            await waitFor(() => expect(hook.result.current.loading).toBe(false));
            expect(hook.result.current.data).toBeNull();
            expect(hook.result.current.error).toMatch(/taking too long/);
        });

        it('a relaunch whose pass hangs after the session read: no figure, and the widget is withheld too', async () => {
            const first = renderHook(() => useDashboardData());
            await waitFor(() => expect(first.result.current.data).not.toBeNull());
            addUnconvertibleTuition();
            await act(async () => { await first.result.current.refetch(); });
            await waitFor(() => expect(first.result.current.data?.heroStale).toBe(true));
            first.unmount();
            await clearDashboardCache(); // older than the 4 h cache: nothing to restore

            // The session is known; the bill read never answers. Home has no hero to withhold.
            mockHangTables.add('recurring_payments');
            (setWidgetBillsUnresolved as jest.Mock).mockClear();
            const hook = renderHook(() => useDashboardData());
            await act(async () => { jest.advanceTimersByTime(15_000 + 50); });
            await waitFor(() => expect(hook.result.current.loading).toBe(false));
            expect(hook.result.current.data).toBeNull();
            // The persisted marker still says the widget's same-day figure predates the bill.
            await waitFor(() => expect(setWidgetBillsUnresolved).toHaveBeenCalledWith('user-1', true));
        });

        it('a hung pass\'s late marker read cannot re-withhold the widget after a newer complete pass released it', async () => {
            const first = renderHook(() => useDashboardData());
            await waitFor(() => expect(first.result.current.data).not.toBeNull());
            addUnconvertibleTuition();
            await act(async () => { await first.result.current.refetch(); });
            await waitFor(() => expect(first.result.current.data?.heroStale).toBe(true));
            first.unmount();
            await clearDashboardCache();

            // The timeout paths' persisted-marker reads answer late: each read happens now (the
            // marker is still set) but its answer is held until after recovery.
            const realRead = billsMarker.getBillsUnresolvedAt;
            const heldReads: (() => void)[] = [];
            let holding = true;
            jest.spyOn(billsMarker, 'getBillsUnresolvedAt').mockImplementation((uid) => {
                const read = realRead(uid);
                return holding ? new Promise((resolve) => { heldReads.push(() => { void read.then(resolve); }); }) : read;
            });

            mockHangTables.add('recurring_payments');
            const hook = renderHook(() => useDashboardData());
            await act(async () => { jest.advanceTimersByTime(15_000 + 50); });
            await act(async () => { jest.advanceTimersByTime(DASHBOARD_FETCH_TIMEOUT_MS); });
            await waitFor(() => expect(heldReads.length).toBeGreaterThan(0));

            // The lock is free: a pass with a usable rate completes and releases the widget.
            holding = false;
            mockHangTables.clear();
            mockRate.impl = async () => 0.8;
            jest.setSystemTime(MONDAY.getTime() + MIN);
            await act(async () => { await hook.result.current.refetch(); });
            await waitFor(() => expect(hook.result.current.data).not.toBeNull());
            expect(hook.result.current.data!.heroStale).toBeUndefined();
            expect(setWidgetBillsUnresolved).toHaveBeenLastCalledWith('user-1', false);
            (setWidgetBillsUnresolved as jest.Mock).mockClear();

            // The abandoned pass's reads finish now. Before: setWidgetBillsUnresolved('user-1', true).
            await act(async () => {
                heldReads.splice(0).forEach(release => release());
                for (let i = 0; i < 10; i += 1) await Promise.resolve();
            });
            expect(setWidgetBillsUnresolved).not.toHaveBeenCalledWith('user-1', true);
        });

        it('a failed pass abandoned mid-catch cannot re-withhold the widget after a newer complete pass', async () => {
            const first = renderHook(() => useDashboardData());
            await waitFor(() => expect(first.result.current.data).not.toBeNull());
            addUnconvertibleTuition();
            await act(async () => { await first.result.current.refetch(); });
            await waitFor(() => expect(first.result.current.data?.heroStale).toBe(true));
            first.unmount();
            await clearDashboardCache();

            const realRead = billsMarker.getBillsUnresolvedAt;
            const heldReads: (() => void)[] = [];
            let holding = true;
            jest.spyOn(billsMarker, 'getBillsUnresolvedAt').mockImplementation((uid) => {
                const read = realRead(uid);
                return holding ? new Promise((resolve) => { heldReads.push(() => { void read.then(resolve); }); }) : read;
            });

            // An ordinary failure: the catch reads the persisted marker, and that read is slow,
            // long enough for the hard timeout to abandon the pass.
            mockTableErrors.transactions = { message: 'Network request failed' };
            const hook = renderHook(() => useDashboardData());
            await waitFor(() => expect(heldReads.length).toBeGreaterThan(0));
            await act(async () => { jest.advanceTimersByTime(DASHBOARD_FETCH_TIMEOUT_MS + 100); });

            holding = false;
            delete mockTableErrors.transactions;
            mockRate.impl = async () => 0.8;
            jest.setSystemTime(MONDAY.getTime() + MIN);
            await act(async () => { await hook.result.current.refetch(); });
            await waitFor(() => expect(hook.result.current.data).not.toBeNull());
            expect(hook.result.current.data!.heroStale).toBeUndefined();
            expect(setWidgetBillsUnresolved).toHaveBeenLastCalledWith('user-1', false);
            (setWidgetBillsUnresolved as jest.Mock).mockClear();

            await act(async () => {
                heldReads.splice(0).forEach(release => release());
                for (let i = 0; i < 10; i += 1) await Promise.resolve();
            });
            expect(setWidgetBillsUnresolved).not.toHaveBeenCalledWith('user-1', true);
        });
    });
});

describe('R2 cache: account isolation', () => {
    it('one account\'s unresolved bills never withhold another account\'s allowance', async () => {
        const a = await goodFirstLoad();
        addUnconvertibleTuition();
        await refetch(a.hook);
        expect(a.hook.result.current.data?.heroStale).toBe(true);
        a.hook.unmount();

        // user-2 on the same phone: no bills, a complete load of their own.
        mockSession.userId = 'user-2';
        delete mockTables.recurring_payments;
        const b = await mount();
        expect(b.result.current.data?.heroStale).toBeUndefined();
        expect(heroFor(b.result.current.data).source).toBe('budget');

        // Their later ordinary failure restores their own cache, current.
        jest.setSystemTime(MONDAY.getTime() + MIN);
        mockTableErrors.transactions = { message: 'Network request failed' };
        await refetch(b);
        expect(b.result.current.data?.heroStale).toBeUndefined();
        expect(await getBillsUnresolvedAt('user-2')).toBeNull();
        expect(await getBillsUnresolvedAt('user-1')).not.toBeNull();
    });

    it('the previous account\'s cache is never restored for the next one, even withheld', async () => {
        const a = await goodFirstLoad();
        a.hook.unmount();
        mockSession.userId = 'user-2';
        addUnconvertibleTuition();
        const state = (await mount()).result.current;
        expect(state.data).toBeNull();
        expect(state.error).toMatch(/Unable to load your data/);
    });
});

describe('lib/billsUnresolvedMarker + the error classifier', () => {
    it('a snapshot computed at or before the failure predates it; a later one does not', () => {
        expect(snapshotPredatesBillsUnresolved(1000, null)).toBe(false);
        expect(snapshotPredatesBillsUnresolved(999, 1000)).toBe(true);
        expect(snapshotPredatesBillsUnresolved(1000, 1000)).toBe(true);
        expect(snapshotPredatesBillsUnresolved(1001, 1000)).toBe(false);
        expect(snapshotPredatesBillsUnresolved(undefined, 1000)).toBe(true); // cached before computedAt existed
    });

    it('per user, and SIGNED_OUT clearing removes only these markers', async () => {
        await recordBillsUnresolved('a', 10);
        await recordBillsUnresolved('b', 20);
        await AsyncStorage.setItem('unrelated', 'keep');
        expect(await getBillsUnresolvedAt('a')).toBe(10);
        expect(await getBillsUnresolvedAt('b')).toBe(20);
        expect(await getBillsUnresolvedAt(null)).toBeNull();
        await clearBillsUnresolvedMarkers();
        expect(await getBillsUnresolvedAt('a')).toBeNull();
        expect(await getBillsUnresolvedAt('b')).toBeNull();
        expect(await AsyncStorage.getItem('unrelated')).toBe('keep');
    });

    it('only unreadable or unconvertible bills count as unresolved', () => {
        expect(isUnresolvedCommitmentError(new CommitmentInventoryIncompleteError(['fx']))).toBe(true);
        expect(isUnresolvedCommitmentError(new CommitmentSourcesReadError('obligations', 'denied'))).toBe(true);
        expect(isUnresolvedCommitmentError(new Error('Network request failed'))).toBe(false);
        expect(isUnresolvedCommitmentError({ message: 'x' })).toBe(false);
    });

    it('context/AuthContext clears the markers on sign-out', () => {
        const src = readFileSync(join(__dirname, '../context/AuthContext.tsx'), 'utf8');
        expect(src).toContain('void clearBillsUnresolvedMarkers();');
    });
});
