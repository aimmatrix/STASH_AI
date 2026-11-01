/**
 * __tests__/dashboardPlanChangeStale.test.ts
 *
 * Codex review (HIGH): loadActiveSpendPlans rejects on a transient read error, the whole
 * Home refresh lands in the catch, which restored the offline cache (kept up to 4 hours)
 * as CURRENT and cleared the error. If that snapshot predates a plan the user just saved
 * (a bigger day ahead, a comeback), Home showed an allowance that ignored the plan.
 *
 * Narrow fix: this device records when it last changed the plans (lib/planChangedMarker,
 * written by lib/spendPlanStore on every successful write). A restored cache computed
 * BEFORE that is applied heroStale ("Allowance unavailable") instead; a cache computed
 * after it, or no marker at all, behaves exactly as before. The general offline-cache
 * policy is unchanged.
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

import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCachedDashboardData } from '../lib/offlineQueue';
import { clearPlanChangedMarkers, getPlanChangedAt, recordPlanChanged } from '../lib/planChangedMarker';
import { DASHBOARD_FETCH_TIMEOUT_MS, useDashboardData } from '../hooks/useDashboardData';

const SESSION = { data: { session: { user: { id: 'user-1' } } } };
const NOON = new Date(2026, 9, 5, 12, 0, 0).getTime();
const MIN = 60_000;

beforeEach(async () => {
    jest.clearAllMocks();
    mockSpendPlansError = null;
    mockGetSession.mockResolvedValue(SESSION);
    jest.mocked(getCachedDashboardData).mockResolvedValue(null);
    await clearPlanChangedMarkers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
    jest.useRealTimers();
});

/** A good first snapshot, then the plan read starts failing and a cache comes back. */
async function mountThenFailRefresh(cache: { computedAt: number | undefined } | null, opts: { guard?: boolean } = {}) {
    jest.useFakeTimers({ now: NOON });
    const hook = renderHook(() => useDashboardData());
    await waitFor(() => expect(hook.result.current.data).not.toBeNull());
    const good = hook.result.current.data!;
    expect(good.heroStale).toBeUndefined();

    mockSpendPlansError = { message: 'connection reset', code: '08006' };
    jest.mocked(getCachedDashboardData).mockResolvedValue(
        cache ? { ...good, walletBalance: 777, ...cache } : null,
    );
    if (opts.guard) {
        // The fetch hangs instead of failing: the 15 s guard restores the cache.
        mockGetSession.mockReturnValue(new Promise(() => {}));
        await act(async () => { void hook.result.current.refetch(); });
        await act(async () => { jest.advanceTimersByTime(15_000 + 50); });
    } else {
        await act(async () => { await hook.result.current.refetch(); });
    }
    return hook;
}

