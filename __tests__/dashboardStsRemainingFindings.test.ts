/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// The weekly safe-to-spend review findings R2, R4 and R5 through the real dashboard hook
// (hooks/useDashboardData.ts), the surface that feeds the hero, the Monday line and the
// widget snapshot:
//   • R2: a bill whose exchange rate is missing or failed leaves the dashboard on its
//     failed-read path (no fresh hero figure, no widget write); a valid rate reserves it.
//   • R4: with no saved allowance on this device there is no Monday line.
//   • R5: the saved allowance is read only in the profile's currency.
// Only Date is faked (so waitFor still works); Europe/London is pinned.

jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));

const mockProfile = { row: {} as Record<string, unknown> };
const mockTables: Record<string, unknown[]> = {};
const mockTxns = { rows: [] as { id: string; amount: number; category: string; created_at: string; currency_code?: string }[] };

jest.mock('../lib/supabase', () => {
    const tableBuilder = (table: string) => {
        const b: any = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') return (res: any, rej: any) => Promise.resolve({ data: mockTables[table] ?? [], error: null }).then(res, rej);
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
                    return (res: any, rej: any) => Promise.resolve({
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
                getSession: jest.fn().mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } }),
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

jest.mock('../lib/offlineQueue', () => ({
    getQueue: jest.fn().mockResolvedValue([]),
    getCachedDashboardData: jest.fn().mockResolvedValue(null),
    cacheDashboardData: jest.fn().mockResolvedValue(undefined),
}));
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
jest.mock('../lib/widgetSnapshot', () => ({ writeWidgetSnapshot: jest.fn().mockResolvedValue(undefined), setWidgetBillsUnresolved: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderHook, waitFor } from '@testing-library/react-native';
import { useDashboardData } from '../hooks/useDashboardData';
import { writeWidgetSnapshot } from '../lib/widgetSnapshot';
import { localDayNumber } from '../utils/calendarDays';

const ALL_TIMERS_REAL = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'] as const;

const MONDAY = new Date(2026, 9, 19, 12, 0, 0);
const RECORD_KEY = 'stash:weekTotal:v1:user-1';
const LAST_WEEK = localDayNumber(new Date(2026, 9, 12));

const profileRow = (over: Record<string, unknown> = {}) => ({
    monthly_income: 2000, income_amount: 2000, currency_symbol: '£', currency_code: 'GBP', monthly_budget: 0,
    next_payday: '2026-11-01', last_income_processed_at: null, pay_day: 1, working_days_only: false,
    primary_intent: 'General', manual_wallet_balance: 200, wallet_balance: 200, pay_frequency: 'monthly', stretch_horizon_days: 30,
    ...over,
});

let txnId = 0;
const spend = (when: Date, amount: number, currency = 'GBP') =>
    ({ id: `t${++txnId}`, amount: -amount, category: 'Food', created_at: when.toISOString(), currency_code: currency });

async function settle() {
    const hook = renderHook(() => useDashboardData());
    await waitFor(() => expect(hook.result.current.loading).toBe(false), { timeout: 4000 });
    return hook.result.current;
}

beforeEach(async () => {
    jest.useFakeTimers({ now: MONDAY, doNotFake: [...ALL_TIMERS_REAL] });
    for (const t of Object.keys(mockTables)) delete mockTables[t];
    mockProfile.row = profileRow();
    // £10 a day, Monday 12 to Sunday 18 October.
    mockTxns.rows = Array.from({ length: 7 }, (_, j) => spend(new Date(2026, 9, 12 + j, 12), 10));
    mockRate.impl = async () => 1;
    (writeWidgetSnapshot as jest.Mock).mockClear();
    await AsyncStorage.removeItem(RECORD_KEY);
});
afterEach(() => { jest.useRealTimers(); });

describe('R2: a bill that cannot be converted', () => {
    beforeEach(() => {
        mockTables.recurring_payments = [{ id: 'fx', name: 'Tuition', amount: 500, currency_code: 'USD', frequency: 'once', next_due_date: '2026-10-25', source: 'manual' }];
        mockProfile.row = profileRow({ manual_wallet_balance: 1000, wallet_balance: 1000 });
    });

    it.each([
        ['returns null', async () => null],
        ['rejects', async () => { throw new Error('offline'); }],
    ])('when the rate lookup %s the hero gets no fresh figure and the widget is not written', async (_l, impl) => {
        mockRate.impl = impl;
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const state = await settle();
        expect(state.data).toBeNull();
        expect(state.error).toMatch(/Unable to load your data/);
        expect(writeWidgetSnapshot).not.toHaveBeenCalled();
        errorSpy.mockRestore();
    });

    it('with a valid rate the converted bill is in the hero\'s bills', async () => {
        mockRate.impl = async () => 0.8;
        const state = await settle();
        expect(state.data).not.toBeNull();
        expect(state.data!.allowanceDetail?.breakdown?.bills).toEqual([{ name: 'Tuition', amount: 400, due: '2026-10-25' }]);
        expect(writeWidgetSnapshot).toHaveBeenCalled();
    });
});

describe('R4 + R5: the Monday line on the dashboard', () => {
    it('no saved allowance on this device: no line', async () => {
        const state = await settle();
        expect(state.data).not.toBeNull();
        expect(state.data!.lastWeek).toBeNull();
    });

    it('a saved £94.50 for last week: £24.50 kept, and a refund today does not move it', async () => {
        await AsyncStorage.setItem(RECORD_KEY, JSON.stringify({ current: { weekStartDay: LAST_WEEK, total: 94.5, currency: 'GBP' } }));
        const first = await settle();
        expect(first.data!.lastWeek).toEqual({ status: 'kept', amount: expect.closeTo(24.5, 6) });

        // A £100 card refund lands on Monday; cash is unchanged.
        mockTxns.rows = [...mockTxns.rows, { id: 'refund', amount: 100, category: 'Refund', created_at: new Date(2026, 9, 19, 10).toISOString(), currency_code: 'GBP' }];
        const after = await settle();
        expect(after.data!.lastWeek).toEqual({ status: 'kept', amount: expect.closeTo(24.5, 6) });

        // Today's total is saved alongside, tagged with its currency; last week's is kept.
        const saved = JSON.parse((await AsyncStorage.getItem(RECORD_KEY))!);
        expect(saved.previous).toEqual({ weekStartDay: LAST_WEEK, total: 94.5, currency: 'GBP' });
        expect(saved.current.currency).toBe('GBP');
    });

    it('a saved allowance in another currency, or in none, is not used', async () => {
        await AsyncStorage.setItem(RECORD_KEY, JSON.stringify({ current: { weekStartDay: LAST_WEEK, total: 94.5, currency: 'USD' } }));
        expect((await settle()).data!.lastWeek).toBeNull();
        await AsyncStorage.setItem(RECORD_KEY, JSON.stringify({ current: { weekStartDay: LAST_WEEK, total: 94.5 } }));
        expect((await settle()).data!.lastWeek).toBeNull();
    });

    it('after Convert at 1.25 the converted record reads $30.63 kept', async () => {
        mockProfile.row = profileRow({ currency_code: 'USD', currency_symbol: '$', monthly_income: 2500, income_amount: 2500, manual_wallet_balance: 250, wallet_balance: 250 });
        mockTxns.rows = Array.from({ length: 7 }, (_, j) => spend(new Date(2026, 9, 12 + j, 12), 12.5, 'USD'));
        await AsyncStorage.setItem(RECORD_KEY, JSON.stringify({ current: { weekStartDay: LAST_WEEK, total: 94.5 * 1.25, currency: 'USD' } }));
        const state = await settle();
        expect(state.data!.lastWeek?.status).toBe('kept');
        expect(state.data!.lastWeek!.amount).toBeCloseTo(30.625, 6);
    });
});
