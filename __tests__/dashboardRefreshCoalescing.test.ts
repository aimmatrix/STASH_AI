/**
 * __tests__/dashboardRefreshCoalescing.test.ts
 *
 * Regression cover for the recurring "dashboard freezes after pull-to-refresh"
 * bug (fix/dashboard-refresh-freeze).
 *
 * Root cause: every refetch caller — the pull-to-refresh handler, the realtime
 * `transactions`/`bank_accounts` listener, focus, currency-conversion and the
 * offline-flush invalidation — ran its OWN concurrent fetch, and every one of
 * them drove the single `refreshing` boolean that backs the native
 * UIRefreshControl. Measured on device: 8 pull-to-refreshes produced 20
 * overlapping fetches, 24 realtime wakeups, 15 simultaneous in-flight
 * operations and 18 `refreshing` true/false transitions. Begin/end-refreshing
 * that many times while the ScrollView's contentInset is still animating wedges
 * the inset, which the user experiences as a frozen dashboard.
 *
 * These tests pin the three invariants the fix establishes:
 *   1. Overlapping refetches COALESCE — one underlying pass, not N.
 *   2. A user refresh raises `refreshing` exactly once and lowers it exactly
 *      once, when the whole coalesced chain drains — never mid-chain.
 *   3. A hung fetch (supabase-js RPCs carry no timeout) is ABANDONED at
 *      DASHBOARD_FETCH_TIMEOUT_MS so it can never hold the single-flight lock
 *      or the spinner forever.
 *
 * `supabase.auth.getSession` is the first await inside a pass, so holding it
 * open is enough to hold a whole pass open — no need to mock the entire query
 * batch. Call counts on it are therefore an exact proxy for "passes started".
 */

// ── Module mocks (nearest context/lib, per the project's jest conventions) ──

// utils/payCycle -> utils/paydayLogic -> expo-calendar -> expo-modules-core,
// which explodes at load under jest (known project gotcha). Stub the native
// leaf so the real pay-cycle math still runs.
jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));

const mockGetSession = jest.fn();

jest.mock('../lib/supabase', () => {
    // Chainable query-builder stub: every method returns the builder, and the
    // builder is awaitable, so any `.from().select().eq()...` shape resolves.
    const builder: any = new Proxy(
        {},
        {
            get(_t, prop) {
                if (prop === 'then') {
                    return (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
                }
                return () => builder;
            },
        },
    );
    return {
        supabase: {
            auth: {
                getSession: (...args: unknown[]) => mockGetSession(...args),
                getUser: jest.fn().mockResolvedValue({ data: { user: null } }),
            },
            from: jest.fn(() => builder),
            channel: jest.fn(() => {
                const ch: any = { on: () => ch, subscribe: () => ch };
                return ch;
            }),
            removeChannel: jest.fn(),
            functions: { invoke: jest.fn() },
        },
    };
});

jest.mock('../lib/offlineQueue', () => ({
    getQueue: jest.fn().mockResolvedValue([]),
    getCachedDashboardData: jest.fn().mockResolvedValue(null),
    cacheDashboardData: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/subscriptionDetector', () => ({
    getUpcomingSubscriptionTotal: jest.fn().mockResolvedValue(0),
}));

jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn().mockResolvedValue({ goals: [], prefs: {} }),
}));

jest.mock('../lib/exchangeRates', () => ({
    hydrateRateCache: jest.fn().mockResolvedValue(undefined),
    peekRates: jest.fn().mockReturnValue(null),
    getExchangeRate: jest.fn().mockResolvedValue(1),
}));

jest.mock('../lib/notificationService', () => ({
    scheduleBankTransactionNotification: jest.fn().mockResolvedValue(undefined),
    scheduleBudgetWarning: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/currencyAggregation', () => ({
    useExchangeRates: () => ({ rates: null, loading: false }),
}));

// Stubbed so the net-worth path never reaches currencyAggregation's real
// bucketByCurrency (requireActual-ing that module pulls expo-linking in via
// lib/banking/trueLayer and blows up under jest). FX correctness is covered by
// __tests__/dashboardNetWorth.test.ts; this suite is only about refetch
// scheduling.
jest.mock('../lib/bankNetWorth', () => ({
    computeBankNetWorth: jest.fn(() => ({
        liquidMajor: 0,
        creditDebtMajor: 0,
        needsFx: false,
        fullyConverted: true,
    })),
}));

