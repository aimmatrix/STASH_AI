/**
 * Atlas / Solon must quote the pace the safe-to-spend ENGINE actually holds for
 * a goal, not the pace the goal asks for.
 *
 * `lines[i].holdTotal` / `reservedPerDay` on the engine's goalReserve result are
 * each goal's ask BEFORE the cap; the engine takes off only `appliedTotal` /
 * `appliedPerDay` (holdScale = applied / requested). Feeding the raw line into
 * `goal_hold_per_day` made Atlas say £100/day was held when the headline lost
 * £10/day, and overstated `days_to_goal_at_current_pace`. `heldPerDayByGoal`
 * applies the scale; both context builders (voice: lib/atlasContext.ts, text:
 * app/assistant/[id].tsx) go through `goalHoldPerDayForAtlas`, which takes the
 * engine RESULT and also limits the map to `goalHoldToday`: budget mode holds
 * less than the cap-scaled hold when cash is short (or the allowance floors at
 * 0), and the pace quoted must be what the headline really loses.
 */
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn(), auth: { getUser: jest.fn(), getSession: jest.fn() }, rpc: jest.fn() },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { readFileSync } from 'fs';
import { join } from 'path';

import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, type AtlasFinancialContext } from '../lib/gemini_v2';
import {
    deriveCycleGoalHold,
    deriveGoalReserve,
    goalHoldPerDayForAtlas,
    heldPerDayByGoal,
    type ReservableGoal,
} from '../lib/goalReserve';
import { deriveSafeToSpend, type SafeToSpendProfile } from '../lib/safeToSpend';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;

// Pay cycle used throughout: 1 Sep -> 1 Oct 2026 (30 days), noon local.
const CYCLE_START = new Date(2026, 8, 1, 12, 0, 0);
const NEXT_PAYDAY = new Date(2026, 9, 1, 12, 0, 0);
const day = (k: number) => new Date(2026, 8, 1 + k, 12, 0, 0);

/** £3,650 due 365 days out, HIGH: unweighted £10/day, whole-cycle hold X = £300. */
function farGoal(over: Partial<ReservableGoal> = {}): ReservableGoal {
    return {
        id: 'g1', name: 'Trip', target_amount: 3650, current_amount: 0,
        target_date: '2027-09-01', priority: 'high', is_shared: false,
        ...over,
    };
}
/** £1,825 due 365 days out, HIGH: £5/day, X = £150. */
const smallGoal = () => farGoal({ id: 'g2', name: 'Laptop', target_amount: 1825 });

const sum = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);

function cycleHold(goals: ReservableGoal[], capBasis: number | null, now = day(0)) {
    return deriveCycleGoalHold({ goals, cycleStart: CYCLE_START, nextPayday: NEXT_PAYDAY, now, capBasis });
}

// gemini_v2's atlas_chat payload for one dated goal, given a goal_hold_per_day map.
const ATLAS_BASE = {
    user_name: 'Amina', wallet_balance: 1200, monthly_income: 3000, currency_symbol: '£', currency_code: 'GBP', region: 'GB',
    safe_to_spend_today: 42, true_safe_to_spend: 42, spent_this_month: 800, total_locked_in_pots: 0, upcoming_obligations_total: 0,
    pots: [], upcoming_obligations: [], all_obligations: [], financial_personality: null,
};

beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({ data: { result: JSON.stringify({ reply: 'ok' }) }, error: null });
});

async function daysToGoal(map: Record<string, number> | undefined) {
    const goal = { id: 'g1', name: 'Holiday', target_amount: 1200, current_amount: 0, target_date: '2026-10-30', priority: 'high' };
    const ctx = { ...ATLAS_BASE, goals: [goal], ...(map ? { goal_hold_per_day: map } : {}) } as unknown as AtlasFinancialContext;
    await getAtlasResponse([], ctx, 'when will I get there?');
    const call = invokeMock.mock.calls.find((c) => (c[1] as any).body.action === 'atlas_chat')!;
    return JSON.parse((call[1] as any).body.payload.contextJSON).goals[0].days_to_goal_at_current_pace;
}