describe('a failed Home refresh restores the offline cache', () => {
    it('as heroStale when this device changed a plan after the cache was computed', async () => {
        await recordPlanChanged('user-1', NOON - 1 * MIN);
        const { result } = await mountThenFailRefresh({ computedAt: NOON - 10 * MIN });
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(777)); // the cache IS what is shown...
        expect(result.current.data?.heroStale).toBe(true); // ...but not as today's allowance
        expect(result.current.error).toBeNull(); // existing behaviour: the retry is the pull / next refetch
    });

    it('unchanged when the cache was computed after the last plan change', async () => {
        await recordPlanChanged('user-1', NOON - 10 * MIN);
        const { result } = await mountThenFailRefresh({ computedAt: NOON - 1 * MIN });
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(777));
        expect(result.current.data?.heroStale).toBeUndefined();
        expect(result.current.error).toBeNull();
    });

    it('unchanged when this device never changed a plan (no marker)', async () => {
        const { result } = await mountThenFailRefresh({ computedAt: NOON - 3 * 60 * MIN });
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(777));
        expect(result.current.data?.heroStale).toBeUndefined();
        expect(result.current.error).toBeNull();
    });

    it('unchanged for a cache from before computedAt existed when there is no marker either', async () => {
        const { result } = await mountThenFailRefresh({ computedAt: undefined });
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(777));
        expect(result.current.data?.heroStale).toBeUndefined();
    });

    it('heroStale for a cache with no computedAt once a plan was changed here (it predates the marker)', async () => {
        await recordPlanChanged('user-1', NOON - 1 * MIN);
        const { result } = await mountThenFailRefresh({ computedAt: undefined });
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(777));
        expect(result.current.data?.heroStale).toBe(true);
    });

    it('ignores another account\'s marker', async () => {
        await recordPlanChanged('user-2', NOON - 1 * MIN);
        const { result } = await mountThenFailRefresh({ computedAt: NOON - 10 * MIN });
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(777));
        expect(result.current.data?.heroStale).toBeUndefined();
    });

    it('unchanged when the marker cannot be read (never claims staleness it cannot prove)', async () => {
        await recordPlanChanged('user-1', NOON - 1 * MIN);
        const original = jest.mocked(AsyncStorage.getItem).getMockImplementation();
        // Only the marker read fails; every other key reads as empty.
        jest.mocked(AsyncStorage.getItem).mockImplementation(async (key: string) => {
            if (key.startsWith('@stashai:spend_plan_changed_at_v1:')) throw new Error('disk');
            return null;
        });
        try {
            const { result } = await mountThenFailRefresh({ computedAt: NOON - 10 * MIN });
            await waitFor(() => expect(result.current.data?.walletBalance).toBe(777));
            expect(result.current.data?.heroStale).toBeUndefined();
        } finally {
            jest.mocked(AsyncStorage.getItem).mockImplementation(original as never);
        }
    });

    it('the 15 s guard restores the cache the same way', async () => {
        await recordPlanChanged('user-1', NOON - 1 * MIN);
        const { result } = await mountThenFailRefresh({ computedAt: NOON - 10 * MIN }, { guard: true });
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(777));
        expect(result.current.data?.heroStale).toBe(true);
    });

    it('the 15 s guard leaves a newer cache alone', async () => {
        await recordPlanChanged('user-1', NOON - 10 * MIN);
        const { result } = await mountThenFailRefresh({ computedAt: NOON - 1 * MIN }, { guard: true });
        await waitFor(() => expect(result.current.data?.walletBalance).toBe(777));
        expect(result.current.data?.heroStale).toBeUndefined();
    });

    it('a successful refetch afterwards replaces the flagged snapshot with a current one', async () => {
        await recordPlanChanged('user-1', NOON - 1 * MIN);
        const { result } = await mountThenFailRefresh({ computedAt: NOON - 10 * MIN });
        await waitFor(() => expect(result.current.data?.heroStale).toBe(true));

        mockSpendPlansError = null;
        await act(async () => { await result.current.refetch(); });
        await waitFor(() => expect(result.current.data?.heroStale).toBeUndefined());
        expect(result.current.data?.walletBalance).not.toBe(777);
        // The marker stays (it is only ever compared with a snapshot's computedAt): the fresh
        // snapshot started after it, so it is not flagged.
        expect(result.current.data?.computedAt).toBeGreaterThan(NOON - 1 * MIN);
    });
});

/**
 * Codex pass 2 (HIGH): the 20 s HARD TIMEOUT (and every other path that keeps the retained
 * in-memory snapshot after a failed or hung refetch) only checked whether that snapshot was
 * from a previous day. After a successful plan write on THIS device, a refetch that hangs left
 * the hero showing an allowance that ignored the saved plan: same day, no error.
 */