// The widget snapshot is a fire-and-forget side effect of a completed pass and
// has no bearing on refetch scheduling, but its import chain
// (lib/widgetSnapshot -> lib/loggingStreak -> lib/analytics -> lib/posthog ->
// expo-constants) reaches expo-modules-core, which explodes at load under jest.
// Stub the nearest lib; lib/widgetSnapshot's own behaviour is covered by
// __tests__/widgetSnapshot.test.ts.
jest.mock('../lib/widgetSnapshot', () => ({
    writeWidgetSnapshot: jest.fn().mockResolvedValue(undefined),
    setWidgetBillsUnresolved: jest.fn(),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, DeviceEventEmitter } from 'react-native';
import { getCachedDashboardData } from '../lib/offlineQueue';
import { supabase } from '../lib/supabase';
import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import {
    DASHBOARD_FETCH_TIMEOUT_MS,
    DASHBOARD_FRESHNESS_MS,
    MIDNIGHT_REFETCH_SLACK_MS,
    isDashboardFresh,
    useDashboardData,
} from '../hooks/useDashboardData';

/** A promise plus its resolver, so a test can hold a pass open deliberately. */
function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((res) => {
        resolve = res;
    });
    return { promise, resolve };
}

const SESSION = { data: { session: { user: { id: 'user-1' } } } };
/** The realtime channel reads the session once per mount to learn the user id. */
const REALTIME_SESSION_READS = 1;

beforeEach(() => {
    jest.clearAllMocks();
    mockGetSession.mockResolvedValue(SESSION);
    jest.mocked(getCachedDashboardData).mockResolvedValue(null);
});

afterEach(() => {
    jest.useRealTimers();
});

describe('dashboard refetch coalescing', () => {
    it('collapses overlapping refetches into a single underlying pass', async () => {
        // Hold the mount pass open so the refetches below land mid-flight —
        // exactly the situation a bank sync + realtime burst creates.
        const gate = deferred<typeof SESSION>();
        mockGetSession.mockReturnValueOnce(gate.promise);

        const { result } = renderHook(() => useDashboardData());

        // The mount pass is in flight. Fire the storm.
        await act(async () => {
            void result.current.refetch();
            void result.current.refetch();
            void result.current.refetch();
            void result.current.refetchIfStale();
        });

        // Still exactly ONE pass started — every caller joined the in-flight one.
        // (Plus the realtime subscription's one session read at mount.)
        expect(mockGetSession).toHaveBeenCalledTimes(1 + REALTIME_SESSION_READS);

        await act(async () => {
            gate.resolve(SESSION);
            await Promise.resolve();
        });

        // The forced callers queue ONE coalesced follow-up pass, not one each.
        await waitFor(() => expect(mockGetSession.mock.calls.length).toBeGreaterThan(1 + REALTIME_SESSION_READS));
        expect(mockGetSession.mock.calls.length).toBeLessThanOrEqual(2 + REALTIME_SESSION_READS);
    });

    it('raises and lowers `refreshing` exactly once across a coalesced chain', async () => {
        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(result.current.loading).toBe(false));

        const gate = deferred<typeof SESSION>();
        mockGetSession.mockReturnValueOnce(gate.promise);

        await act(async () => {
            void result.current.refetch();
        });
        expect(result.current.refreshing).toBe(true);

        // Forced background wakeups landing MID-refresh (what a bank sync's
        // realtime inserts do) must not touch the spinner the user's gesture
        // owns. Emitting the invalidate event exercises the real code path —
        // refetchIfStale would early-return on the freshness guard here.
        await act(async () => {
            DeviceEventEmitter.emit(DASHBOARD_INVALIDATE_EVENT);
            DeviceEventEmitter.emit(DASHBOARD_INVALIDATE_EVENT);
            await Promise.resolve();
        });
        expect(result.current.refreshing).toBe(true);

        await act(async () => {
            gate.resolve(SESSION);
            await Promise.resolve();
        });

        await waitFor(() => expect(result.current.refreshing).toBe(false));
    });

    it('does not let a background refetch raise the pull-to-refresh spinner', async () => {
        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(result.current.loading).toBe(false));

        const gate = deferred<typeof SESSION>();
        mockGetSession.mockReturnValueOnce(gate.promise);

        // A realtime/offline-flush-driven pass is silent: the native
        // RefreshControl must never be begun by it. Driving it from here is what
        // thrashed the contentInset.
        await act(async () => {
            DeviceEventEmitter.emit(DASHBOARD_INVALIDATE_EVENT);
            await Promise.resolve();
        });
        expect(result.current.refreshing).toBe(false);

        await act(async () => {
            gate.resolve(SESSION);
            await Promise.resolve();
        });
        expect(result.current.refreshing).toBe(false);
    });

    it('abandons a hung fetch at the timeout so the lock and spinner release', async () => {
        jest.useFakeTimers();

        // Never resolves — models a hung supabase RPC (they carry no timeout).
        mockGetSession.mockReturnValueOnce(new Promise(() => {}));

        const { result } = renderHook(() => useDashboardData());

        await act(async () => {
            void result.current.refetch();
        });
        expect(result.current.refreshing).toBe(true);

        await act(async () => {
            jest.advanceTimersByTime(DASHBOARD_FETCH_TIMEOUT_MS + 100);
            await Promise.resolve();
            await Promise.resolve();
        });

        // Spinner released rather than spinning forever...
        await waitFor(() => expect(result.current.refreshing).toBe(false));

        // ...and the single-flight lock is free, so a later pull still works.
        const before = mockGetSession.mock.calls.length;
        await act(async () => {
            void result.current.refetch();
            await Promise.resolve();
        });
        expect(mockGetSession.mock.calls.length).toBeGreaterThan(before);
    });
});