describe('heldPerDayByGoal - cycle basis', () => {
    it('CAPPED: quotes the applied pace, not the goal\'s ask', () => {
        // Cap basis £60 -> cap £30 for the cycle; the goal asks for £300.
        const reserve = cycleHold([farGoal()], 60);
        expect(reserve.capped).toBe(true);
        expect(reserve.lines[0].holdTotal).toBeCloseTo(300, 8);
        // The raw line is what the old code quoted: £10/day.
        expect(reserve.lines[0].holdTotal! / reserve.cycleDays!).toBeCloseTo(10, 8);

        const held = heldPerDayByGoal(reserve);
        expect(held.g1).toBeCloseTo(1, 8); // £30 / 30 days
        expect(held.g1).toBeCloseTo(reserve.appliedPerDay, 8);
    });

    it('CAPPED across goals: shares scale together and sum to the engine\'s applied per-day hold', () => {
        // Asks: £300 + £150 = £450; cap basis £120 -> cap £60; scale 60/450.
        const reserve = cycleHold([farGoal(), smallGoal()], 120);
        expect(reserve.capped).toBe(true);
        const held = heldPerDayByGoal(reserve);
        expect(held.g1).toBeCloseTo((300 * (60 / 450)) / 30, 8);
        expect(held.g2).toBeCloseTo((150 * (60 / 450)) / 30, 8);
        expect(held.g1 / held.g2).toBeCloseTo(2, 8);
        expect(sum(held)).toBeCloseTo(reserve.appliedPerDay, 8);
        expect(sum(held)).toBeCloseTo(2, 8);
    });

    it('UNCAPPED: unchanged, exactly the goal\'s own hold spread over the cycle', () => {
        const reserve = cycleHold([farGoal(), smallGoal()], 3000);
        expect(reserve.capped).toBe(false);
        const held = heldPerDayByGoal(reserve);
        expect(held.g1).toBeCloseTo(10, 8);
        expect(held.g2).toBeCloseTo(5, 8);
        expect(sum(held)).toBeCloseTo(reserve.appliedPerDay, 8);
        // No cap input at all is the uncapped ask as well.
        expect(heldPerDayByGoal(cycleHold([farGoal()], null)).g1).toBeCloseTo(10, 8);
    });

    it('MID-CYCLE: a goal created on day 14 holds only its slice, still spread over the WHOLE cycle', () => {
        const goal = farGoal({ created_at: day(14) });
        const now = day(14);
        // holdStart = day 14: window N = 351 saving days, 16 of them in this cycle.
        const expectedX = 3650 * (16 / 351);
        const uncapped = cycleHold([goal], null, now);
        expect(uncapped.lines[0].holdTotal).toBeCloseTo(expectedX, 8);
        expect(heldPerDayByGoal(uncapped).g1).toBeCloseTo(expectedX / 30, 8);

        // ...and capped mid-cycle: cap basis £40 -> cap £20 for the cycle.
        const capped = cycleHold([goal], 40, now);
        expect(capped.capped).toBe(true);
        expect(heldPerDayByGoal(capped).g1).toBeCloseTo(20 / 30, 8);
        expect(sum(heldPerDayByGoal(capped))).toBeCloseTo(capped.appliedPerDay, 8);
    });

    it('agrees with the real engine result end to end (deriveSafeToSpend), capped or not', () => {
        const profile: SafeToSpendProfile = {
            monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly',
            pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
        };
        const run = (goals: ReservableGoal[]) => deriveSafeToSpend({
            profile, transactions: [], totalLocked: 0, walletBalance: 0,
            homeCurrency: 'GBP', now: day(0), goals,
        });
        // Budget £900: cap = half = £450. Uncapped: £300 hold.
        const fits = run([farGoal()]);
        expect(fits.goalReserve.capped).toBe(false);
        expect(sum(heldPerDayByGoal(fits.goalReserve))).toBeCloseTo(fits.goalReservePerDay, 8);
        // Three big goals ask far more than £450 -> capped at £450 (£15/day).
        const tooMuch = run([farGoal(), farGoal({ id: 'g3' }), farGoal({ id: 'g4' })]);
        expect(tooMuch.goalReserve.capped).toBe(true);
        expect(tooMuch.goalReservePerDay).toBeCloseTo(15, 8);
        const held = heldPerDayByGoal(tooMuch.goalReserve);
        expect(sum(held)).toBeCloseTo(tooMuch.goalReservePerDay, 8);
        expect(held.g1).toBeCloseTo(5, 8);
    });

    it('holds nothing for a hold scaled to zero (cap basis 0), never NaN', () => {
        const held = heldPerDayByGoal(cycleHold([farGoal()], 0));
        expect(held.g1).toBe(0);
    });
});

