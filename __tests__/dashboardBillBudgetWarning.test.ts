/**
 * Bill categories are paid once a month, so the dashboard's budget warning must
 * judge them against the month, not a weekly slice: £600 rent against a £138
 * week read "433%" and re-fired every day that week (2 Nov 2026 audit).
 * Harness copied from __tests__/dashboardLastCreditedPayday.test.ts.
 */
jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));


const mockGetSession = jest.fn();
const mockTableRows: Record<string, unknown[]> = {};
const mockProfileSelects: string[] = [];
const mockDb = { migrated: false, marker: null as string | null, markerError: null as null | { code: string; message: string } };

// pay_day 1, working days OFF (just turned off after a Friday credit).
const PROFILE_ROW = {
    monthly_income: 2000, income_amount: 2000, currency_symbol: '£', currency_code: 'GBP', monthly_budget: 900,
    next_payday: '2026-12-01', last_income_processed_at: '2026-10-30T07:00:00Z', pay_day: 1, working_days_only: false,
    primary_intent: 'General', manual_wallet_balance: 500, wallet_balance: 500, pay_frequency: 'monthly', stretch_horizon_days: 30,
};

jest.mock('../lib/supabase', () => {
    const tableBuilder = (table: string): any => {
        const b: any = new Proxy(
            {},
            {
                get(_t, prop) {
                    if (prop === 'then') return (resolve: (v: unknown) => unknown) => resolve({ data: mockTableRows[table] ?? [], error: null });
                    if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve({ data: null, error: null });
                    return () => b;
                },
            },
        );
        return b;
    };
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
            from: jest.fn((table: string) => (table === 'profiles' ? profilesBuilder() : tableBuilder(table))),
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

// Money Stretch (5 Nov 2026): with the offer flag ON the generic 80% push is replaced by the pace check.
// Off by default here, so every test above keeps judging the legacy rule.
const mockMoneyStretch = { on: false };
jest.mock('../lib/featureFlags', () => ({ isMoneyStretchOfferEnabled: () => mockMoneyStretch.on }));

import { renderHook, waitFor } from '@testing-library/react-native';
import { scheduleBudgetWarning } from '../lib/notificationService';
import { useDashboardData } from '../hooks/useDashboardData';

const SESSION = { data: { session: { user: { id: 'user-1' } } } };
// Wednesday 4 Nov 2026: the week started Monday 2 Nov, the month on the 1st.
const WED = new Date(2026, 10, 4, 12, 0, 0);
const at = (d: number) => new Date(2026, 10, d, 9, 0, 0).toISOString();
const txn = (id: string, amount: number, category: string, day: number) => ({
    id, user_id: 'user-1', amount, category, merchant: category, description: category, type: amount < 0 ? 'expense' : 'income',
    created_at: at(day), bank_account_id: null, currency_code: 'GBP', exclude_from_budget: false,
});

beforeEach(() => {
    jest.clearAllMocks();
    mockProfileSelects.length = 0;
    mockDb.migrated = true;
    mockDb.marker = null;
    mockDb.markerError = null;
    mockGetSession.mockResolvedValue(SESSION);
    mockMoneyStretch.on = false;
    for (const k of Object.keys(mockTableRows)) delete mockTableRows[k];
    mockTableRows.category_budgets = [
        { category_name: 'Housing', monthly_limit: 600 },
        { category_name: 'Food', monthly_limit: 260 },
    ];
});
afterEach(() => jest.useRealTimers());

async function load() {
    jest.useFakeTimers({ now: WED });
    const hook = renderHook(() => useDashboardData());
    await waitFor(() => expect(hook.result.current.data).not.toBeNull());
    return hook.result.current.data!;
}

describe('budget warnings for once-a-month bills', () => {
    it('does not warn when the month\'s rent lands inside one week of a monthly-paced budget', async () => {
        mockTableRows.transactions = [txn('rent', -400, 'Housing', 2)];
        await load();
        const calls = jest.mocked(scheduleBudgetWarning).mock.calls.map((c) => c[0]);
        expect(calls).not.toContain('Housing');
    });

    it('still warns when the month\'s bills pass 80% of the monthly limit', async () => {
        mockTableRows.transactions = [txn('rent', -600, 'Housing', 2)];
        await load();
        const housing = jest.mocked(scheduleBudgetWarning).mock.calls.find((c) => c[0] === 'Housing');
        expect(housing?.[1]).toBeCloseTo(100, 6);
    });

    it('keeps weekly pacing for everyday categories', async () => {
        mockTableRows.transactions = [txn('shop', -60, 'Food', 3)];
        await load();
        const food = jest.mocked(scheduleBudgetWarning).mock.calls.find((c) => c[0] === 'Food');
        // £260/month is £60/week, so £60 spent this week is 100%.
        expect(food?.[1]).toBeGreaterThanOrEqual(80);
    });
});

describe('budget warnings with the Money Stretch offer on: only a category running ahead of pace warns', () => {
    it('warns for an everyday category well ahead of the week (£55 of £60 by Wednesday)', async () => {
        mockMoneyStretch.on = true;
        mockTableRows.transactions = [txn('shop', -55, 'Food', 3)];
        await load();
        const food = jest.mocked(scheduleBudgetWarning).mock.calls.find((c) => c[0] === 'Food');
        expect(food?.[1]).toBeGreaterThanOrEqual(90);
    });

    it('never warns for rent or bills, even past 100% of the month', async () => {
        mockMoneyStretch.on = true;
        mockTableRows.transactions = [txn('rent', -600, 'Housing', 2)];
        await load();
        const calls = jest.mocked(scheduleBudgetWarning).mock.calls.map((c) => c[0]);
        expect(calls).not.toContain('Housing');
    });

    it('does not warn for an everyday category that is on pace for the week', async () => {
        mockMoneyStretch.on = true;
        // £260/month is £60/week; £30 by Wednesday is 50% used against 3/7 of the week gone: not ahead of pace.
        mockTableRows.transactions = [txn('shop', -30, 'Food', 3)];
        await load();
        expect(jest.mocked(scheduleBudgetWarning).mock.calls.map((c) => c[0])).not.toContain('Food');
    });
});
