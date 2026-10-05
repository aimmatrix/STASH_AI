/**
 * Voice Solon's context (lib/atlasContext.ts buildAtlasContext) carries the same
 * safe-to-spend plan fields text Atlas does (lib/atlasPlansContext.ts): the planned
 * days, the room to plan today, the usual daily number, the running comeback and
 * whether plans exist at all. Run end to end here through the shared loader, so a
 * planned day read from `spend_plans` reaches the model, an unreadable table does not
 * break the context, and a failed runway read sends NOTHING (unknown is omitted).
 *
 * The clock is pinned to Fri 18 Sep 2026 at noon (only Date is faked): the pay day
 * is the 25th, so there are 7 days to payday and 19 Sep is a planned day inside them.
 */

jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));
jest.mock('../lib/wallet', () => ({
    manualWalletFromProfile: jest.fn(() => 1200),
}));
const mockLoadActiveRunwayState = jest.fn();
jest.mock('../lib/runwayStore', () => ({
    ...jest.requireActual('../lib/runwayStore'),
    loadActiveRunwayState: (...a: unknown[]) => mockLoadActiveRunwayState(...a),
}));

const mockProfile = {
    monthly_income: 2000,
    monthly_budget: 900,
    manual_wallet_balance: 1200,
    wallet_balance: 1200,
    currency_symbol: '£',
    currency_code: 'GBP',
    region: 'GB',
    full_name: 'Amina Test',
    pay_day: 25,
    next_payday: null,
    working_days_only: false,
    pay_frequency: 'monthly',
    stretch_horizon_days: 30,
    income_mode: null,
};

let mockPlanRows: Record<string, unknown>[] = [];
let mockPlansTableFails = false;
let mockTransactions: Record<string, unknown>[] = [];

jest.mock('../lib/supabase', () => {
    const makeChain = (table: string) => {
        const result = () => {
            if (table === 'profiles') return { data: mockProfile, error: null };
            if (table === 'spend_plans') {
                return mockPlansTableFails
                    ? { data: null, error: { code: '42P01', message: 'relation "spend_plans" does not exist' } }
                    : { data: mockPlanRows, error: null };
            }
            if (table === 'transactions') return { data: mockTransactions, error: null };
            return { data: [], error: null };
        };
        const chain: any = {};
        for (const m of ['select', 'eq', 'gte', 'lt', 'lte', 'gt', 'order', 'neq', 'is', 'or', 'in', 'not', 'limit', 'filter']) {
            chain[m] = jest.fn(() => chain);
        }
        chain.single = jest.fn(() => Promise.resolve(result()));
        chain.maybeSingle = jest.fn(() => Promise.resolve({ data: null, error: null }));
        chain.then = (res: any, rej: any) => Promise.resolve(result()).then(res, rej);
        return chain;
    };
    return {
        supabase: {
            functions: { invoke: jest.fn() },
            from: jest.fn((table: string) => makeChain(table)),
            auth: { getUser: jest.fn(), getSession: jest.fn(async () => ({ data: { session: null } })) },
            rpc: jest.fn(async () => ({ data: null, error: null })),
        },
    };
});

import { buildAtlasContext } from '../lib/atlasContext';
import { readPlansContext } from '../supabase/functions/_shared/purchaseCheck';

const planRow = (over: Record<string, unknown>) => ({
    id: 'p1', kind: 'big_day', day: '2026-09-19', ends_on: null, amount: 60, daily_amount: null, normal_daily: null,
    label: 'Night out', currency_code: 'GBP', source: 'atlas', status: 'active', ...over,
});

