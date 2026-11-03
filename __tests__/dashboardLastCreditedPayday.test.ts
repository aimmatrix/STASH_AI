/**
 * __tests__/dashboardLastCreditedPayday.test.ts
 *
 * profiles.last_credited_payday (migration 20260929180000, STAGED) must reach the
 * dashboard's pay cycle WITHOUT ever joining the dashboard's main profile select:
 * the app can ship before the migration is applied, and a missing column would
 * fail that select and push every user onto the degraded fallback list (no
 * pay_day / next_payday / working_days_only = wrong pay cycles).
 *
 * The mocked DB here behaves like the real one: ANY select that names the column
 * anywhere but the marker's own tiny read fails with 42703 while
 * `migrated = false`.
 */

jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));


const mockGetSession = jest.fn();
const mockProfileSelects: string[] = [];
const mockDb = { migrated: false, marker: null as string | null, markerError: null as null | { code: string; message: string } };

// pay_day 1, working days OFF (just turned off after a Friday credit).
const PROFILE_ROW = {
    monthly_income: 2000, income_amount: 2000, currency_symbol: '£', currency_code: 'GBP', monthly_budget: 900,
    next_payday: '2026-12-01', last_income_processed_at: '2026-10-30T07:00:00Z', pay_day: 1, working_days_only: false,
    primary_intent: 'General', manual_wallet_balance: 500, wallet_balance: 500, pay_frequency: 'monthly', stretch_horizon_days: 30,
};

jest.mock('../lib/supabase', () => {
    const generic: any = new Proxy(
        {},
        {
            get(_t, prop) {
                if (prop === 'then') return (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
                if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve({ data: null, error: null });
                return () => generic;
            },
        },
    );
    const profilesBuilder = () => {
        let cols = '';
        const b: any = {
            select: (c: string) => { cols = c; mockProfileSelects.push(c); return b; },
            eq: () => b,
            single: () => {
                if (/last_credited_payday/.test(cols) && !mockDb.migrated) {
                    return Promise.resolve({ data: null, error: { code: '42703', message: 'column does not exist' } });
                }
                // The degraded fallback list has no pay_day: the row a broken select degrades to.
                if (!/pay_day/.test(cols)) {
                    return Promise.resolve({ data: { monthly_income: 2000, currency_symbol: '£', currency_code: 'GBP', monthly_budget: 900, manual_wallet_balance: 500, wallet_balance: 500, pay_frequency: 'monthly' }, error: null });
                }
                return Promise.resolve({ data: PROFILE_ROW, error: null });
            },
            maybeSingle: () => {
                if (mockDb.markerError) return Promise.resolve({ data: null, error: mockDb.markerError });
                return Promise.resolve({ data: { last_credited_payday: mockDb.marker }, error: null });
            },
        };
        return b;
    };
    return {
        supabase: {
            auth: {
                getSession: (...args: unknown[]) => mockGetSession(...args),
                getUser: jest.fn().mockResolvedValue({ data: { user: null } }),
            },
            from: jest.fn((table: string) => (table === 'profiles' ? profilesBuilder() : generic)),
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
import { useDashboardData } from '../hooks/useDashboardData';

const SESSION = { data: { session: { user: { id: 'user-1' } } } };
// Sat 31 Oct 2026, noon: the day after the Friday credit for Sun 1 Nov's payday.
const SAT_31_OCT = new Date(2026, 9, 31, 12, 0, 0);

beforeEach(() => {
    jest.clearAllMocks();
    mockProfileSelects.length = 0;
    mockDb.migrated = false;
    mockDb.marker = null;
    mockDb.markerError = null;
    mockGetSession.mockResolvedValue(SESSION);
    jest.mocked(getCachedDashboardData).mockResolvedValue(null);
});
afterEach(() => {
    jest.useRealTimers();
});

async function loadDashboard() {
    jest.useFakeTimers({ now: SAT_31_OCT });
    const hook = renderHook(() => useDashboardData());
    await waitFor(() => expect(hook.result.current.data).not.toBeNull());
    return hook.result.current.data!;
}

describe('dashboard reads profiles.last_credited_payday through its OWN query', () => {
    it('PRE-MIGRATION (marker read fails 42703): the main select succeeds, no fallback, cycle exactly as before', async () => {
        mockDb.migrated = false;
        mockDb.markerError = { code: '42703', message: 'column "last_credited_payday" does not exist' };
        const data = await loadDashboard();
        // Never the degraded list: pay_day survived, so the cycle is the pre-marker one (Sun 1 Nov = 1 day).
        const mains = mockProfileSelects.filter(c => c !== 'last_credited_payday' && c !== 'kept_aside_amount');
        expect(mains).toHaveLength(1);
        expect(mains[0]).toMatch(/\bpay_day\b/);
        expect(mains[0]).not.toMatch(/last_credited_payday/);
        expect(data.payCycleDaysRemaining).toBe(1);
    });

    it.each(['PGRST204', '42501'])('%s on the marker read also degrades to "no marker"', async (code) => {
        mockDb.markerError = { code, message: 'x' };
        const data = await loadDashboard();
        expect(data.payCycleDaysRemaining).toBe(1);
    });

    it('POST-MIGRATION: the credited payday is skipped, so the next payday is 1 Dec (31 days), not Sun 1 Nov', async () => {
        mockDb.migrated = true;
        mockDb.marker = '2026-11-01';
        const data = await loadDashboard();
        expect(data.payCycleDaysRemaining).toBe(31);
        expect(mockProfileSelects.filter(c => c !== 'last_credited_payday').every(c => !/last_credited_payday/.test(c))).toBe(true);
    });

    it('a migrated DB with a NULL marker changes nothing', async () => {
        mockDb.migrated = true;
        mockDb.marker = null;
        const data = await loadDashboard();
        expect(data.payCycleDaysRemaining).toBe(1);
    });
});
