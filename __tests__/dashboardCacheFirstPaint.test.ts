/**
 * Cache-first Home: on a cold start the saved snapshot for THIS account paints
 * while the network pass is still running, instead of a skeleton until the whole
 * batch lands (or 15 s on a stalled network). The fresh pass still wins.
 * Harness copied from __tests__/dashboardPlanChangeStale.test.ts.
 */
jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));

const mockGetSession = jest.fn();
// When set, the spend_plans read fails like a dropped connection (NOT a missing table).
let mockSpendPlansError: { message: string; code?: string } | null = null;
// When set, the spend_plans read never answers (a stalled network).
let mockSpendPlansHang = false;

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
                if (table === 'spend_plans' && mockSpendPlansHang) {
                    const stalled: any = new Proxy({}, {
                        get(_t, prop) {
                            if (prop === 'then') return () => undefined;
                            return () => stalled;
                        },
                    });
                    return stalled;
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

import { renderHook, waitFor } from '@testing-library/react-native';
import { getCachedDashboardData } from '../lib/offlineQueue';
import { clearPlanChangedMarkers } from '../lib/planChangedMarker';
import { useDashboardData } from '../hooks/useDashboardData';

const SESSION = { data: { session: { user: { id: 'user-1' } } } };
const NOON = new Date(2026, 9, 5, 12, 0, 0).getTime();

beforeEach(async () => {
    jest.clearAllMocks();
    mockSpendPlansError = null;
    mockSpendPlansHang = false;
    mockGetSession.mockResolvedValue(SESSION);
    jest.mocked(getCachedDashboardData).mockResolvedValue(null);
    await clearPlanChangedMarkers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

async function freshSnapshot() {
    const first = renderHook(() => useDashboardData());
    await waitFor(() => expect(first.result.current.data).not.toBeNull());
    const good = first.result.current.data!;
    first.unmount();
    return good;
}

describe('cold start paints the saved snapshot first', () => {
    it('shows this account\'s cache while the network pass is still stalled', async () => {
        jest.useFakeTimers({ now: NOON });
        const good = await freshSnapshot();
        jest.mocked(getCachedDashboardData).mockResolvedValue({ ...good, walletBalance: 777, computedAt: NOON - 60_000 } as any);
        mockSpendPlansHang = true;

        const hook = renderHook(() => useDashboardData());
        // Well inside the 15 s guard: the old path showed the skeleton here.
        await waitFor(() => expect(hook.result.current.data?.walletBalance).toBe(777), { timeout: 2000 });
        expect(hook.result.current.loading).toBe(false);
        expect(jest.mocked(getCachedDashboardData)).toHaveBeenCalledWith('user-1');
    });

    it('lets the fresh pass replace the cache when it lands', async () => {
        jest.useFakeTimers({ now: NOON });
        const good = await freshSnapshot();
        jest.mocked(getCachedDashboardData).mockResolvedValue({ ...good, walletBalance: 777, computedAt: NOON - 60_000 } as any);

        const hook = renderHook(() => useDashboardData());
        await waitFor(() => expect(hook.result.current.data?.walletBalance).toBe(good.walletBalance));
        expect(hook.result.current.loading).toBe(false);
    });

    it('never paints a cache when there is none', async () => {
        jest.useFakeTimers({ now: NOON });
        mockSpendPlansHang = true;
        const hook = renderHook(() => useDashboardData());
        await waitFor(() => expect(jest.mocked(getCachedDashboardData)).toHaveBeenCalledWith('user-1'));
        expect(hook.result.current.data).toBeNull();
        expect(hook.result.current.loading).toBe(true);
    });
});