describe('dashboard timeout recovery', () => {
    it('clears initial loading even when both session and cache never respond', async () => {
        jest.useFakeTimers();
        mockGetSession.mockReturnValueOnce(new Promise(() => {}));
        jest.mocked(getCachedDashboardData).mockReturnValue(new Promise(() => {}));
        const { result, unmount } = renderHook(() => useDashboardData());
        await act(async () => { jest.advanceTimersByTime(DASHBOARD_FETCH_TIMEOUT_MS + 1); });
        expect(result.current.loading).toBe(false);
        expect(result.current.error).toMatch(/taking too long/);
        unmount();
    });

    it('ignores a session that arrives after its pass timed out', async () => {
        jest.useFakeTimers();
        const gate = deferred<typeof SESSION>();
        mockGetSession.mockReturnValueOnce(gate.promise);
        const { unmount } = renderHook(() => useDashboardData());
        await act(async () => { jest.advanceTimersByTime(DASHBOARD_FETCH_TIMEOUT_MS + 1); });
        const before = jest.mocked(supabase.from).mock.calls.length;
        await act(async () => { gate.resolve(SESSION); });
        expect(supabase.from).toHaveBeenCalledTimes(before);
        unmount();
    });
});

// 2026-09-24: the Siri action screen mounts useDashboardData over the home tab.
// Both asked for the topic 'dashboard-transactions', supabase.channel() handed
// them the same channel, and the Siri screen's unmount removed it, so the home
// safe-to-spend ring stopped reacting to new transactions for the session.
describe('dashboard realtime channel', () => {
    it('gives each mounted instance its own channel, so the Siri screen closing leaves the home one open', async () => {
        // Model realtime-js: channel(topic) hands back the open channel for a
        // topic it already has, and removeChannel closes it for everyone.
        const open = new Map<string, any>();
        jest.mocked(supabase.channel).mockImplementation(((topic: string) => {
            const existing = open.get(topic);
            if (existing) return existing;
            const ch: any = { topic, on: () => ch, subscribe: () => ch };
            open.set(topic, ch);
            return ch;
        }) as any);
        jest.mocked(supabase.removeChannel).mockImplementation(((ch: any) => {
            open.delete(ch.topic);
            return Promise.resolve('ok');
        }) as any);

        const home = renderHook(() => useDashboardData());
        await waitFor(() => expect(open.size).toBe(1));
        const [homeTopic] = [...open.keys()];

        const siri = renderHook(() => useDashboardData());
        await waitFor(() => expect(supabase.channel).toHaveBeenCalledTimes(2));
        siri.unmount();

        expect(homeTopic.startsWith('dashboard-transactions')).toBe(true);
        expect(open.has(homeTopic)).toBe(true);
        home.unmount();
        expect(open.size).toBe(0);
    });

    it('subscribes from the local session, not a network user lookup', async () => {
        renderHook(() => useDashboardData());
        await waitFor(() => expect(supabase.channel).toHaveBeenCalled());
        expect(supabase.auth.getUser).not.toHaveBeenCalled();
    });
});

