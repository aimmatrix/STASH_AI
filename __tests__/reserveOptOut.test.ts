/**
 * A user who opted out of reserving for targets (profiles.sts_reserve_basis =
 * false) has NOTHING held back. So every surface that would claim a reservation
 * must stay quiet: the create-goal notice ("£X/day held back, £Y/day left"), its
 * Atlas seed, the pulse loader's flag, and the AI context's "days to goal at the
 * reservation pace". And the real allowance must be unchanged by the goal.
 */

jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const mockProfileRow = jest.fn();
jest.mock('../lib/supabase', () => {
    const chain = (table: string): any => {
        const c: any = {};
        for (const m of ['select', 'eq', 'is', 'order', 'gte', 'neq', 'single']) c[m] = () => c;
        c.maybeSingle = () => mockProfileRow();
        // Everything else resolves to an empty result set.
        c.then = (resolve: (v: unknown) => unknown) => resolve(
            table === 'profiles' ? mockProfileRow() : { data: [], error: null },
        );
        return c;
    };
    return { supabase: { from: chain, functions: { invoke: jest.fn() }, rpc: jest.fn() } };
});
jest.mock('../lib/goals', () => ({ fetchGoalPriorityPrefs: jest.fn().mockResolvedValue(new Map()) }));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, type AtlasFinancialContext } from '../lib/gemini_v2';
import { buildTargetReserveNotice } from '../lib/targetReserveNotice';
import { deriveSafeToSpend, type SafeToSpendProfile } from '../lib/safeToSpend';
import { loadGoalReserveInputs } from '../lib/goalReserveLoader';

const NOW = new Date(2026, 6, 29, 12, 0, 0);
const money = (n: number) => `£${n.toFixed(2)}`;
const targetGoal = {
    id: 'g1',
    name: 'Festival',
    target_amount: 900,
    current_amount: 0,
    target_date: '2026-08-28', // 30 days out
    is_shared: false,
    currency_code: 'GBP',
};
const noticeInputs = {
    goal: targetGoal,
    priority: 'high' as const,
    allowancePerDay: 100,
    existingReservePerDay: 0,
    now: NOW,
    homeCurrency: 'GBP',
    formatMoney: money,
    formatDate: (iso: string) => iso,
};

describe('create-goal reserve notice', () => {
    it('is built (with the held-back claim and Atlas seed) when reserving', () => {
        for (const flag of [undefined, true]) {
            const notice = buildTargetReserveNotice({ ...noticeInputs, reserveForTargets: flag });
            expect(notice).not.toBeNull();
            expect(notice!.atlasSeedKey).toBe('target_reserve_atlas_seed_ok');
            expect(notice!.appliedPerDay).toBeGreaterThan(0);
        }
    });

    it('is null for an opted-out user: no held-back claim, no reduced daily figure, no Atlas seed', () => {
        expect(buildTargetReserveNotice({ ...noticeInputs, reserveForTargets: false })).toBeNull();
        // Even a target that would be flagged unreachable says nothing.
        expect(buildTargetReserveNotice({
            ...noticeInputs, allowancePerDay: 10, reserveForTargets: false,
        })).toBeNull();
    });
});

describe('the real allowance for an opted-out user', () => {
    const profile: SafeToSpendProfile = {
        monthly_budget: 3000, monthly_income: 4000, pay_frequency: 'monthly',
        pay_day: 28, next_payday: '2026-08-28', working_days_only: false,
    };
    const base = {
        profile, transactions: [], totalLocked: 0, walletBalance: 3000, liquidCash: 3000,
        now: NOW, homeCurrency: 'GBP' as const,
    };

    it('is unchanged by the new goal and nothing is reported as held back', () => {
        const without = deriveSafeToSpend({ ...base, goals: [] });
        const optedOut = deriveSafeToSpend({ ...base, goals: [targetGoal], reserveForTargets: false });
        const reserving = deriveSafeToSpend({ ...base, goals: [targetGoal] });
        expect(optedOut.dailyAllowance).toBe(without.dailyAllowance);
        expect(optedOut.goalReservePerDay).toBe(0);
        expect(reserving.dailyAllowance).toBeLessThan(without.dailyAllowance);
    });
});

describe('pulse loader inputs', () => {
    it('carries the opt-out through so the creation flow can read it', async () => {
        mockProfileRow.mockResolvedValue({ data: { sts_reserve_basis: false }, error: null });
        const inputs = await loadGoalReserveInputs('u1');
        expect(inputs.reserveForTargets).toBe(false);
    });
});

describe('AI context', () => {
    const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;
    const inDays = (n: number) => {
        const d = new Date(Date.now() + n * 86_400_000);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const ctx = (over: Partial<AtlasFinancialContext>): AtlasFinancialContext => ({
        user_name: 'Sam', wallet_balance: 500, monthly_income: 2000, currency_symbol: '£',
        currency_code: 'GBP', region: 'GB', safe_to_spend_today: 20, true_safe_to_spend: 20,
        spent_this_month: 100, total_locked_in_pots: 0, upcoming_obligations_total: 0, pots: [],
        goals: [{
            name: 'Festival', target_amount: 900, current_amount: 0, target_date: inDays(30),
            priority: 'high', is_shared: false,
        }],
        upcoming_obligations: [], all_obligations: [], financial_personality: null,
        ...over,
    });
    const sent = async (c: AtlasFinancialContext) => {
        await getAtlasResponse([], c, 'how is my festival fund?');
        const req = invokeMock.mock.calls[invokeMock.mock.calls.length - 1][1] as { body: { payload: { contextJSON: string } } };
        return JSON.parse(req.body.payload.contextJSON);
    };
    beforeEach(() => {
        invokeMock.mockReset();
        invokeMock.mockResolvedValue({ data: { result: '{"type":"chat","text_reply":"ok"}' }, error: null } as any);
    });

    it('quotes the reservation pace for a user who reserves', async () => {
        const goal = (await sent(ctx({}))).goals[0];
        expect(goal.days_to_goal_at_current_pace).not.toBeNull();
        expect(goal.days_to_goal_at_current_pace).toBeGreaterThan(0);
    });

    it('does not claim a reservation pace for an opted-out user', async () => {
        const goal = (await sent(ctx({ reserve_for_targets: false }))).goals[0];
        expect(goal.days_to_goal_at_current_pace).toBeNull();
        // Everything descriptive about the deadline is still there.
        expect(goal.weekly_save_needed).toBeTruthy();
    });
});