describe('heldPerDayByGoal - daily basis (stretch mode / legacy per-day line)', () => {
    const now = new Date(2026, 6, 29, 12, 0, 0);
    const goal = (id: string, over: Partial<ReservableGoal> = {}): ReservableGoal => ({
        id, name: id, target_amount: 1000, current_amount: 0, target_date: '2026-08-28',
        priority: 'high', is_shared: false, ...over,
    });

    it('CAPPED: scales each goal by applied / requested and sums to appliedPerDay', () => {
        // Two HIGH goals ask £33.33/day each (£66.67); allowance £20 -> cap £10.
        const reserve = deriveGoalReserve({ goals: [goal('a'), goal('b')], now, allowancePerDay: 20 });
        expect(reserve.capped).toBe(true);
        expect(reserve.basis).toBeUndefined();
        expect(reserve.lines[0].reservedPerDay).toBeCloseTo(1000 / 30, 8); // the old, uncapped quote
        const held = heldPerDayByGoal(reserve);
        expect(held.a).toBeCloseTo(5, 8);
        expect(held.b).toBeCloseTo(5, 8);
        expect(sum(held)).toBeCloseTo(reserve.appliedPerDay, 8);
    });

    it('UNCAPPED (allowance roomy, or unknown): unchanged', () => {
        const roomy = deriveGoalReserve({ goals: [goal('a')], now, allowancePerDay: 500 });
        expect(heldPerDayByGoal(roomy).a).toBeCloseTo(1000 / 30, 8);
        const unknown = deriveGoalReserve({ goals: [goal('a')], now });
        expect(heldPerDayByGoal(unknown).a).toBeCloseTo(1000 / 30, 8);
    });

    it('no qualifying goal: an empty map, not a divide-by-zero', () => {
        const reserve = deriveGoalReserve({ goals: [goal('a', { target_date: null })], now, allowancePerDay: 20 });
        expect(heldPerDayByGoal(reserve)).toEqual({});
    });
});

describe('goalHoldPerDayForAtlas - the gate both context builders share', () => {
    const reserve = cycleHold([farGoal()], 60);
    // The capped hold is £1/day; an engine that really loses £5 keeps it as is.
    const engine = { goalReserve: reserve, goalHoldToday: 5 };

    it('returns the held map when there is an engine result and the user reserves', () => {
        expect(goalHoldPerDayForAtlas(engine, true)).toEqual(heldPerDayByGoal(reserve));
    });

    it('OPTED OUT (reserveForTargets false): no map, the engine holds nothing to quote', () => {
        expect(goalHoldPerDayForAtlas(engine, false)).toBeUndefined();
    });

    it('NO ENGINE RESULT (runway user, inputs failed): no map', () => {
        expect(goalHoldPerDayForAtlas(null, true)).toBeUndefined();
        expect(goalHoldPerDayForAtlas(undefined, true)).toBeUndefined();
    });

    it('an engine result with no qualifying goals is an empty map (holds nothing), not undefined', () => {
        expect(goalHoldPerDayForAtlas({ goalReserve: cycleHold([], 100), goalHoldToday: 0 }, true)).toEqual({});
    });

    it('an engine result with no usable goalHoldToday keeps the cap-scaled map', () => {
        expect(goalHoldPerDayForAtlas({ goalReserve: reserve }, true)).toEqual(heldPerDayByGoal(reserve));
        expect(goalHoldPerDayForAtlas({ goalReserve: reserve, goalHoldToday: null }, true)).toEqual(heldPerDayByGoal(reserve));
        expect(goalHoldPerDayForAtlas({ goalReserve: reserve, goalHoldToday: Number.NaN }, true)).toEqual(heldPerDayByGoal(reserve));
    });
});

