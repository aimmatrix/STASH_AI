/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// The dashboard hook's plan wiring (hooks/useDashboardData.ts, 2026-10-01): it reads
// `spend_plans` through the shared loader, feeds the engine its plannedDays, and
// exposes the raw rows plus what the plan UI needs (planDetail) on the data.
//   • the hero's number is the PLAN-AWARE one and the why-sheet carries the plan row;
//   • a MISSING TABLE = no plans, the plain number; any OTHER failed plans read fails CLOSED
//     like the strict transactions / profile reads (the hero's "unavailable" state, never a
//     number computed as if no plan existed);
//   • a comeback that finished on payday, or a planned day that was the last day of
//     the month, read days BEFORE the dashboard's usual transaction window — the hook
//     fetches just those older rows so the tally and the morning-after line are right.
// Only Date is faked (so waitFor still works); Europe/London is pinned.

jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn().mockResolvedValue([]),
    getEventsAsync: jest.fn().mockResolvedValue([]),
    requestCalendarPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
    EntityTypes: { EVENT: 'event' },
}));

const mockProfile = { row: {} as Record<string, unknown> };
const mockPlanResult = { value: { data: [] as unknown[], error: null as null | { code: string; message: string } } };
const mockTxns = { rows: [] as { amount: number; category: string; created_at: string; id: string }[] };
const mockTxnQueries: { cols: string; gte?: string; lt?: string }[] = [];
const mockOlderRead = { fails: false };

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
        const b: any = {
            select: () => b,
            eq: () => b,
            single: () => Promise.resolve({ data: mockProfile.row, error: null }),
            maybeSingle: () => Promise.resolve({ data: { last_credited_payday: null }, error: null }),
        };
        return b;
    };
    const plansBuilder = () => {
        const b: any = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') return (res: any, rej: any) => Promise.resolve(mockPlanResult.value).then(res, rej);
                return () => b;
            },
        });
        return b;
    };
    const txnBuilder = () => {
        const q: { cols: string; gte?: string; lt?: string } = { cols: '' };
        const b: any = new Proxy({}, {
            get(_t, prop) {
                if (prop === 'then') {
                    return (res: any, rej: any) => {
                        mockTxnQueries.push(q);
                        if (mockOlderRead.fails && q.lt !== undefined) {
                            return Promise.resolve({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } }).then(res, rej);
                        }
                        const rows = mockTxns.rows.filter(r => (!q.gte || r.created_at >= q.gte) && (!q.lt || r.created_at < q.lt));
                        return Promise.resolve({ data: rows, error: null }).then(res, rej);
                    };
                }
                return (...args: unknown[]) => {
                    if (prop === 'select') q.cols = String(args[0]);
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
                    : table === 'spend_plans' ? plansBuilder()
                        : table === 'transactions' ? txnBuilder()
                            : generic),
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
jest.mock('../lib/exchangeRates', () => ({
    hydrateRateCache: jest.fn().mockResolvedValue(undefined),
    peekRates: jest.fn().mockReturnValue(null),
    getExchangeRate: jest.fn().mockResolvedValue(1),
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

import { renderHook, waitFor } from '@testing-library/react-native';
import { useDashboardData } from '../hooks/useDashboardData';

const ALL_TIMERS_REAL = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'] as const;

function freezeNow(now: Date) {
    jest.useFakeTimers({ now, doNotFake: [...ALL_TIMERS_REAL] });
}

const profileRow = (nextPayday: string) => ({
    monthly_income: 2000, income_amount: 2000, currency_symbol: '£', currency_code: 'GBP', monthly_budget: 900,
    next_payday: nextPayday, last_income_processed_at: null, pay_day: 1, working_days_only: false,
    primary_intent: 'General', manual_wallet_balance: 5000, wallet_balance: 5000, pay_frequency: 'monthly', stretch_horizon_days: 30,
});

let txnId = 0;
const spend = (when: Date, amount: number, category = 'Other') =>
    ({ id: `t${++txnId}`, amount: -amount, category, created_at: when.toISOString() });

const plan = (over: Record<string, unknown>) => ({
    id: 'p', kind: 'big_day', day: '2026-09-18', ends_on: null, amount: '60.00', daily_amount: null, normal_daily: null,
    label: 'Night out', currency_code: 'GBP', source: 'manual', status: 'active', ...over,
});

async function load() {
    const hook = renderHook(() => useDashboardData());
    await waitFor(() => expect(hook.result.current.data).not.toBeNull(), { timeout: 4000 });
    return hook.result.current.data!;
}

beforeEach(() => {
    mockTxns.rows = [];
    mockTxnQueries.length = 0;
    mockOlderRead.fails = false;
    mockPlanResult.value = { data: [], error: null };
    txnId = 0;
});
afterEach(() => { jest.useRealTimers(); });

describe('mid-cycle: a plan today, yesterday\'s plan and a comeback in progress', () => {
    const NOW = new Date(2026, 8, 18, 12, 0, 0);      // Fri 18 Sep, 13 days to 1 Oct
    beforeEach(() => {
        freezeNow(NOW);
        mockProfile.row = profileRow('2026-10-01');
        mockPlanResult.value = {
            error: null,
            data: [
                plan({ id: 'today', day: '2026-09-18', amount: '60.00' }),
                plan({ id: 'yday', day: '2026-09-17', amount: '40.00', label: 'Dinner' }),
                plan({ id: 'cb', kind: 'comeback', day: '2026-09-10', ends_on: '2026-09-29', amount: '15.00', daily_amount: '20.00', label: null }),
            ],
        };
        mockTxns.rows = [spend(new Date(2026, 8, 17, 21), 31), spend(new Date(2026, 8, 12, 12), 5), spend(new Date(2026, 8, 18, 9), 8)];
    });

    it('the hero is plan-aware, the rows and the plan state ride on the data', async () => {
        const data = await load();
        expect(data.dailyAllowance).toBeCloseTo(60, 6);
        expect(data.safeToSpend).toBeCloseTo(52, 6);                 // £60 planned − £8 spent today
        expect(data.spendPlans?.map(r => r.id).sort()).toEqual(['cb', 'today', 'yday']);
        expect(data.activeComeback?.id).toBe('cb');
        expect(data.yesterdayBigDay?.id).toBe('yday');
        expect(data.planDetail?.supported).toBe(true);
        expect(data.planDetail?.plannedToday).toMatchObject({ amount: 60, label: 'Night out', id: 'today' });
        expect(data.planDetail?.plansAhead).toEqual([]);
        expect(data.planDetail?.allowanceWithoutPlans).toBeLessThan(60);
        expect(data.planDetail?.planAdjustment).toBeCloseTo(60 - (data.planDetail?.allowanceWithoutPlans as number), 8);
    });

    it('the morning-after result and the comeback replay come from this same data', async () => {
        const data = await load();
        expect(data.planDetail?.yesterdayBigDayResult).toEqual({ kind: 'under', spent: 31, diff: 9 });
        expect(data.planDetail?.comebackProgress).toMatchObject({ started: true, dayIndex: 9, totalDays: 20, finished: false });
    });

    it('the why-sheet carries the reconciling plan row', async () => {
        const data = await load();
        const b = data.allowanceDetail?.breakdown;
        expect(b?.plan).toMatchObject({ kind: 'planned_today', label: '{label} plan', planLabel: 'Night out' });
        expect((b?.perDayBeforePlan as number) + (b?.plan?.amount as number)).toBeCloseTo(60, 6);
    });

    it('no older transactions are fetched when the window already reaches back far enough', async () => {
        await load();
        expect(mockTxnQueries.filter(q => q.lt !== undefined)).toEqual([]);
    });
});

// Stress B (seed 10000009): every remaining day planned (the planned last day) leaves no
// ordinary day, so the hero's trend arrow had nothing like-for-like and read "down" on plan.
describe('the planned last day of the cycle: no trend arrow', () => {
    const NOW = new Date(2026, 8, 30, 12, 0, 0);      // Wed 30 Sep: payday is 1 Oct, one day left
    beforeEach(() => {
        freezeNow(NOW);
        mockProfile.row = profileRow('2026-10-01');
        mockTxns.rows = [spend(new Date(2026, 8, 29, 20), 12)];
    });

    it('no yesterday figure is passed when today is the only day and it is planned (the arrow is hidden)', async () => {
        mockPlanResult.value = { error: null, data: [plan({ id: 'last', day: '2026-09-30', amount: '40.00', label: 'Payday eve' })] };
        const data = await load();
        expect(data.planDetail?.plannedToday).toMatchObject({ id: 'last', amount: 40 });
        expect(data.yesterdayAllowance).toBeUndefined();
    });

    it('without the plan the arrow keeps both sides, exactly as before', async () => {
        mockPlanResult.value = { error: null, data: [] };
        const data = await load();
        expect(typeof data.yesterdayAllowance).toBe('number');
        expect(typeof data.trendAllowance).toBe('number');
    });
});

describe('the plans read: a missing table is "no plans"; any other failure fails CLOSED', () => {
    const NOW = new Date(2026, 8, 18, 12, 0, 0);
    beforeEach(() => {
        freezeNow(NOW);
        mockProfile.row = profileRow('2026-10-01');
        mockTxns.rows = [spend(new Date(2026, 8, 17, 21), 31)];
    });

    it('a missing table reads as no plans: the plain number, byte for byte', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        mockPlanResult.value = { data: [], error: { code: 'PGRST205', message: 'Could not find the table' } };
        const missing = await load();
        mockPlanResult.value = { data: [], error: null };
        const none = await load();
        expect(missing.spendPlans).toEqual([]);
        expect(missing.planDetail?.plannedToday).toBeNull();
        expect(missing.activeComeback).toBeNull();
        expect(missing.allowanceDetail?.breakdown.plan).toBeNull();
        expect(missing.dailyAllowance).toBeCloseTo(none.dailyAllowance, 10);
        expect(missing.safeToSpend).toBeCloseTo(none.safeToSpend, 10);
        warn.mockRestore();
    });

    it.each([
        ['an RLS / permission error', { code: '42501', message: 'permission denied for table spend_plans' }],
        ['a timeout', { code: '57014', message: 'canceling statement due to statement timeout' }],
    ])('%s: NO fresh number is built (a £60 plan ahead must not read as "no plans"); the hero shows its unavailable state', async (_label, error) => {
        const err = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        // A plan really is ahead: dropping it would overstate every other day.
        mockPlanResult.value = { data: [plan({ id: 'ahead', day: '2026-09-22', amount: '60.00' })], error };
        const hook = renderHook(() => useDashboardData());
        await waitFor(() => expect(hook.result.current.error).toBeTruthy(), { timeout: 4000 });
        expect(hook.result.current.data).toBeNull();
        err.mockRestore();
    });
});

describe('the plan history read: a failure withholds the tally instead of showing a wrong one', () => {
    const NOW = new Date(2026, 10, 1, 9, 0, 0);        // Sun 1 Nov: the comeback began before the window
    beforeEach(() => {
        freezeNow(NOW);
        mockProfile.row = profileRow('2026-12-01');
        mockPlanResult.value = {
            error: null,
            data: [plan({ id: 'cb', kind: 'comeback', day: '2026-10-20', ends_on: '2026-10-31', amount: '15.00', daily_amount: '20.00', label: null })],
        };
        mockTxns.rows = [spend(new Date(2026, 9, 22, 20), 60)];
    });

    it('the older read FAILS: the hero still loads, the day count stays, kept / missed / the dots are withheld', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        mockOlderRead.fails = true;
        const data = await load();
        expect(data.planDetail?.comebackProgress).toMatchObject({ finished: true, totalDays: 12, tallyKnown: false, kept: 0, missed: 0, dots: [] });
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it('the older read WORKS: the same state carries the real tally', async () => {
        const data = await load();
        expect(data.planDetail?.comebackProgress).toMatchObject({ totalDays: 12, kept: 11, missed: 1 });
        expect(data.planDetail?.comebackProgress?.tallyKnown).toBeUndefined();
    });
});

describe('the morning of payday: the comeback and the planned day sit BEFORE the usual window', () => {
    const NOW = new Date(2026, 10, 1, 9, 0, 0);        // Sun 1 Nov: window starts Mon 26 Oct (the week), not 20 Oct
    beforeEach(() => {
        freezeNow(NOW);
        mockProfile.row = profileRow('2026-12-01');
        mockPlanResult.value = {
            error: null,
            data: [
                plan({ id: 'cb', kind: 'comeback', day: '2026-10-20', ends_on: '2026-10-31', amount: '15.00', daily_amount: '20.00', label: null }),
                plan({ id: 'last', day: '2026-10-31', amount: '50.00', label: 'Halloween' }),
            ],
        };
        // £60 on 22 Oct (over that day's £24) and £44 on the planned 31 Oct — all before 26 Oct / on the last day.
        mockTxns.rows = [spend(new Date(2026, 9, 22, 20), 60), spend(new Date(2026, 9, 31, 22), 44)];
    });

    it('fetches only the older rows it needs, and the tally counts them: 11 of 12 days kept', async () => {
        const data = await load();
        const older = mockTxnQueries.filter(q => q.lt !== undefined);
        expect(older).toHaveLength(1);
        // From the comeback's first day (20 Oct local midnight) up to the dashboard's own window start.
        expect(older[0].gte).toBe(new Date(2026, 9, 20).toISOString());
        expect(older[0].lt).toBe(new Date(2026, 9, 26).toISOString());
        expect(data.planDetail?.comebackProgress).toMatchObject({ finished: true, finishedYesterday: true, totalDays: 12, kept: 11, missed: 1 });
    });

    it('yesterday (31 Oct) was the planned day: its result reads the real spend, not "nothing logged"', async () => {
        const data = await load();
        expect(data.yesterdayBigDay?.id).toBe('last');
        expect(data.planDetail?.yesterdayBigDayResult).toEqual({ kind: 'under', spent: 44, diff: 6 });
    });
});
