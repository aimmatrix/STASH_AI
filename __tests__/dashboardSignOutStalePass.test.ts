/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// A dashboard pass that started before a sign-out must not write the old account's
// figures back after the sign-out wiped them (independent review of PR #195).
//
// clearWidgetSnapshot (called by AuthContext on SIGNED_OUT) drops widget builds already
// in flight. But hooks/useDashboardData reads the session once, at the start of a pass,
// and only checks that remembered account before writing. A pass for account A that read
// its session before the sign-out, and reaches the widget write after the wipe but before
// Home unmounts, started a brand-new build: A's figure landed on the home screen after
// the wipe and stayed there for a shared device's next user. The offline Home cache had
// the same gap (A's dashboard written back to disk after clearDashboardCache).
//
// Fix: AuthContext moves lib/signOutEpoch before it wipes anything; a pass takes the
// epoch before its session read and writes nothing the sign-out wipes once it has moved.
//
// The widget here is the REAL lib/widgetSnapshot over a fake App Group, and the offline
// cache is the REAL lib/dashboardCache over the AsyncStorage mock, so the assertions are
// about what the device keeps, not about which function was called.

jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));

/** The App Group (native UserDefaults) the widget reads. */
const mockNative = { store: new Map<string, string>() };
jest.mock('@bacons/apple-targets', () => ({
    ExtensionStorage: class {
        set(key: string, value: unknown) { mockNative.store.set(key, value as string); }
        get(key: string) { return mockNative.store.get(key) ?? null; }
        remove(key: string) { mockNative.store.delete(key); }
        static reloadWidget() {}
        static reloadControls() {}
    },
}));

// Its real import chain reaches expo-modules-core under jest (as in widgetColdLaunchInvalidation).
jest.mock('../lib/loggingStreak', () => ({ getLoggingStreak: jest.fn().mockResolvedValue(6) }));

const mockProfile = { row: {} as Record<string, unknown> };
const mockTxns = { rows: [] as { id: string; amount: number; category: string; created_at: string; currency_code?: string }[] };
/** null = signed out (no session). */
const mockSession = { userId: 'user-a' as string | null };
/** A table whose read fails (a PostgREST error). */
const mockTableErrors: Record<string, { message: string; code?: string }> = {};
/** While set, the transactions read (after the session read) waits for it. */
const mockTxnGate: { gate: Promise<void> | null } = { gate: null };

