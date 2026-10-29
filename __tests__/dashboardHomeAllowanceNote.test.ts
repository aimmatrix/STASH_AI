/**
 * __tests__/dashboardHomeAllowanceNote.test.ts
 *
 * Every successful Home fetch notes the figures the toast after a logged expense
 * checks before it reads the plan snapshot (lib/homeAllowanceMemo): the user, when
 * the fetch STARTED, today's allowance and spend, the currency and stretch mode.
 * A failed fetch notes nothing (the snapshot it falls back to is not a fresh read).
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

jest.mock('../lib/homeAllowanceMemo', () => ({
    rememberHomeAllowance: jest.fn(),
}));

import { renderHook, waitFor } from '@testing-library/react-native';
import { getCachedDashboardData } from '../lib/offlineQueue';
import { rememberHomeAllowance } from '../lib/homeAllowanceMemo';
import { useDashboardData } from '../hooks/useDashboardData';

const SESSION = { data: { session: { user: { id: 'user-1' } } } };
const NOW = new Date(2026, 8, 10, 12, 0, 0);

beforeEach(() => {
    jest.clearAllMocks();
    mockGetSession.mockResolvedValue(SESSION);
    jest.mocked(getCachedDashboardData).mockResolvedValue(null);
});
afterEach(() => {
    jest.useRealTimers();
});

describe('useDashboardData notes the Home figures for the logged-expense toast', () => {
    it('after a successful fetch: the user, the fetch start and the day\'s figures', async () => {
        jest.useFakeTimers({ now: NOW });
        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(result.current.data).not.toBeNull());
        expect(rememberHomeAllowance).toHaveBeenCalled();
        const note = jest.mocked(rememberHomeAllowance).mock.calls.at(-1)![0];
        expect(note.userId).toBe('user-1');
        // The fetch's own start (the fake clock may tick while waitFor polls), never later than now.
        expect(note.startedAt).toBeGreaterThanOrEqual(NOW.getTime());
        expect(note.startedAt).toBeLessThanOrEqual(Date.now());
        expect(note.dailyAllowance).toBe(result.current.data!.dailyAllowance);
        expect(note.todaySpending).toBe(result.current.data!.todaySpending);
        expect(note.currencySymbol).toBe(result.current.data!.currencySymbol);
        expect(note.isStretchMode).toBe(!!result.current.data!.isStretchMode);
    });

    it('notes nothing when there is no signed-in user', async () => {
        mockGetSession.mockResolvedValue({ data: { session: null } });
        const { result } = renderHook(() => useDashboardData());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(rememberHomeAllowance).not.toHaveBeenCalled();
    });
});