describe('goalHoldPerDayForAtlas - limited to what the engine really takes off (goalHoldToday)', () => {
    const budgetProfile = (budget: number): SafeToSpendProfile => ({
        monthly_budget: budget, monthly_income: budget, pay_frequency: 'monthly',
        pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
    });
    /** £1,200 due 31 Oct, HIGH: whole-cycle ask £600 (£20/day over the 30-day cycle). */
    const holiday: ReservableGoal = { id: 'g1', name: 'Holiday', target_amount: 1200, current_amount: 0, target_date: '2026-10-31', priority: 'high', is_shared: false };
    const run = (over: Record<string, unknown>) => deriveSafeToSpend({
        profile: budgetProfile(3000), transactions: [], totalLocked: 0, walletBalance: 60,
        homeCurrency: 'GBP', now: day(0), goals: [holiday], ...over,
    } as Parameters<typeof deriveSafeToSpend>[0]);

    it('CASH-LIMITED (the review repro): £60 cash holds £30 back, so £1/day is quoted, not £20/day', () => {
        const engine = run({ liquidCash: 60 });
        expect(engine.limitingConstraint).toBe('cash');
        expect(engine.goalReserve.capped).toBe(false);          // the cap does not bind...
        expect(engine.cashGoalHold).toBeCloseTo(30, 8);          // ...the cash side does
        expect(engine.allowanceBeforeGoalHold).toBeCloseTo(2, 8);
        expect(engine.dailyAllowance).toBeCloseTo(1, 8);
        expect(engine.goalHoldToday).toBeCloseTo(1, 8);
        // heldPerDayByGoal alone is the cap-scaled hold, blind to the cash limit.
        expect(heldPerDayByGoal(engine.goalReserve).g1).toBeCloseTo(20, 8);

        const held = goalHoldPerDayForAtlas(engine, true)!;
        expect(sum(held)).toBeCloseTo(engine.goalHoldToday, 8);
        expect(held.g1).toBeCloseTo(1, 8);
    });

    it('CASH-LIMITED: shares scale together, keeping their ratio, and sum to goalHoldToday', () => {
        const small: ReservableGoal = { ...holiday, id: 'g2', name: 'Laptop', target_amount: 600 }; // £10/day
        const engine = run({ liquidCash: 60, goals: [holiday, small] });
        expect(engine.limitingConstraint).toBe('cash');
        const raw = heldPerDayByGoal(engine.goalReserve);
        expect(sum(raw)).toBeCloseTo(30, 8);
        const held = goalHoldPerDayForAtlas(engine, true)!;
        expect(sum(held)).toBeCloseTo(engine.goalHoldToday, 8);
        expect(held.g1 / held.g2).toBeCloseTo(2, 8);
        expect(held.g1).toBeLessThan(raw.g1);
    });

    it('Atlas days-to-goal uses the LOWER pace (£600 cash: £10/day held, 120 days, not the 60 the £20/day line said)', async () => {
        const engine = run({ liquidCash: 600, walletBalance: 600 });
        expect(engine.limitingConstraint).toBe('cash');
        expect(engine.goalHoldToday).toBeCloseTo(10, 8);
        expect(Math.ceil(1200 / heldPerDayByGoal(engine.goalReserve).g1)).toBe(60);
        expect(await daysToGoal(goalHoldPerDayForAtlas(engine, true))).toBe(120);
    });

    it('a hold of almost nothing quotes the far horizon rather than the £20/day line (£60 cash: capped at 365)', async () => {
        const engine = run({ liquidCash: 60 });
        expect(await daysToGoal(goalHoldPerDayForAtlas(engine, true))).toBe(365);
    });

    it('ALLOWANCE FLOORED AT 0: the goal takes only what was left to take, not its whole pace', async () => {
        // £900 budget, £300 goal hold (£10/day), £890 already spent across every day so far:
        // with the hold the pool is negative (allowance 0); without it £10 spread over 6 days.
        const spend = Array.from({ length: 24 }, (_, i) => ({
            amount: -(890 / 24), category: 'Food', merchant: 'Shop', created_at: day(i),
        }));
        const engine = deriveSafeToSpend({
            profile: budgetProfile(900), transactions: spend, totalLocked: 0, walletBalance: 0,
            homeCurrency: 'GBP', now: day(24), goals: [farGoal()],
        } as Parameters<typeof deriveSafeToSpend>[0]);
        expect(engine.dailyAllowance).toBe(0);
        expect(engine.allowanceBeforeGoalHold).toBeGreaterThan(0);
        expect(engine.goalHoldToday).toBeCloseTo(engine.allowanceBeforeGoalHold, 8);
        // The cap-scaled pace is £10/day, more than the ~£1.67/day left to take.
        const raw = heldPerDayByGoal(engine.goalReserve);
        expect(raw.g1).toBeCloseTo(10, 8);
        expect(engine.goalHoldToday).toBeLessThan(raw.g1);

        const held = goalHoldPerDayForAtlas(engine, true)!;
        expect(sum(held)).toBeCloseTo(engine.goalHoldToday, 8);
    });

    it('NOTHING TAKEN OFF (goalHoldToday 0 with goals): each goal is 0 and days-to-goal is null', async () => {
        // Cash is £0: the allowance is 0 with or without the hold, so no goal takes anything.
        const engine = run({ liquidCash: 0, walletBalance: 0 });
        expect(engine.goalHoldToday).toBe(0);
        expect(engine.goalReserve.lines).toHaveLength(1);
        expect(heldPerDayByGoal(engine.goalReserve).g1).toBeGreaterThan(0);

        const held = goalHoldPerDayForAtlas(engine, true)!;
        expect(held).toEqual({ g1: 0 });
        expect(await daysToGoal(held)).toBeNull();
    });

    it('UNCAPPED and cash-roomy: unchanged (goalHoldToday is larger than the pace, never scaled up)', () => {
        const engine = run({ profile: budgetProfile(900), walletBalance: 0, goals: [farGoal()] });
        expect(engine.goalReserve.capped).toBe(false);
        expect(engine.goalHoldToday).toBeCloseTo(10, 8);
        expect(goalHoldPerDayForAtlas(engine, true)).toEqual(heldPerDayByGoal(engine.goalReserve));

        // Mid-cycle the headline loses hold / days-left (£50/day) but the goal is still funded at £10/day.
        const mid = deriveSafeToSpend({
            profile: budgetProfile(900), transactions: Array.from({ length: 24 }, (_, i) => ({
                amount: -2.1, category: 'Food', merchant: 'Shop', created_at: day(i),
            })), totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: day(24), goals: [farGoal()],
        } as Parameters<typeof deriveSafeToSpend>[0]);
        expect(mid.goalHoldToday).toBeCloseTo(300 / 6, 6);
        expect(goalHoldPerDayForAtlas(mid, true)!.g1).toBeCloseTo(10, 8);
    });

    it('CAP-BOUND (already the lower figure): unchanged, still the applied pace', () => {
        const engine = run({ profile: budgetProfile(900), walletBalance: 0, goals: [farGoal(), farGoal({ id: 'g3' }), farGoal({ id: 'g4' })] });
        expect(engine.goalReserve.capped).toBe(true);
        expect(goalHoldPerDayForAtlas(engine, true)).toEqual(heldPerDayByGoal(engine.goalReserve));
        expect(sum(goalHoldPerDayForAtlas(engine, true)!)).toBeCloseTo(engine.goalReservePerDay, 8);
    });

    it('STRETCH mode: goalHoldToday IS the applied per-day haircut, so the map passes through unchanged', () => {
        const stretch = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 20 } as SafeToSpendProfile;
        const stretchRun = (goals: ReservableGoal[]) => deriveSafeToSpend({
            profile: stretch, transactions: [], totalLocked: 0, walletBalance: 500, liquidCash: 500,
            homeCurrency: 'GBP', now: new Date(2026, 6, 29, 12, 0, 0), goals,
        } as Parameters<typeof deriveSafeToSpend>[0]);
        const goal = (id: string): ReservableGoal => ({
            id, name: id, target_amount: 1000, current_amount: 0, target_date: '2026-08-28', priority: 'high', is_shared: false,
        });
        // Roomy: one goal, well inside the cap. Capped: two goals ask far more than half the allowance.
        for (const goals of [[goal('a')], [goal('a'), goal('b')]]) {
            const engine = stretchRun(goals);
            expect(engine.isStretchMode).toBe(true);
            expect(engine.goalHoldToday).toBeCloseTo(engine.goalReserve.appliedPerDay, 8);
            const held = goalHoldPerDayForAtlas(engine, true)!;
            expect(held).toEqual(heldPerDayByGoal(engine.goalReserve));
            expect(sum(held)).toBeCloseTo(engine.goalHoldToday, 8);
        }
        expect(stretchRun([goal('a'), goal('b')]).goalReserve.capped).toBe(true);
    });
});

