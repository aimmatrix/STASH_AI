/**
 * __tests__/dashboardStaleAcrossMidnight.test.ts
 *
 * Audit 2026-09-29 (P1): an app left open across local midnight whose refetch
 * FAILS kept yesterday's "left today" on the hero. getCachedDashboardData only
 * flags a stale cache when a cache within its 4h window exists; after a long
 * night the cache is gone and the in-memory snapshot (yesterday's) stood
 * unflagged. The hook now flags the snapshot it holds heroStale whenever a
 * refetch fails (error / hard timeout / 15s guard) and the last SUCCESSFUL
 * fetch was on a previous local day — so the hero says "Allowance unavailable".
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
import { getCachedDashboardData } from '../lib/offlineQueue';
import { DASHBOARD_FETCH_TIMEOUT_MS, useDashboardData } from '../hooks/useDashboardData';

const SESSION = { data: { session: { user: { id: 'user-1' } } } };
const at = (d: number, h: number, m = 0) => new Date(2026, 8, d, h, m, 0);

beforeEach(() => {
    jest.clearAllMocks();
    mockGetSession.mockResolvedValue(SESSION);
    jest.mocked(getCachedDashboardData).mockResolvedValue(null);
});
afterEach(() => {
    jest.useRealTimers();
});

/** Mount at 23:30 on the 10th and wait for the first good snapshot. */
async function mountWithGoodSnapshot() {
    jest.useFakeTimers({ now: at(10, 23, 30) });
    const hook = renderHook(() => useDashboardData());
    await waitFor(() => expect(hook.result.current.data).not.toBeNull());
    expect(hook.result.current.data?.heroStale).toBeUndefined();
    expect(hook.result.current.lastFetchedAtRef.current).not.toBeNull();
    return hook;
}

describe('a failed refetch after local midnight must not keep yesterday\'s "left today"', () => {
    it('error path (offline next morning, no cache left): the snapshot is flagged heroStale', async () => {
        const { result } = await mountWithGoodSnapshot();
        jest.setSystemTime(at(11, 8, 0));
        mockGetSession.mockRejectedValue(new Error('offline'));
        jest.spyOn(console, 'error').mockImplementation(() => {});

        await act(async () => { await result.current.refetch(); });

        expect(result.current.data?.heroStale).toBe(true);
        // …the rest of the snapshot (wallet, activity) is still there.
        expect(result.current.data).not.toBeNull();
    });

    it('hard-timeout path: a hung refetch flags it too', async () => {
        const { result } = await mountWithGoodSnapshot();
        jest.setSystemTime(at(11, 8, 0));
        mockGetSession.mockReturnValue(new Promise(() => {}));

        await act(async () => { void result.current.refetch(); });
        await act(async () => { jest.advanceTimersByTime(DASHBOARD_FETCH_TIMEOUT_MS + 100); });

        await waitFor(() => expect(result.current.data?.heroStale).toBe(true));
    });

    it('15s-guard path (no cache): flagged before the hard timeout fires', async () => {
        const { result } = await mountWithGoodSnapshot();
        jest.setSystemTime(at(11, 8, 0));
        mockGetSession.mockReturnValue(new Promise(() => {}));

        await act(async () => { void result.current.refetch(); });
        await act(async () => { jest.advanceTimersByTime(15_000 + 50); });

        await waitFor(() => expect(result.current.data?.heroStale).toBe(true));
        expect(DASHBOARD_FETCH_TIMEOUT_MS).toBeGreaterThan(15_000);
    });

    it('the same local day: a failed refetch leaves the figure alone', async () => {
        const { result } = await mountWithGoodSnapshot();
        jest.setSystemTime(at(10, 23, 50));
        mockGetSession.mockRejectedValue(new Error('offline'));
        jest.spyOn(console, 'error').mockImplementation(() => {});

        await act(async () => { await result.current.refetch(); });

        expect(result.current.data?.heroStale).toBeUndefined();
    });

    it('a successful refetch clears the flag', async () => {
        const { result } = await mountWithGoodSnapshot();
        jest.setSystemTime(at(11, 8, 0));
        mockGetSession.mockRejectedValueOnce(new Error('offline'));
        jest.spyOn(console, 'error').mockImplementation(() => {});
        await act(async () => { await result.current.refetch(); });
        expect(result.current.data?.heroStale).toBe(true);

        mockGetSession.mockResolvedValue(SESSION);
        await act(async () => { await result.current.refetch(); });
        await waitFor(() => expect(result.current.data?.heroStale).toBeUndefined());
    });
});
