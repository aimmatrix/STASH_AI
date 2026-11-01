// Stress I: load. How heavy are plans?
//   * the engine with 60 plans + 20,000 transactions per derive (warm, median of 25);
//   * buildPlanState (replay, offer tip, yesterday's result) over the same history;
//   * how many supabase calls loadSafeToSpendInputs and the dashboard hook issue per
//     refresh, split into "what plans added" and everything else.
// The numbers are printed and bounded loosely (CI machines vary); the call COUNTS are
// exact: plans may add one read of spend_plans, and at most one older-transactions read.

jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));

const mockCalls: Record<string, number> = {};
const mockTxnReads: { gte?: string; lt?: string }[] = [];
const mockPlans = { rows: [] as unknown[] };
const mockProfile = { row: {} as Record<string, unknown> };
const mockCount = (name: string): void => { mockCalls[name] = (mockCalls[name] ?? 0) + 1; };

jest.mock('../../lib/supabase', () => {
    const chainFor = (table: string, result: () => unknown) => {
        const q: { gte?: string; lt?: string } = {};
        const b: any = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') {
                    return (res: any, rej: any) => {
                        if (table === 'transactions') mockTxnReads.push(q);
                        return Promise.resolve({ data: result(), error: null }).then(res, rej);
                    };
                }
                if (prop === 'single') return () => Promise.resolve({ data: result(), error: null });
                if (prop === 'maybeSingle') return () => Promise.resolve({ data: table === 'profiles' ? { last_credited_payday: null } : null, error: null });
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
            from: jest.fn((table: string) => {
                mockCount(table);
                return chainFor(table, () => (table === 'profiles' ? mockProfile.row : table === 'spend_plans' ? mockPlans.rows : []));
            }),
            rpc: jest.fn(() => { mockCount('rpc'); return Promise.resolve({ data: null, error: null }); }),
            channel: jest.fn(() => { const ch: any = { on: () => ch, subscribe: () => ch }; return ch; }),
            removeChannel: jest.fn(),
            functions: { invoke: jest.fn(() => { mockCount('functions.invoke'); return Promise.resolve({ data: null, error: null }); }) },
        },
    };
});
jest.mock('../../lib/offlineQueue', () => ({
    getQueue: jest.fn().mockResolvedValue([]),
    getCachedDashboardData: jest.fn().mockResolvedValue(null),
    cacheDashboardData: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../lib/subscriptionDetector', () => ({ getUpcomingSubscriptionTotal: jest.fn().mockResolvedValue(0) }));
jest.mock('../../lib/goalReserveLoader', () => ({ loadGoalReserveInputs: jest.fn().mockResolvedValue({ goals: [], prefs: {} }) }));
jest.mock('../../lib/exchangeRates', () => ({
    hydrateRateCache: jest.fn().mockResolvedValue(undefined),
    peekRates: jest.fn().mockReturnValue(null),
    getExchangeRate: jest.fn().mockResolvedValue(1),
}));
jest.mock('../../lib/notificationService', () => ({
    scheduleBankTransactionNotification: jest.fn().mockResolvedValue(undefined),
    scheduleBudgetWarning: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../lib/currencyAggregation', () => ({ useExchangeRates: () => ({ rates: null, loading: false }) }));
jest.mock('../../lib/bankNetWorth', () => ({
    computeBankNetWorth: jest.fn(() => ({ liquidMajor: 0, creditDebtMajor: 0, needsFx: false, fullyConverted: true })),
}));
jest.mock('../../lib/widgetSnapshot', () => ({ writeWidgetSnapshot: jest.fn().mockResolvedValue(undefined), setWidgetBillsUnresolved: jest.fn() }));

import { renderHook, waitFor } from '@testing-library/react-native';
import { useDashboardData } from '../../hooks/useDashboardData';
import { supabase } from '../../lib/supabase';
import { deriveSafeToSpend, type PlannedDay, type SafeToSpendTxn } from '../../lib/safeToSpend';
import { loadSafeToSpendInputs } from '../../lib/safeToSpendInputs';
import { buildPlanState, type SpendPlanRow } from '../../lib/spendPlans';
import { expense, keyFromNumber, localAt, localNumber, Rng, RANGE_START } from './plansStressKit';

const ALL_TIMERS_REAL = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'] as const;
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const report: Record<string, unknown> = {};

const profile = { monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-11-01', working_days_only: false, stretch_horizon_days: 30, manual_wallet_balance: 5000, wallet_balance: 5000 };

describe('I. engine and plan state under load', () => {
    const NOW = localAt(RANGE_START + 70, 15);                      // mid-cycle
    const rng = new Rng(777);
    const todayNum = localNumber(NOW);
    const txns: SafeToSpendTxn[] = Array.from({ length: 20_000 }, () => expense(localAt(todayNum - rng.int(0, 400), rng.int(0, 14), rng.int(0, 59)), rng.money(0.5, 80), { category: rng.pick(['Food', 'Shopping', 'Entertainment', 'Groceries']) }));
    const plans: PlannedDay[] = Array.from({ length: 60 }, (_, i) => ({ date: keyFromNumber(todayNum + (i % 25) - 5), amount: rng.money(1, 60), id: `p${i}` }));   // duplicates, past and future
    const inputs = { profile: { ...profile, next_payday: undefined, pay_day: 1 }, transactions: txns, totalLocked: 0, walletBalance: 5000, homeCurrency: 'GBP', now: NOW, liquidCash: 5000, plannedDays: plans };

    it('deriveSafeToSpend with 60 plans + 20,000 transactions', () => {
        for (let i = 0; i < 5; i++) deriveSafeToSpend(inputs);                                // warm up
        const withPlans: number[] = []; const without: number[] = [];
        for (let i = 0; i < 25; i++) {
            let t = performance.now(); deriveSafeToSpend(inputs); withPlans.push(performance.now() - t);
            t = performance.now(); deriveSafeToSpend({ ...inputs, plannedDays: [] }); without.push(performance.now() - t);
        }
        report.deriveMsWith60Plans = Number(median(withPlans).toFixed(2));
        report.deriveMsWithoutPlans = Number(median(without).toFixed(2));
        // The plan transform itself is O(plans): it must not be what costs time (a loose bound: CI machines vary).
        expect(median(withPlans) - median(without)).toBeLessThan(25);
        expect(median(withPlans)).toBeLessThan(500);
    });

    it('buildPlanState (replay, tip, yesterday) over the same history', () => {
        const r = deriveSafeToSpend(inputs);
        const rows: SpendPlanRow[] = [
            { id: 'cb', kind: 'comeback', day: keyFromNumber(todayNum - 10), ends_on: keyFromNumber(todayNum + 10), amount: 10, daily_amount: 8, normal_daily: 10, label: null, currency_code: 'GBP', source: 'hero', status: 'active' },
            ...plans.map((p, i): SpendPlanRow => ({ id: `r${i}`, kind: 'big_day', day: p.date, ends_on: null, amount: p.amount, daily_amount: null, normal_daily: null, label: 'x', currency_code: 'GBP', source: 'manual', status: 'active' })),
        ];
        const run = () => buildPlanState({ result: r, rows, transactions: txns, subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: false, now: NOW });
        for (let i = 0; i < 3; i++) run();
        const times: number[] = [];
        for (let i = 0; i < 15; i++) { const t = performance.now(); run(); times.push(performance.now() - t); }
        report.buildPlanStateMs = Number(median(times).toFixed(2));
        expect(median(times)).toBeLessThan(500);
    });
});

describe('I. supabase calls per refresh', () => {
    const NOW = new Date(2026, 9, 14, 12, 0, 0);               // Wed 14 Oct 2026

    it('loadSafeToSpendInputs: one spend_plans read, no older-transactions read when the window already reaches back', async () => {
        for (const k of Object.keys(mockCalls)) delete mockCalls[k];
        mockTxnReads.length = 0;
        mockPlans.rows = [];
        mockProfile.row = profile;
        await loadSafeToSpendInputs(supabase as never, 'user-1', { now: NOW });
        report.loaderCallsNoComeback = { ...mockCalls, transactionsReads: mockTxnReads.length };
        expect(mockCalls.spend_plans).toBe(1);
        expect(mockTxnReads.filter(q => q.lt !== undefined)).toEqual([]);
    });

    it('loadSafeToSpendInputs: a comeback that began before the window adds exactly one older-transactions read', async () => {
        for (const k of Object.keys(mockCalls)) delete mockCalls[k];
        mockTxnReads.length = 0;
        mockPlans.rows = [{ id: 'cb', kind: 'comeback', day: '2026-08-02', ends_on: '2026-11-01', amount: '10', daily_amount: '8', normal_daily: '10', label: null, currency_code: 'GBP', source: 'hero', status: 'active' }];
        await loadSafeToSpendInputs(supabase as never, 'user-1', { now: NOW });
        report.loaderCallsOldComeback = { ...mockCalls, transactionsReads: mockTxnReads.length, olderReads: mockTxnReads.filter(q => q.lt !== undefined).length };
        expect(mockCalls.spend_plans).toBe(1);
        expect(mockTxnReads.filter(q => q.lt !== undefined)).toHaveLength(1);
    });

    it('the dashboard hook: one refresh reads spend_plans once (and at most one older-transactions read)', async () => {
        jest.useFakeTimers({ now: NOW, doNotFake: [...ALL_TIMERS_REAL] });
        for (const k of Object.keys(mockCalls)) delete mockCalls[k];
        mockTxnReads.length = 0;
        mockPlans.rows = [{ id: 'cb', kind: 'comeback', day: '2026-08-02', ends_on: '2026-11-01', amount: '10', daily_amount: '8', normal_daily: '10', label: null, currency_code: 'GBP', source: 'hero', status: 'active' }];
        mockProfile.row = { ...profile, currency_symbol: '£', income_amount: 2000, last_income_processed_at: null, primary_intent: 'General', next_payday: '2026-11-01' };
        const hook = renderHook(() => useDashboardData());
        await waitFor(() => expect(hook.result.current.data).not.toBeNull(), { timeout: 4000 });
        const total = Object.values(mockCalls).reduce((t, n) => t + n, 0);
        report.dashboardCalls = { ...mockCalls, total, transactionsReads: mockTxnReads.length, olderReads: mockTxnReads.filter(q => q.lt !== undefined).length };
        expect(mockCalls.spend_plans).toBe(1);
        expect(mockTxnReads.filter(q => q.lt !== undefined).length).toBeLessThanOrEqual(1);
        jest.useRealTimers();
    });
});

afterAll(() => {
    console.log('plansStressLoad', JSON.stringify(report));
});
