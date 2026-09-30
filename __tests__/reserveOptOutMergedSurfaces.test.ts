/**
 * profiles.sts_reserve_basis = false ("don't reserve for my targets") against the
 * per-CYCLE goal hold and the shared input loader.
 *
 * The opt-out (reserveForTargets) was built against a per-day haircut; the goal
 * hold was rebuilt as a per-cycle amount taken out of the pool, and every
 * non-dashboard surface now feeds the engine through lib/safeToSpendInputs.ts.
 * These pin the four places the two designs meet:
 *   1. the engine subtracts NOTHING for an opted-out user in either mode (budget
 *      hold, cash hold, stretch haircut) yet still reports what targets ask;
 *   2. the shared loader carries the flag from loadGoalReserveInputs into the
 *      engine inputs, so Atlas / Solon / the pulse / the export honour it;
 *   3. the "why this number" rows never list a hold that was not taken;
 *   4. the priority weights still decide the size of the hold for a user who
 *      does reserve.
 */

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const mockLoadGoals = jest.fn();
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: (...args: unknown[]) => mockLoadGoals(...args),
}));

import { deriveSafeToSpend, type SafeToSpendProfile } from '../lib/safeToSpend';
import { withoutGoalReserve } from '../lib/goalReserve';
import { buildSafeToSpendBreakdown, breakdownPerDay } from '../lib/safeToSpendBreakdown';
import {
    buildSafeToSpendInputs,
    computeSafeToSpend,
    loadSafeToSpendInputs,
} from '../lib/safeToSpendInputs';

const NOW = new Date(2026, 6, 29, 12, 0, 0);
const goal = (over: Record<string, unknown> = {}) => ({
    id: 'g1',
    name: 'Festival',
    target_amount: 900,
    current_amount: 0,
    target_date: '2026-08-28',
    is_shared: false,
    currency_code: 'GBP',
    priority: 'high',
    created_at: '2026-06-01T00:00:00Z',
    ...over,
});

const budgetProfile: SafeToSpendProfile = {
    monthly_budget: 3000,
    monthly_income: 4000,
    pay_frequency: 'monthly',
    pay_day: 28,
    next_payday: '2026-08-28',
    working_days_only: false,
};
const stretchProfile: SafeToSpendProfile = {
    pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30,
};
const base = {
    totalLocked: 0, walletBalance: 3000, liquidCash: 3000, now: NOW, homeCurrency: 'GBP' as const,
};

describe('the engine, opted out, subtracts nothing in either mode', () => {
    it('budget mode: no pool hold, no cash hold, no per-day figure, allowance = the no-goals allowance', () => {
        const input = { ...base, profile: budgetProfile, transactions: [] };
        const without = deriveSafeToSpend({ ...input, goals: [] });
        const reserving = deriveSafeToSpend({ ...input, goals: [goal()] });
        const optedOut = deriveSafeToSpend({ ...input, goals: [goal()], reserveForTargets: false });

        expect(reserving.dailyAllowance).toBeLessThan(without.dailyAllowance);
        expect(reserving.goalHoldToday).toBeGreaterThan(0);

        expect(optedOut.dailyAllowance).toBe(without.dailyAllowance);
        expect(optedOut.safeToSpend).toBe(without.safeToSpend);
        expect(optedOut.projectedTomorrowAllowance).toBe(without.projectedTomorrowAllowance);
        expect(optedOut.goalReservePerDay).toBe(0);
        expect(optedOut.goalHoldToday).toBe(0);
        expect(optedOut.cashGoalHold).toBe(0);
        // Still REPORTED: what the targets would hold if switched back on.
        expect(optedOut.goalReserve.appliedTotal).toBeGreaterThan(0);
        expect(optedOut.goalReserve.lines).toHaveLength(1);
    });

    it('cash-bound budget mode: the unfunded cash hold is not taken either', () => {
        const input = { ...base, profile: budgetProfile, transactions: [], walletBalance: 200, liquidCash: 200 };
        const without = deriveSafeToSpend({ ...input, goals: [] });
        const reserving = deriveSafeToSpend({ ...input, goals: [goal()] });
        const optedOut = deriveSafeToSpend({ ...input, goals: [goal()], reserveForTargets: false });
        expect(reserving.cashGoalHold).toBeGreaterThan(0);
        expect(optedOut.cashGoalHold).toBe(0);
        expect(optedOut.dailyAllowance).toBe(without.dailyAllowance);
    });

    it('stretch mode: no per-day haircut', () => {
        const input = { ...base, profile: stretchProfile, transactions: [] };
        const without = deriveSafeToSpend({ ...input, goals: [] });
        const reserving = deriveSafeToSpend({ ...input, goals: [goal()] });
        const optedOut = deriveSafeToSpend({ ...input, goals: [goal()], reserveForTargets: false });
        expect(reserving.dailyAllowance).toBeLessThan(without.dailyAllowance);
        expect(optedOut.dailyAllowance).toBe(without.dailyAllowance);
        expect(optedOut.goalReservePerDay).toBe(0);
        expect(optedOut.goalReserve.appliedPerDay).toBeGreaterThan(0);
    });

    it('a user who does reserve still gets the priority-weighted hold (high holds more than low)', () => {
        const input = { ...base, profile: budgetProfile, transactions: [] };
        const high = deriveSafeToSpend({ ...input, goals: [goal({ priority: 'high' })] });
        const low = deriveSafeToSpend({ ...input, goals: [goal({ priority: 'low' })] });
        expect(high.goalHoldToday).toBeGreaterThan(low.goalHoldToday);
        expect(low.goalHoldToday).toBeGreaterThan(0);
    });
});

