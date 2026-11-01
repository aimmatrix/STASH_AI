/**
 * __tests__/dashboardCacheOwnerHook.test.ts
 *
 * End to end through useDashboardData with the real owner-keyed cache: on a shared phone,
 * user A's cached dashboard must never be restored for user B when B's refresh fails
 * (the catch path and the 15 s guard), while A's own failed refresh still gets A's cache.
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
// When set, the spend_plans read fails like a dropped connection (NOT a missing table).
let mockSpendPlansError: { message: string; code?: string } | null = null;
// When set, the spend_plans read never answers (a hung fetch).
let mockHang = false;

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
            from: jest.fn((table: string) => {
                if (table === 'spend_plans' && mockHang) {
                    const hung: any = new Proxy({}, {
                        get(_t, prop) {
                            if (prop === 'then') return () => undefined; // never settles
                            return () => hung;
                        },
                    });
                    return hung;
                }
                if (table === 'spend_plans' && mockSpendPlansError) {
                    const failing: any = new Proxy({}, {
                        get(_t, prop) {
                            if (prop === 'then') {
                                return (resolve: (v: unknown) => unknown) => resolve({ data: null, error: mockSpendPlansError });
                            }
                            return () => failing;
                        },
                    });
                    return failing;
                }
                return builder;
            }),
            channel: jest.fn(() => {
                const ch: any = { on: () => ch, subscribe: () => ch };
                return ch;
            }),
            removeChannel: jest.fn(),
            functions: { invoke: jest.fn() },
        },
    };
});

// The REAL owner-keyed cache (lib/dashboardCache), behind the queue module the hook imports from.
jest.mock('../lib/offlineQueue', () => ({
    getQueue: jest.fn().mockResolvedValue([]),
    ...jest.requireActual('../lib/dashboardCache'),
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import { cacheDashboardData } from '../lib/dashboardCache';
import { useDashboardData } from '../hooks/useDashboardData';

const sessionFor = (id: string) => ({ data: { session: { user: { id } } } });
const SNAPSHOT = (owner: string) => ({ walletBalance: owner === 'user-a' ? 1111 : 2222 });
const NOON = new Date(2026, 9, 5, 12, 0, 0);

/** Let the fetch get past getSession (the user id is known) and into the hung plans read. */
const reachHang = async () => {
    await act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); });
};

beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: NOON });
    mockHang = false;
    mockSpendPlansError = { message: 'connection reset', code: '08006' }; // every fetch fails, the cache is all there is
    await AsyncStorage.clear();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
    jest.useRealTimers();
});

describe('the failed-refresh restore is per account', () => {
    it("user A's cache is not restored for user B (catch path)", async () => {
        await cacheDashboardData(SNAPSHOT('user-a'), 'user-a'); // A used the phone, then signed out
        mockGetSession.mockResolvedValue(sessionFor('user-b'));

        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(result.current.data?.walletBalance).not.toBe(1111);
        expect(result.current.data).toBeNull();
        expect(result.current.error).toBeTruthy(); // B sees the honest "could not load", not A's money
    });

    it("the same user's own failed refresh still restores their cache (catch path)", async () => {
        await cacheDashboardData(SNAPSHOT('user-a'), 'user-a');
        mockGetSession.mockResolvedValue(sessionFor('user-a'));

        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(1111));
        expect(result.current.error).toBeNull();
    });

    it("user A's cache is not restored for user B when the fetch hangs (15 s guard)", async () => {
        await cacheDashboardData(SNAPSHOT('user-a'), 'user-a');
        // Resolves the session, then hangs on the plans read so the guard (not the catch) is what restores.
        mockSpendPlansError = null;
        mockGetSession.mockResolvedValue(sessionFor('user-b'));
        mockHang = true;

        const { result } = renderHook(() => useDashboardData());
        await reachHang();
        await act(async () => { jest.advanceTimersByTime(15_000 + 50); });
        await reachHang();

        expect(result.current.data).toBeNull();
        expect(result.current.data?.walletBalance).not.toBe(1111);
    });

    it("the same user's cache IS restored by the 15 s guard", async () => {
        await cacheDashboardData(SNAPSHOT('user-a'), 'user-a');
        mockSpendPlansError = null;
        mockGetSession.mockResolvedValue(sessionFor('user-a'));
        mockHang = true;

        const { result } = renderHook(() => useDashboardData());
        await reachHang();
        await act(async () => { jest.advanceTimersByTime(15_000 + 50); });
        await reachHang();
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(1111));
    });

    it('a cache from before owners were recorded is not restored for anyone', async () => {
        await AsyncStorage.setItem('@stashai_dashboard_cache', JSON.stringify(SNAPSHOT('user-a')));
        await AsyncStorage.setItem('@stashai_dashboard_cache_ts', String(NOON.getTime()));
        mockGetSession.mockResolvedValue(sessionFor('user-a'));

        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.data).toBeNull();
    });

    it('a successful fetch writes the cache under the signed-in user', async () => {
        mockSpendPlansError = null;
        mockGetSession.mockResolvedValue(sessionFor('user-b'));
        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(result.current.data).not.toBeNull());
        await waitFor(async () => {
            const raw = await AsyncStorage.getItem('@stashai_dashboard_cache');
            expect(raw && JSON.parse(raw).owner).toBe('user-b');
        });
    });
});