describe('Atlas days_to_goal_at_current_pace uses the CAPPED pace', () => {
    const profile: SafeToSpendProfile = {
        monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly',
        pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
    };

    it('a capped hold is quoted at the applied £15/day, not the requested £20/day', async () => {
        // £1,200 due 60 days out, HIGH: whole-cycle ask £600 (£20/day). Budget £900
        // caps the hold at £450 (£15/day).
        const engine = deriveSafeToSpend({
            profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: day(0),
            goals: [{ id: 'g1', target_amount: 1200, current_amount: 0, target_date: '2026-10-31', priority: 'high' }],
        });
        expect(engine.goalReserve.capped).toBe(true);
        expect(engine.goalReservePerDay).toBeCloseTo(15, 8);

        const held = goalHoldPerDayForAtlas(engine, true);
        expect(await daysToGoal(held)).toBe(Math.ceil(1200 / 15)); // 80 days
        // The uncapped line the old code sent would have said 60.
        expect(Math.ceil(1200 / (engine.goalReserve.lines[0].holdTotal! / engine.goalReserve.cycleDays!))).toBe(60);
    });
});

describe('wiring: voice and text builders both send the capped map', () => {
    const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

    it('lib/atlasContext.ts builds goal_hold_per_day through the shared helper', () => {
        const src = read('lib/atlasContext.ts');
        expect(src).toContain("import { goalHoldPerDayForAtlas } from './goalReserve';");
        expect(src).toContain('goalHoldPerDayForAtlas(derivedSafe, reserveForTargets)');
        // The pre-cap arithmetic must not come back.
        expect(src).not.toMatch(/line\.holdTotal\s*\/\s*cycleDays/);
    });

    it('the text chat (app/assistant/[id].tsx) derives and sends goal_hold_per_day', () => {
        const src = read('app/assistant/[id].tsx');
        expect(src).toContain("import { goalHoldPerDayForAtlas } from '../../lib/goalReserve';");
        expect(src).toContain('const goalHoldPerDay = goalHoldPerDayForAtlas(derivedSafe, reserveForTargets);');
        // Stored on the context and forwarded to the model payload...
        expect(src).toMatch(/reserveForTargets,\s*goalHoldPerDay,/);
        expect(src).toContain('...(context!.goalHoldPerDay ? { goal_hold_per_day: context!.goalHoldPerDay } : {}),');
        // ...and each goal carries its id, or gemini_v2 cannot pair goal and hold.
        expect(src).toMatch(/goals: \(goals \?\? \[\]\)\.map\(\(g\) => \(\{\s*\/\/[^\n]*\n\s*id: g\.id,/);
    });
});