describe('the shared loader carries the opt-out into the engine inputs', () => {
    const profileRow = {
        monthly_income: 4000, monthly_budget: 3000, currency_code: 'GBP', pay_frequency: 'monthly',
        pay_day: 28, next_payday: '2026-08-28', working_days_only: false, stretch_horizon_days: 30,
        manual_wallet_balance: 3000, wallet_balance: 3000,
    };
    const client = {
        from: (table: string) => {
            const chain: any = {};
            for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or', 'limit']) chain[m] = () => chain;
            chain.single = () => Promise.resolve(table === 'profiles'
                ? { data: profileRow, error: null }
                : { data: [], error: null });
            chain.maybeSingle = () => Promise.resolve({ data: null, error: null });
            chain.then = (res: any, rej: any) => Promise.resolve({ data: [], error: null }).then(res, rej);
            return chain;
        },
    };
    const bundle = (reserveForTargets: boolean) => ({
        goals: [goal()], prefs: new Map(), reserveForTargets, contributions: [],
    });

    it.each([false, true])('loadSafeToSpendInputs passes reserveForTargets=%s through', async (flag) => {
        mockLoadGoals.mockResolvedValue(bundle(flag));
        const inputs = await loadSafeToSpendInputs(client as any, 'u1', { now: NOW });
        expect(inputs.reserveForTargets).toBe(flag);
    });

    it('so an opted-out user reads the same figure on every surface as with no goals at all', async () => {
        mockLoadGoals.mockResolvedValue(bundle(false));
        const optedOut = computeSafeToSpend(await loadSafeToSpendInputs(client as any, 'u1', { now: NOW }), NOW);
        mockLoadGoals.mockResolvedValue({ goals: [], prefs: new Map(), reserveForTargets: true, contributions: [] });
        const noGoals = computeSafeToSpend(await loadSafeToSpendInputs(client as any, 'u1', { now: NOW }), NOW);
        mockLoadGoals.mockResolvedValue(bundle(true));
        const reserving = computeSafeToSpend(await loadSafeToSpendInputs(client as any, 'u1', { now: NOW }), NOW);

        expect(optedOut.dailyAllowance).toBe(noGoals.dailyAllowance);
        expect(reserving.dailyAllowance).toBeLessThan(noGoals.dailyAllowance);
    });

    it('buildSafeToSpendInputs leaves the flag undefined (= reserve) when the caller has none', () => {
        const built = buildSafeToSpendInputs({
            profile: profileRow as any, transactions: [], subscriptions: [], bankAccounts: [],
        });
        expect(built.reserveForTargets).toBeUndefined();
        expect(buildSafeToSpendInputs({
            profile: profileRow as any, transactions: [], subscriptions: [], bankAccounts: [],
            reserveForTargets: false,
        }).reserveForTargets).toBe(false);
    });
});

describe('"why this number" never lists a hold that was not taken', () => {
    const input = { ...base, profile: budgetProfile, transactions: [], goals: [goal()] };

    it('a reserving user gets a goals row and the rows reconcile to the figure', () => {
        const r = deriveSafeToSpend(input);
        const b = buildSafeToSpendBreakdown(r);
        expect(b.rows.some(row => row.key === 'goals')).toBe(true);
        expect(breakdownPerDay(b)).toBeCloseTo(r.dailyAllowance, 6);
    });

    it('an opted-out user, read through withoutGoalReserve, has no goals row and still reconciles', () => {
        const r = withoutGoalReserve(deriveSafeToSpend({ ...input, reserveForTargets: false }));
        const b = buildSafeToSpendBreakdown(r);
        expect(b.rows.some(row => row.key === 'goals')).toBe(false);
        expect(breakdownPerDay(b)).toBeCloseTo(r.dailyAllowance, 6);
    });

    it('without the neutralising step the opted-out rows would NOT reconcile (why the step exists)', () => {
        const raw = deriveSafeToSpend({ ...input, reserveForTargets: false });
        const b = buildSafeToSpendBreakdown(raw);
        expect(b.rows.some(row => row.key === 'goals')).toBe(true);
        expect(breakdownPerDay(b)).toBeLessThan(raw.dailyAllowance);
    });
});