describe('a refetch requested during the last allowed follow-up pass', () => {
    it('still runs, as one trailing pass, instead of being dropped', async () => {
        // Pass order: mount pass, the realtime channel's session read, then the
        // MAX_COALESCED_RERUNS follow-ups. Hold each pass open so a forced
        // request lands inside it, the way an emit after a save does.
        const mountPass = deferred<typeof SESSION>();
        const followUp1 = deferred<typeof SESSION>();
        const followUp2 = deferred<typeof SESSION>();
        mockGetSession
            .mockReturnValueOnce(mountPass.promise)
            .mockResolvedValueOnce(SESSION)
            .mockReturnValueOnce(followUp1.promise)
            .mockReturnValueOnce(followUp2.promise);

        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(mockGetSession).toHaveBeenCalledTimes(1 + REALTIME_SESSION_READS));

        await act(async () => { void result.current.refetch(); });
        await act(async () => { mountPass.resolve(SESSION); });
        await waitFor(() => expect(mockGetSession).toHaveBeenCalledTimes(2 + REALTIME_SESSION_READS));

        await act(async () => { void result.current.refetch(); });
        await act(async () => { followUp1.resolve(SESSION); });
        await waitFor(() => expect(mockGetSession).toHaveBeenCalledTimes(3 + REALTIME_SESSION_READS));

        // The last allowed follow-up is in flight: this is the request the
        // old cap threw away.
        await act(async () => { void result.current.refetch(); });
        await act(async () => { followUp2.resolve(SESSION); });

        await waitFor(() => expect(mockGetSession).toHaveBeenCalledTimes(4 + REALTIME_SESSION_READS));
        // Exactly one trailing pass: nothing keeps the chain going after it.
        await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
        expect(mockGetSession).toHaveBeenCalledTimes(4 + REALTIME_SESSION_READS);
    });
});

// ── 2026-09-29 audit B8a: the figure belongs to a local day ─────────────────
describe('day roll + foreground (audit B8a)', () => {
    // Capture the hook's AppState listener so the test can play "app returned".
    let appStateHandler: ((state: string) => void) | null = null;
    beforeEach(() => {
        appStateHandler = null;
        jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
            appStateHandler = cb;
            return { remove: jest.fn() };
        }) as never);
    });
    afterEach(() => jest.restoreAllMocks());

    const settle = async (result: { current: { loading: boolean } }) => {
        await waitFor(() => expect(result.current.loading).toBe(false));
    };

    it('returning to the app inside the freshness window on the same day starts no pass', async () => {
        const { result } = renderHook(() => useDashboardData());
        await settle(result);
        result.current.lastFetchedAtRef.current = Date.now();
        const before = mockGetSession.mock.calls.length;
        await act(async () => { appStateHandler?.('active'); await Promise.resolve(); });
        expect(mockGetSession.mock.calls.length).toBe(before);
    });

    it('returning after the freshness window starts one silent pass (never the spinner)', async () => {
        const { result } = renderHook(() => useDashboardData());
        await settle(result);
        result.current.lastFetchedAtRef.current = Date.now() - DASHBOARD_FRESHNESS_MS - 1_000;
        const before = mockGetSession.mock.calls.length;
        await act(async () => { appStateHandler?.('active'); await Promise.resolve(); });
        expect(mockGetSession.mock.calls.length).toBeGreaterThan(before);
        expect(result.current.refreshing).toBe(false);
    });

    it('a fetch from LAST NIGHT is stale even seconds old: the day rolled', async () => {
        const { result } = renderHook(() => useDashboardData());
        await settle(result);
        const now = new Date(2026, 8, 10, 0, 0, 10).getTime();
        const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(now);
        result.current.lastFetchedAtRef.current = new Date(2026, 8, 9, 23, 59, 40).getTime(); // 30s ago
        const before = mockGetSession.mock.calls.length;
        await act(async () => { appStateHandler?.('active'); await Promise.resolve(); });
        nowSpy.mockRestore();
        expect(mockGetSession.mock.calls.length).toBeGreaterThan(before);
    });

    it('isDashboardFresh: window AND same local day', () => {
        const noon = new Date(2026, 8, 9, 12, 0, 0).getTime();
        expect(isDashboardFresh(null, noon)).toBe(false);
        expect(isDashboardFresh(noon - 30_000, noon)).toBe(true);
        expect(isDashboardFresh(noon - DASHBOARD_FRESHNESS_MS - 1, noon)).toBe(false);
        expect(isDashboardFresh(new Date(2026, 8, 9, 23, 59, 50).getTime(), new Date(2026, 8, 10, 0, 0, 20).getTime())).toBe(false);
    });

    it('a timer refetches just after local midnight, without creating a second realtime channel', async () => {
        jest.useFakeTimers({ now: new Date(2026, 8, 9, 23, 58, 0) });
        const { result } = renderHook(() => useDashboardData());
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        void result;
        const channelsBefore = jest.mocked(supabase.channel).mock.calls.length;
        const before = mockGetSession.mock.calls.length;
        await act(async () => { jest.advanceTimersByTime(60_000); });           // 23:59:00 — still yesterday
        expect(mockGetSession.mock.calls.length).toBe(before);
        await act(async () => { jest.advanceTimersByTime(60_000 + MIDNIGHT_REFETCH_SLACK_MS + 1_000); });
        expect(mockGetSession.mock.calls.length).toBeGreaterThan(before);
        expect(jest.mocked(supabase.channel).mock.calls.length).toBe(channelsBefore);
    });
});
