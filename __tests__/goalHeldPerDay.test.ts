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
 * app/assistant/[id].tsx) go through `goalHoldPerDayForAtlas`.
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

    it('returns the held map when there is an engine result and the user reserves', () => {
        expect(goalHoldPerDayForAtlas(reserve, true)).toEqual(heldPerDayByGoal(reserve));
    });

    it('OPTED OUT (reserveForTargets false): no map, the engine holds nothing to quote', () => {
        expect(goalHoldPerDayForAtlas(reserve, false)).toBeUndefined();
    });

    it('NO ENGINE RESULT (runway user, inputs failed): no map', () => {
        expect(goalHoldPerDayForAtlas(null, true)).toBeUndefined();
        expect(goalHoldPerDayForAtlas(undefined, true)).toBeUndefined();
    });

    it('an engine result with no qualifying goals is an empty map (holds nothing), not undefined', () => {
        expect(goalHoldPerDayForAtlas(cycleHold([], 100), true)).toEqual({});
    });
});

describe('Atlas days_to_goal_at_current_pace uses the CAPPED pace', () => {
    const BASE = {
        user_name: 'Amina', wallet_balance: 1200, monthly_income: 3000, currency_symbol: '£', currency_code: 'GBP', region: 'GB',
        safe_to_spend_today: 42, true_safe_to_spend: 42, spent_this_month: 800, total_locked_in_pots: 0, upcoming_obligations_total: 0,
        pots: [], upcoming_obligations: [], all_obligations: [], financial_personality: null,
    };
    const profile: SafeToSpendProfile = {
        monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly',
        pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
    };

    beforeEach(() => {
        invokeMock.mockReset();
        invokeMock.mockResolvedValue({ data: { result: JSON.stringify({ reply: 'ok' }) }, error: null });
    });

    async function daysToGoal(map: Record<string, number> | undefined) {
        const goal = { id: 'g1', name: 'Holiday', target_amount: 1200, current_amount: 0, target_date: '2026-10-30', priority: 'high' };
        const ctx = { ...BASE, goals: [goal], ...(map ? { goal_hold_per_day: map } : {}) } as unknown as AtlasFinancialContext;
        await getAtlasResponse([], ctx, 'when will I get there?');
        const call = invokeMock.mock.calls.find((c) => (c[1] as any).body.action === 'atlas_chat')!;
        return JSON.parse((call[1] as any).body.payload.contextJSON).goals[0].days_to_goal_at_current_pace;
    }

    it('a capped hold is quoted at the applied £15/day, not the requested £20/day', async () => {
        // £1,200 due 60 days out, HIGH: whole-cycle ask £600 (£20/day). Budget £900
        // caps the hold at £450 (£15/day).
        const engine = deriveSafeToSpend({
            profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: day(0),
            goals: [{ id: 'g1', target_amount: 1200, current_amount: 0, target_date: '2026-10-31', priority: 'high' }],
        });
        expect(engine.goalReserve.capped).toBe(true);
        expect(engine.goalReservePerDay).toBeCloseTo(15, 8);

        const held = goalHoldPerDayForAtlas(engine.goalReserve, true);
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
        expect(src).toContain('goalHoldPerDayForAtlas(derivedSafe?.goalReserve, reserveForTargets)');
        // The pre-cap arithmetic must not come back.
        expect(src).not.toMatch(/line\.holdTotal\s*\/\s*cycleDays/);
    });

    it('the text chat (app/assistant/[id].tsx) derives and sends goal_hold_per_day', () => {
        const src = read('app/assistant/[id].tsx');
        expect(src).toContain("import { goalHoldPerDayForAtlas } from '../../lib/goalReserve';");
        expect(src).toContain('const goalHoldPerDay = goalHoldPerDayForAtlas(derivedSafe?.goalReserve, reserveForTargets);');
        // Stored on the context and forwarded to the model payload...
        expect(src).toMatch(/reserveForTargets,\s*goalHoldPerDay,/);
        expect(src).toContain('...(context!.goalHoldPerDay ? { goal_hold_per_day: context!.goalHoldPerDay } : {}),');
        // ...and each goal carries its id, or gemini_v2 cannot pair goal and hold.
        expect(src).toMatch(/goals: \(goals \?\? \[\]\)\.map\(\(g\) => \(\{\s*\/\/[^\n]*\n\s*id: g\.id,/);
    });
});