describe('buildAtlasContext: plan fields', () => {
    beforeEach(() => {
        jest.useFakeTimers({
            now: new Date(2026, 8, 18, 12, 0, 0),
            // Only the clock: the mocked reads resolve on microtasks and must keep running.
            doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'performance'],
        });
        mockPlanRows = [];
        mockPlansTableFails = false;
        mockTransactions = [];
        mockLoadActiveRunwayState.mockReset();
        mockLoadActiveRunwayState.mockResolvedValue(null);
    });
    afterEach(() => { jest.useRealTimers(); });

    it('nothing planned: supported, an empty list, the usual number and the room for today', async () => {
        const ctx = await buildAtlasContext('user-1');
        expect(ctx.plans_supported).toBe(true);
        expect(ctx.planned_days).toEqual([]);
        expect(ctx.usual_daily).toBeGreaterThan(0);
        // With no plan, the usual number IS today's allowance.
        expect(ctx.usual_daily).toBeCloseTo(ctx.daily_allowance as number, 8);
        expect(ctx.plan_room_today).toBeGreaterThan(ctx.usual_daily as number);
        expect(ctx).not.toHaveProperty('comeback');
    });

    it('a planned day reaches the model, and today\'s number stays plan-aware while "usual" stays plan-less', async () => {
        mockPlanRows = [planRow({ day: '2026-09-18', amount: 80, label: 'Birthday' }), planRow({ id: 'p2', day: '2026-09-21', amount: 50, label: null })];
        const ctx = await buildAtlasContext('user-1');

        expect(ctx.planned_days).toEqual([
            { date: '2026-09-18', label: 'Birthday', amount: 80 },
            { date: '2026-09-21', label: null, amount: 50 },
        ]);
        expect(ctx.daily_allowance).toBeCloseTo(80, 8);
        expect(ctx.usual_daily).toBeLessThan(80);
        // The server reads exactly this off the payload.
        expect(readPlansContext({ ...ctx })?.planned_days).toHaveLength(2);
    });

    it('a running comeback is carried as day / of / kept', async () => {
        mockPlanRows = [planRow({ id: 'cb', kind: 'comeback', day: '2026-09-17', ends_on: '2026-09-24', amount: 20, daily_amount: 25, label: null })];
        const ctx = await buildAtlasContext('user-1');
        // 17 Sep (day 1) is behind us with nothing spent, so it was kept; today (18 Sep) is day 2 of 8.
        expect(ctx.comeback).toEqual({ day: 2, of: 8, kept: 1, daily_amount: 25 });
    });

    it('a runway user is unsupported, and the runway wins over any plan', async () => {
        mockPlanRows = [planRow({})];
        mockLoadActiveRunwayState.mockResolvedValue({
            runway: { status: 'active', reason: null },
            currency: 'GBP', totalDays: 10, dayIndex: 2, daysLeft: 9, available: 200, remaining: 150,
            reservedForBills: 0, spendableRemaining: 150, todaySafeToSpend: 12, dailyAllowance: 20, everydaySpentToday: 8,
        });
        const ctx = await buildAtlasContext('user-1');
        expect(ctx.plans_supported).toBe(false);
        for (const key of ['planned_days', 'plan_room_today', 'usual_daily', 'comeback']) expect(ctx).not.toHaveProperty(key);
    });

    it('a runway read that FAILS sends no plan fields at all (unknown, not "supported")', async () => {
        mockPlanRows = [planRow({})];
        mockLoadActiveRunwayState.mockRejectedValue(new Error('runways down'));
        const ctx = await buildAtlasContext('user-1');
        for (const key of ['planned_days', 'plan_room_today', 'usual_daily', 'comeback', 'plans_supported']) expect(ctx).not.toHaveProperty(key);
    });

    it('a database without the spend_plans table behaves as "no plans": the context still builds', async () => {
        mockPlansTableFails = true;
        const ctx = await buildAtlasContext('user-1');
        expect(ctx.plans_supported).toBe(true);
        expect(ctx.planned_days).toEqual([]);
        // The missing table is not a failed read of anything the figure depends on.
        expect(ctx.safe_to_spend_today).not.toBeNull();
        expect(ctx.data_incomplete_fields).not.toContain('safe_to_spend_today');
    });
});