jest.mock('../lib/supabase', () => {
    const tableBuilder = (table: string) => {
        const b: any = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') {
                    return (res: any, rej: any) => Promise.resolve(mockTableErrors[table]
                        ? { data: null, error: mockTableErrors[table] }
                        : { data: [], error: null }).then(res, rej);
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
        const gate = mockTxnGate.gate;
        const b: any = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') {
                    return (res: any, rej: any) => Promise.resolve(gate)
                        .then(() => ({
                            data: mockTxns.rows.filter(r => (!q.gte || r.created_at >= q.gte) && (!q.lt || r.created_at < q.lt)),
                            error: null,
                        }))
                        .then(res, rej);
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
                getSession: jest.fn(() => Promise.resolve({
                    data: { session: mockSession.userId ? { user: { id: mockSession.userId } } : null },
                })),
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

jest.mock('../lib/offlineQueue', () => {
    // The real per-owner offline cache (lib/dashboardCache) over AsyncStorage.
    const cache = jest.requireActual('../lib/dashboardCache');
    return {
        getQueue: jest.fn(async () => []),
        getCachedDashboardData: jest.fn(cache.getCachedDashboardData),
        cacheDashboardData: jest.fn(cache.cacheDashboardData),
    };
});
jest.mock('../lib/subscriptionDetector', () => ({ getUpcomingSubscriptionTotal: jest.fn().mockResolvedValue(0) }));
jest.mock('../lib/goalReserveLoader', () => ({ loadGoalReserveInputs: jest.fn().mockResolvedValue({ goals: [], prefs: {} }) }));
jest.mock('../lib/exchangeRates', () => ({
    hydrateRateCache: jest.fn().mockResolvedValue(undefined),
    peekRates: jest.fn().mockReturnValue(null),
    getExchangeRate: jest.fn().mockResolvedValue(1),
}));
jest.mock('../lib/notificationService', () => ({
    scheduleBankTransactionNotification: jest.fn().mockResolvedValue(undefined),
    scheduleBudgetWarning: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/currencyAggregation', () => ({ useExchangeRates: () => ({ rates: null, loading: false }) }));
jest.mock('../lib/bankNetWorth', () => ({
    computeBankNetWorth: jest.fn(() => ({ liquidMajor: 0, creditDebtMajor: 0, needsFx: false, fullyConverted: true })),
}));

import { readFileSync } from 'fs';
import { join } from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useDashboardData } from '../hooks/useDashboardData';
import { clearWidgetSnapshot, refreshWidgetSnapshot, WIDGET_SNAPSHOT_KEY } from '../lib/widgetSnapshot';
import { clearDashboardCache } from '../lib/dashboardCache';
import { clearBillsUnresolvedMarkers, getBillsUnresolvedAt } from '../lib/billsUnresolvedMarker';
import { noteSignedOut } from '../lib/signOutEpoch';

const ALL_TIMERS_REAL = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'] as const;
const MONDAY = new Date(2026, 9, 19, 12, 0, 0);
const CACHE_KEY = '@stashai_dashboard_cache';

const profileRow = () => ({
    monthly_income: 2000, income_amount: 2000, currency_symbol: '£', currency_code: 'GBP', monthly_budget: 0,
    next_payday: '2026-11-01', last_income_processed_at: null, pay_day: 1, working_days_only: false,
    primary_intent: 'General', manual_wallet_balance: 200, wallet_balance: 200, pay_frequency: 'monthly', stretch_horizon_days: 30,
});

type Hook = ReturnType<typeof renderHook<ReturnType<typeof useDashboardData>, unknown>>;

const widgetRaw = () => mockNative.store.get(WIDGET_SNAPSHOT_KEY) ?? null;
const widget = () => JSON.parse(widgetRaw()!) as Record<string, any>;
const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise(r => setTimeout(r, 0)); };

/** What context/AuthContext does on SIGNED_OUT that this gap is about, in its order. */
async function signOut() {
    mockSession.userId = null;
    noteSignedOut();
    clearWidgetSnapshot();
    await clearBillsUnresolvedMarkers();
    await clearDashboardCache();
}

/** A pass for the signed-in account that has read its session and is now waiting on the transactions read. */
function holdNextPass(hook: Hook): { release: () => Promise<void> } {
    let open!: () => void;
    mockTxnGate.gate = new Promise<void>((resolve) => { open = resolve; });
    let done!: Promise<void>;
    act(() => { done = hook.result.current.refetch(); });
    return {
        release: async () => {
            mockTxnGate.gate = null;
            open();
            await act(async () => { await done; await settle(); });
        },
    };
}

async function mountSignedIn(): Promise<Hook> {
    const hook = renderHook(() => useDashboardData());
    await waitFor(() => expect(hook.result.current.loading).toBe(false), { timeout: 4000 });
    await act(settle);
    return hook;
}

beforeEach(async () => {
    jest.useFakeTimers({ now: MONDAY, doNotFake: [...ALL_TIMERS_REAL] });
    mockProfile.row = profileRow();
    mockTxns.rows = Array.from({ length: 7 }, (_, j) => ({
        id: `t${j}`, amount: -10, category: 'Food', created_at: new Date(2026, 9, 12 + j, 12).toISOString(), currency_code: 'GBP',
    }));
    mockSession.userId = 'user-a';
    mockTxnGate.gate = null;
    for (const t of Object.keys(mockTableErrors)) delete mockTableErrors[t];
    clearWidgetSnapshot(); // the widget module's own state (content debounce, last inputs) per test
    mockNative.store.clear();
    await AsyncStorage.clear();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

describe('a dashboard pass already reading when the user signs out', () => {
    it('writes neither the widget nor the offline cache after the sign-out wiped them', async () => {
        const hook = await mountSignedIn();
        // Account A's figure is on the home screen and in the offline cache.
        expect(widget().safeRemaining).toMatch(/£/);
        expect(widget().dayKey).not.toBe('unavailable');
        expect(await AsyncStorage.getItem(CACHE_KEY)).not.toBeNull();

        const pass = holdNextPass(hook);
        await act(settle); // the pass has read A's session and is waiting on its transactions
        await act(signOut);
        expect(widgetRaw()).toBeNull();
        expect(await AsyncStorage.getItem(CACHE_KEY)).toBeNull();

        // Home has not unmounted yet: the pass finishes for A.
        await pass.release();

        // Before the fix: A's figure was back on the widget, dated today, and A's whole
        // dashboard was back in the offline cache.
        expect(widgetRaw()).toBeNull();
        expect(await AsyncStorage.getItem(CACHE_KEY)).toBeNull();
        // Nor did the dropped write become the widget's "current calculation": a refresh
        // (the eye, privacy, language, the next account's access state) finds nothing to rebuild.
        await act(async () => { await refreshWidgetSnapshot(); });
        expect(widgetRaw()).toBeNull();
        hook.unmount();
    });

    it('the same account signing back in gets its widget and cache again from its next pass', async () => {
        const hook = await mountSignedIn();
        const before = widget().safeRemaining;
        const pass = holdNextPass(hook);
        await act(settle);
        await act(signOut);
        await pass.release();
        expect(widgetRaw()).toBeNull();

        mockSession.userId = 'user-a';
        await act(async () => { await hook.result.current.refetch(); await settle(); });

        expect(widget().safeRemaining).toBe(before);
        expect(widget().dayKey).not.toBe('unavailable');
        expect(await AsyncStorage.getItem(CACHE_KEY)).not.toBeNull();
        hook.unmount();
    });

    it('a pass that then finds unresolved bills does not put the marker back after the sign-out cleared it', async () => {
        const hook = await mountSignedIn();
        // A required bill table the pass cannot read (lib/commitmentInventory fails closed).
        mockTableErrors.recurring_payments = { message: 'permission denied', code: '42501' };
        const pass = holdNextPass(hook);
        await act(settle);
        await act(signOut);
        await pass.release();

        // Before the fix: "bills unresolved" was recorded again for A after the wipe.
        expect(await getBillsUnresolvedAt('user-a')).toBeNull();
        expect(widgetRaw()).toBeNull();
        hook.unmount();
    });

    it('a pass that starts after the sign-out, for the next account, writes as normal', async () => {
        const hook = await mountSignedIn();
        await act(signOut);
        expect(widgetRaw()).toBeNull();

        mockSession.userId = 'user-b';
        await act(async () => { await hook.result.current.refetch(); await settle(); });

        expect(widget().safeRemaining).toMatch(/£/);
        expect(JSON.parse((await AsyncStorage.getItem(CACHE_KEY))!).owner).toBe('user-b');
        hook.unmount();
    });
});

describe('AuthContext moves the sign-out epoch before it wipes anything', () => {
    it('SIGNED_OUT calls noteSignedOut() before clearWidgetSnapshot() and clearDashboardCache()', () => {
        const src = readFileSync(join(__dirname, '..', 'context', 'AuthContext.tsx'), 'utf8');
        const branch = src.slice(src.indexOf("if (_event === 'SIGNED_OUT') {"));
        const epoch = branch.indexOf('noteSignedOut();');
        expect(epoch).toBeGreaterThan(-1);
        expect(epoch).toBeLessThan(branch.indexOf('clearWidgetSnapshot();'));
        expect(epoch).toBeLessThan(branch.indexOf('clearDashboardCache();'));
        expect(epoch).toBeLessThan(branch.indexOf('clearBillsUnresolvedMarkers();'));
    });
});