describe('a failed or hung refetch keeps the retained snapshot', () => {
    /** A good first snapshot (no cache anywhere), then the next refetch hangs or fails. */
    async function mountGood() {
        jest.useFakeTimers({ now: NOON });
        const hook = renderHook(() => useDashboardData());
        await waitFor(() => expect(hook.result.current.data).not.toBeNull());
        const good = hook.result.current.data!;
        expect(good.heroStale).toBeUndefined();
        expect(typeof good.computedAt).toBe('number');
        return { hook, computedAt: good.computedAt as number };
    }
    const hangOnce = async (hook: Awaited<ReturnType<typeof mountGood>>['hook']) => {
        mockGetSession.mockReturnValue(new Promise(() => {}));
        await act(async () => { void hook.result.current.refetch(); });
        await act(async () => { jest.advanceTimersByTime(DASHBOARD_FETCH_TIMEOUT_MS + 100); });
    };

    it('hard timeout after a plan was saved since the snapshot: heroStale', async () => {
        const { hook, computedAt } = await mountGood();
        await recordPlanChanged('user-1', computedAt + 1000); // a successful plan write, after the snapshot
        await hangOnce(hook);
        await waitFor(() => expect(hook.result.current.data?.heroStale).toBe(true));
        expect(hook.result.current.data?.walletBalance).toBeDefined(); // the rest of the snapshot is still there
        expect(hook.result.current.error).toBeNull();
    });

    it('hard timeout with the marker OLDER than the snapshot: unchanged', async () => {
        const { hook, computedAt } = await mountGood();
        await recordPlanChanged('user-1', computedAt - 1000);
        await hangOnce(hook);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(hook.result.current.data?.heroStale).toBeUndefined();
    });

    it('hard timeout with no marker at all (no plan ever changed here): unchanged', async () => {
        const { hook } = await mountGood();
        await hangOnce(hook);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(hook.result.current.data?.heroStale).toBeUndefined();
    });

    it("hard timeout ignores another account's marker", async () => {
        const { hook, computedAt } = await mountGood();
        await recordPlanChanged('user-2', computedAt + 1000);
        await hangOnce(hook);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(hook.result.current.data?.heroStale).toBeUndefined();
    });

    it('an unreadable marker never claims staleness it cannot prove', async () => {
        const { hook, computedAt } = await mountGood();
        await recordPlanChanged('user-1', computedAt + 1000);
        const original = jest.mocked(AsyncStorage.getItem).getMockImplementation();
        jest.mocked(AsyncStorage.getItem).mockImplementation(async (key: string) => {
            if (key.startsWith('@stashai:spend_plan_changed_at_v1:')) throw new Error('disk');
            return null;
        });
        try {
            await hangOnce(hook);
            await act(async () => { await Promise.resolve(); await Promise.resolve(); });
            expect(hook.result.current.data?.heroStale).toBeUndefined();
        } finally {
            jest.mocked(AsyncStorage.getItem).mockImplementation(original as never);
        }
    });

    it('a refetch that FAILS (no cache to restore) after a plan was saved: heroStale too', async () => {
        const { hook, computedAt } = await mountGood();
        await recordPlanChanged('user-1', computedAt + 1000);
        mockSpendPlansError = { message: 'connection reset', code: '08006' };
        await act(async () => { await hook.result.current.refetch(); });
        await waitFor(() => expect(hook.result.current.data?.heroStale).toBe(true));
    });

    it('the 15 s guard with no cache after a plan was saved: heroStale', async () => {
        const { hook, computedAt } = await mountGood();
        await recordPlanChanged('user-1', computedAt + 1000);
        mockGetSession.mockReturnValue(new Promise(() => {}));
        await act(async () => { void hook.result.current.refetch(); });
        await act(async () => { jest.advanceTimersByTime(15_000 + 50); });
        await waitFor(() => expect(hook.result.current.data?.heroStale).toBe(true));
    });

    it('a successful refetch afterwards replaces the flagged snapshot with a current one', async () => {
        const { hook, computedAt } = await mountGood();
        await recordPlanChanged('user-1', computedAt + 1000);
        await hangOnce(hook);
        await waitFor(() => expect(hook.result.current.data?.heroStale).toBe(true));

        mockGetSession.mockResolvedValue(SESSION);
        await act(async () => { await hook.result.current.refetch(); });
        await waitFor(() => expect(hook.result.current.data?.heroStale).toBeUndefined());
        expect(hook.result.current.data?.computedAt).toBeGreaterThan(computedAt + 1000);
    });
});

describe('the plan-changed marker is per user and goes away on sign-out', () => {
    it('is per user', async () => {
        await recordPlanChanged('user-1', 1_000);
        await recordPlanChanged('user-2', 2_000);
        expect(await getPlanChangedAt('user-1')).toBe(1_000);
        expect(await getPlanChangedAt('user-2')).toBe(2_000);
        expect(await getPlanChangedAt('user-3')).toBeNull();
    });

    it('clearPlanChangedMarkers removes every user\'s marker and nothing else', async () => {
        await recordPlanChanged('user-1', 1_000);
        await recordPlanChanged('user-2', 2_000);
        await AsyncStorage.setItem('@stashai:something_else', 'keep');
        await clearPlanChangedMarkers();
        expect(await getPlanChangedAt('user-1')).toBeNull();
        expect(await getPlanChangedAt('user-2')).toBeNull();
        expect(await AsyncStorage.getItem('@stashai:something_else')).toBe('keep');
    });

    it('never throws when storage fails', async () => {
        const setItem = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
        await expect(recordPlanChanged('user-1', 1)).resolves.toBeUndefined();
        const getAllKeys = jest.spyOn(AsyncStorage, 'getAllKeys').mockRejectedValueOnce(new Error('disk'));
        await expect(clearPlanChangedMarkers()).resolves.toBeUndefined();
        const getItem = jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
        await expect(getPlanChangedAt('user-1')).resolves.toBeNull();
        setItem.mockRestore(); getAllKeys.mockRestore(); getItem.mockRestore();
    });
});
