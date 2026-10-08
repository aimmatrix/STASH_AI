// Priority-weighted target reservation — money math, so the bar here is higher
// than "does it return a number".
//
// Three things this file exists to prove:
//   1. The rules in lib/goalReserve.ts do what the doc comment claims
//      (weights, cap, undated/overdue/completed/foreign exclusions).
//   2. NO DOUBLE-COUNTING. Money already transferred into a goal has already
//      left the wallet safe-to-spend is derived from. Reserving against the
//      full target instead of the remainder would charge the user twice for the
//      same money — the single most expensive way this feature could be wrong.
//   3. CLIENT/SERVER PARITY. The reservation is implemented twice (client
//      lib/goalReserve.ts, server supabase/functions/cashflow-summary/
//      index.ts). The parity block at the bottom does not merely compare
//      constants: it EXTRACTS the server's own source, compiles it, and runs
//      the same fixtures through both implementations. A drifting server
//      formula fails here, not in production.

// paydayLogic (imported transitively via lib/safeToSpend → utils/payCycle)
// pulls in expo-calendar at module load; mock it so jest doesn't try to load
// the native module. Matches __tests__/safeToSpend.test.ts.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import fs from 'fs';
import path from 'path';
import { transformSync } from '@babel/core';

import {
    deriveCycleGoalHold,
    GOAL_RESERVE_MAX_FRACTION,
    PRIORITY_RESERVE_WEIGHTS,
    assessGoalReachability,
    daysUntilTarget,
    deriveGoalReserve,
    isForeignGoalCurrency,
    remainingForGoal,
    reserveLineForGoal,
    type ReservableGoal,
} from '../lib/goalReserve';
import { deriveSafeToSpend, type SafeToSpendProfile } from '../lib/safeToSpend';
import type { GoalPriority } from '../lib/goalPriority';

// Fixed clock. Every date below is relative to this so the suite can never go
// green on Tuesday and red on Wednesday.
const NOW = new Date(2026, 6, 29, 12, 0, 0); // 2026-07-29, local noon

function goal(over: Partial<ReservableGoal> & { id: string }): ReservableGoal {
    return {
        target_amount: 1000,
        current_amount: 0,
        target_date: '2026-08-28', // 30 days out from NOW
        is_shared: false,
        priority: 'medium',
        ...over,
    };
}

describe('weights and cap are the only knobs, and they are named', () => {
    it('weights the three bands 1 / 0.5 / 0.2', () => {
        expect(PRIORITY_RESERVE_WEIGHTS.high).toBe(1);
        expect(PRIORITY_RESERVE_WEIGHTS.medium).toBe(0.5);
        expect(PRIORITY_RESERVE_WEIGHTS.low).toBe(0.2);
    });

    it('caps the total reservation at half the allowance', () => {
        expect(GOAL_RESERVE_MAX_FRACTION).toBe(0.5);
    });

    it('orders the bands strictly — a HIGH target always outweighs a MEDIUM one', () => {
        expect(PRIORITY_RESERVE_WEIGHTS.high).toBeGreaterThan(PRIORITY_RESERVE_WEIGHTS.medium);
        expect(PRIORITY_RESERVE_WEIGHTS.medium).toBeGreaterThan(PRIORITY_RESERVE_WEIGHTS.low);
        expect(PRIORITY_RESERVE_WEIGHTS.low).toBeGreaterThan(0);
    });
});

describe('daysUntilTarget', () => {
    it('counts whole days to a future date', () => {
        expect(daysUntilTarget('2026-08-28', NOW)).toBe(30);
        expect(daysUntilTarget('2026-07-30', NOW)).toBe(1);
    });

    it('returns null for today, the past, undated and unparseable', () => {
        expect(daysUntilTarget('2026-07-29', NOW)).toBeNull();
        expect(daysUntilTarget('2026-07-01', NOW)).toBeNull();
        expect(daysUntilTarget(null, NOW)).toBeNull();
        expect(daysUntilTarget('not a date', NOW)).toBeNull();
    });

    it('reads a bare date-only string from parts (no UTC-offset drift)', () => {
        // Date.parse would read '2026-08-28' as UTC midnight, landing a user
        // west of UTC on the 27th and over-reserving by a day.
        expect(daysUntilTarget('2026-08-28', NOW)).toBe(30);
    });

    it('reads a TIMESTAMPTZ target_date as the LOCAL day it falls on', () => {
        // Regression, caught in the simulator 2026-07-29. `goals.target_date`
        // is a timestamptz: the picker writes local midnight, Postgres stores
        // UTC, and PostgREST hands back the PREVIOUS calendar day for any
        // positive-offset user (BST "30 July" → '2026-07-29T23:00:00+00:00').
        // Taking the leading 'YYYY-MM-DD' read that as today, returned null,
        // and silently zeroed the entire reservation for a target due tomorrow.
        const bstMidnight = new Date(2026, 6, 30).toISOString();
        expect(daysUntilTarget(bstMidnight, NOW)).toBe(1);
        expect(daysUntilTarget(new Date(2026, 7, 28).toISOString(), NOW)).toBe(30);

        const goalDueTomorrow = goal({ id: 'a', priority: 'high', target_amount: 1500, target_date: bstMidnight });
        const r = deriveGoalReserve({ goals: [goalDueTomorrow], now: NOW, allowancePerDay: 50.61 });
        expect(r.lines).toHaveLength(1);
        expect(r.requestedPerDay).toBeCloseTo(1500, 8);
        expect(r.capped).toBe(true);
    });
});

describe('isForeignGoalCurrency', () => {
    it('is foreign only when both currencies are known and differ (case-insensitive)', () => {
        expect(isForeignGoalCurrency('EUR', 'GBP')).toBe(true);
        expect(isForeignGoalCurrency('gbp', 'GBP')).toBe(false);
    });
    it('treats a null goal currency, or an unknown home currency, as home', () => {
        expect(isForeignGoalCurrency(null, 'GBP')).toBe(false);
        expect(isForeignGoalCurrency(undefined, 'GBP')).toBe(false);
        expect(isForeignGoalCurrency('EUR', null)).toBe(false);
    });
});

describe('reserveLineForGoal — what a single target asks the day to hold back', () => {
    it('HIGH reserves the full required daily pace', () => {
        const line = reserveLineForGoal(goal({ id: 'g1', priority: 'high' }), { priority: 'high', now: NOW });
        expect(line).not.toBeNull();
        expect(line!.daysLeft).toBe(30);
        expect(line!.remaining).toBe(1000);
        expect(line!.requiredPerDay).toBeCloseTo(1000 / 30, 10);
        expect(line!.reservedPerDay).toBeCloseTo(1000 / 30, 10);
    });

    it('MEDIUM reserves half of it, LOW a fifth', () => {
        const med = reserveLineForGoal(goal({ id: 'g1' }), { priority: 'medium', now: NOW })!;
        const low = reserveLineForGoal(goal({ id: 'g1' }), { priority: 'low', now: NOW })!;
        expect(med.reservedPerDay).toBeCloseTo((1000 / 30) * 0.5, 10);
        expect(low.reservedPerDay).toBeCloseTo((1000 / 30) * 0.2, 10);
    });

    it('reserves NOTHING for an undated target', () => {
        expect(reserveLineForGoal(goal({ id: 'g1', target_date: null }), { priority: 'high', now: NOW })).toBeNull();
    });

    it('reserves NOTHING for an overdue target (it must not claim the whole balance in one day)', () => {
        expect(reserveLineForGoal(goal({ id: 'g1', target_date: '2026-07-01' }), { priority: 'high', now: NOW })).toBeNull();
    });

    it('reserves NOTHING for completed, archived or fully funded targets', () => {
        expect(reserveLineForGoal(goal({ id: 'g1', completed_at: '2026-07-20' }), { priority: 'high', now: NOW })).toBeNull();
        expect(reserveLineForGoal(goal({ id: 'g1', archived_at: '2026-07-20' }), { priority: 'high', now: NOW })).toBeNull();
        expect(reserveLineForGoal(goal({ id: 'g1', current_amount: 1000 }), { priority: 'high', now: NOW })).toBeNull();
        expect(reserveLineForGoal(goal({ id: 'g1', current_amount: 1200 }), { priority: 'high', now: NOW })).toBeNull();
    });

    it('reserves NOTHING for a foreign-currency target (a €1000 goal is not £1000 of budget)', () => {
        const eur = goal({ id: 'g1', currency_code: 'EUR' });
        expect(reserveLineForGoal(eur, { priority: 'high', now: NOW, homeCurrency: 'GBP' })).toBeNull();
        // Same-currency and unknown-home both still reserve.
        expect(reserveLineForGoal(eur, { priority: 'high', now: NOW, homeCurrency: 'EUR' })).not.toBeNull();
        expect(reserveLineForGoal(eur, { priority: 'high', now: NOW })).not.toBeNull();
    });
});

describe('deriveGoalReserve — totals, the cap, and shared-goal priority', () => {
    it('sums every qualifying target', () => {
        const r = deriveGoalReserve({
            goals: [
                goal({ id: 'a', priority: 'high' }),      // 1000/30 × 1.0  = 33.333
                goal({ id: 'b', priority: 'medium' }),    // 1000/30 × 0.5  = 16.667
                goal({ id: 'c', priority: 'low' }),       // 1000/30 × 0.2  = 6.667
                goal({ id: 'd', target_date: null }),     // undated → 0
            ],
            now: NOW,
        });
        expect(r.lines).toHaveLength(3);
        expect(r.requestedPerDay).toBeCloseTo((1000 / 30) * 1.7, 8);
        // No allowance given → the raw ask, uncapped.
        expect(r.appliedPerDay).toBeCloseTo(r.requestedPerDay, 8);
        expect(r.capped).toBe(false);
    });

    it('sorts lines by what they claim, biggest first', () => {
        const r = deriveGoalReserve({
            goals: [goal({ id: 'low', priority: 'low' }), goal({ id: 'high', priority: 'high' })],
            now: NOW,
        });
        expect(r.lines.map((l) => l.goalId)).toEqual(['high', 'low']);
    });

    it('CAPS the total at half the allowance and SAYS SO rather than silently clamping', () => {
        // One HIGH target needing £100/day against a £40/day allowance.
        const r = deriveGoalReserve({
            goals: [goal({ id: 'a', priority: 'high', target_amount: 1000, target_date: '2026-08-08' })], // 10 days → £100/day
            now: NOW,
            allowancePerDay: 40,
        });
        expect(r.requestedPerDay).toBeCloseTo(100, 8);
        expect(r.capPerDay).toBe(20);
        expect(r.appliedPerDay).toBe(20);
        expect(r.capped).toBe(true);
    });

    it('never reserves against a zero or negative allowance (the headline must not go negative)', () => {
        const r = deriveGoalReserve({
            goals: [goal({ id: 'a', priority: 'high' })],
            now: NOW,
            allowancePerDay: 0,
        });
        expect(r.appliedPerDay).toBe(0);
        const neg = deriveGoalReserve({ goals: [goal({ id: 'a' })], now: NOW, allowancePerDay: -50 });
        expect(neg.appliedPerDay).toBe(0);
    });

    it('reads a SHARED target priority from the viewer prefs, never off the goal row', () => {
        const shared = goal({ id: 's1', is_shared: true, priority: 'low' });
        const prefs = new Map<string, GoalPriority>([['s1', 'high']]);
        const withPrefs = deriveGoalReserve({ goals: [shared], viewerPrefs: prefs, now: NOW });
        const withoutPrefs = deriveGoalReserve({ goals: [shared], now: NOW });
        expect(withPrefs.lines[0].priority).toBe('high');
        expect(withPrefs.requestedPerDay).toBeCloseTo(1000 / 30, 8);
        // No pref row → falls back to the row's own value (the creator's pick).
        expect(withoutPrefs.lines[0].priority).toBe('low');
    });

    it('is a no-op with no goals', () => {
        expect(deriveGoalReserve({ goals: [], now: NOW }).appliedPerDay).toBe(0);
        expect(deriveGoalReserve({ goals: null, now: NOW }).appliedPerDay).toBe(0);
    });
});

// ── THE DOUBLE-COUNT GUARD ───────────────────────────────────────────────────
//
// cashflow-summary and deriveSafeToSpend both treat the wallet as NET of
// pot/goal money: a transfer into a goal has ALREADY left the spendable
// balance. If the reservation were derived from `target_amount` rather than
// `target_amount − current_amount`, every pound the user saved would be
// subtracted a second time, every day, forever.
describe('no double-counting of money already inside a goal', () => {
    it('reserves against REMAINING, not the full target', () => {
        const untouched = deriveGoalReserve({ goals: [goal({ id: 'a', priority: 'high', current_amount: 0 })], now: NOW });
        const halfFunded = deriveGoalReserve({ goals: [goal({ id: 'a', priority: 'high', current_amount: 500 })], now: NOW });

        expect(untouched.requestedPerDay).toBeCloseTo(1000 / 30, 10);
        expect(halfFunded.requestedPerDay).toBeCloseTo(500 / 30, 10);
        // Exactly half, not "half plus a bit" and not unchanged.
        expect(halfFunded.requestedPerDay).toBeCloseTo(untouched.requestedPerDay / 2, 10);
    });

    it('a fully funded target reserves nothing at all', () => {
        expect(remainingForGoal(goal({ id: 'a', current_amount: 1000 }))).toBe(0);
        expect(deriveGoalReserve({ goals: [goal({ id: 'a', priority: 'high', current_amount: 1000 })], now: NOW }).appliedPerDay).toBe(0);
    });

    it('moving £300 into a goal is headline-NEUTRAL: the hold is on remaining-at-cycle-start, counted once', () => {
        // Rewritten 2026-09-29 (A2). The old test asserted the per-day model —
        // "the ask falls £30 → £20/day so the headline RISES £5/day when you fund
        // the goal" — which is exactly the bug: funding raised the headline while
        // the pool was unchanged. Budget mode now holds X = weight × R0 × fraction
        // out of the cycle pool, R0 = remaining AT CYCLE START (current remaining
        // + contributions since). Moving money into the goal changes neither the
        // pool (a transfer is not spend) nor X, and on the cash side liquid falls
        // by £300 while the UNFUNDED hold falls by the same £300.
        //
        // Sized so the cap does NOT bind (it would hide the maths). Cycle is
        // 28 Jul → 28 Aug (31 days), NOW = 29 Jul so 30 days remain.
        const profile: SafeToSpendProfile = {
            monthly_budget: 3000,
            monthly_income: 4000,
            pay_frequency: 'monthly',
            pay_day: 28,
            next_payday: '2026-08-28',
            working_days_only: false,
        };
        // One logged £1 purchase (before today) so the NORMAL pace applies — with
        // nothing logged the steady pace (÷ 31) would decide the headline and this
        // test could no longer exercise the cash side. Cash is set just under the
        // budget pace so cash is the binding constraint on both sides.
        const base = {
            profile, totalLocked: 0, now: NOW, homeCurrency: 'GBP' as const,
            transactions: [{ amount: -1, category: 'Food', created_at: new Date(2026, 6, 29 - 1, 9, 0, 0) }],
        };
        const target = { target_amount: 900, target_date: '2026-08-28', priority: 'medium' as const };

        const before = deriveSafeToSpend({
            ...base,
            walletBalance: 2990,
            liquidCash: 2990,
            goals: [goal({ id: 'a', ...target, current_amount: 0 })],
        });
        const after = deriveSafeToSpend({
            ...base,
            walletBalance: 2690,
            liquidCash: 2690,
            goals: [goal({ id: 'a', ...target, current_amount: 300 })],
            // The £300 goal_contributions row written by add_personal_goal_savings.
            goalContributions: [{ goal_id: 'a', amount: 300, created_at: new Date(2026, 6, 29, 9, 0, 0) }],
        });

        expect(before.goalReserve.capped).toBe(false);
        expect(after.goalReserve.capped).toBe(false);

        // MEDIUM: X = 0.5 × £900 × fraction 1 = £450, over 31 cycle days.
        expect(before.goalReserve.appliedTotal).toBeCloseTo(450, 8);
        expect(after.goalReserve.appliedTotal).toBeCloseTo(450, 8);
        expect(before.goalReservePerDay).toBeCloseTo(450 / 31, 8);
        expect(after.goalReservePerDay).toBeCloseTo(450 / 31, 8);
        // Unweighted pace is remaining-at-cycle-start ÷ window — unchanged by the transfer.
        expect(before.goalReserve.lines[0].requiredPerDay).toBeCloseTo(900 / 31, 8);
        expect(after.goalReserve.lines[0].requiredPerDay).toBeCloseTo(900 / 31, 8);
        // The line still reports what is left NOW.
        expect(after.goalReserve.lines[0].remaining).toBe(600);

        // Headline: budget pace (3000 − 1 − 450) / 30 = £84.97; cash (before) is
        // (2990 − 450) / 30 = £84.67 (binding), cash (after) = (2690 − (450 − 300
        // unfunded)) / 30 = £84.67 — the SAME figure.
        expect(before.limitingConstraint).toBe('cash');
        expect(before.dailyAllowance).toBeCloseTo((2990 - 450) / 30, 8);
        expect(after.dailyAllowance).toBeCloseTo((2990 - 450) / 30, 8);
        expect(after.dailyAllowance - before.dailyAllowance).toBeCloseTo(0, 8);
        // The counterfactual double-count (holding the full £450 against the
        // lighter wallet AND the goal) would be (2690 − 450) / 30 = £74.67.
        expect(after.dailyAllowance).toBeGreaterThan((2690 - 450) / 30);
    });

    it('the reservation never pushes the headline below zero', () => {
        const profile: SafeToSpendProfile = {
            monthly_budget: 60, // £2/day
            monthly_income: 2000,
            pay_frequency: 'monthly',
            pay_day: 28,
            next_payday: '2026-08-28',
            working_days_only: false,
        };
        const r = deriveSafeToSpend({
            profile,
            transactions: [],
            totalLocked: 0,
            walletBalance: 60,
            liquidCash: 60,
            now: NOW,
            // A £50,000 target due in a week — the most absurd ask possible.
            goals: [goal({ id: 'a', priority: 'high', target_amount: 50000, target_date: '2026-08-05' })],
        });
        expect(r.dailyAllowance).toBeGreaterThanOrEqual(0);
        expect(r.safeToSpend).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(r.safeToSpend)).toBe(true);
        // Capped at half the CYCLE budget (£30 of £60, 31-day cycle), and the cap is
        // reported so the UI can explain it. Rewritten 2026-09-29 (A2): the hold is
        // taken from the pool, so the headline is (60 − 30) / 31-day steady pace
        // (nothing logged) = £0.9677, and the stable per-day figure is 30 / 31.
        expect(r.goalReserve.capped).toBe(true);
        expect(r.goalReserve.appliedTotal).toBeCloseTo(30, 8);
        expect(r.goalReservePerDay).toBeCloseTo(30 / 31, 8);
        expect(r.pacingMode).toBe('no_logging');
        expect(r.dailyAllowance).toBeCloseTo(30 / 31, 8);
    });

    it('omitting `goals` preserves the pre-feature figure exactly (legacy callers unaffected)', () => {
        const profile: SafeToSpendProfile = {
            monthly_budget: 900,
            monthly_income: 2000,
            pay_frequency: 'monthly',
            pay_day: 28,
            next_payday: '2026-08-28',
            working_days_only: false,
        };
        const base = { profile, transactions: [], totalLocked: 0, walletBalance: 900, now: NOW };
        const legacy = deriveSafeToSpend(base);
        const empty = deriveSafeToSpend({ ...base, goals: [] });
        expect(empty.safeToSpend).toBe(legacy.safeToSpend);
        expect(legacy.goalReservePerDay).toBe(0);
    });
});

describe('deriveSafeToSpend — reserveForTargets (profiles.sts_reserve_basis)', () => {
    const profile: SafeToSpendProfile = {
        monthly_budget: 3000,
        monthly_income: 4000,
        pay_frequency: 'monthly',
        pay_day: 28,
        next_payday: '2026-08-28',
        working_days_only: false,
    };
    const base = {
        profile,
        transactions: [],
        totalLocked: 0,
        walletBalance: 3000,
        liquidCash: 3000,
        now: NOW,
        homeCurrency: 'GBP' as const,
        goals: [goal({ id: 'a', priority: 'high', target_amount: 900, target_date: '2026-08-28' })],
    };
    const noGoals = deriveSafeToSpend({ ...base, goals: [] });

    it('true or omitted reserves exactly as before', () => {
        const omitted = deriveSafeToSpend(base);
        const explicit = deriveSafeToSpend({ ...base, reserveForTargets: true });
        expect(omitted.goalReservePerDay).toBeGreaterThan(0);
        expect(omitted.dailyAllowance).toBeLessThan(noGoals.dailyAllowance);
        expect(explicit.dailyAllowance).toBe(omitted.dailyAllowance);
        expect(explicit.safeToSpend).toBe(omitted.safeToSpend);
        expect(explicit.projectedTomorrowAllowance).toBe(omitted.projectedTomorrowAllowance);
    });

    it('false computes and returns the reserve but does not subtract it', () => {
        const off = deriveSafeToSpend({ ...base, reserveForTargets: false });
        expect(off.goalReserve.appliedPerDay).toBeGreaterThan(0);   // still populated
        expect(off.goalReserve.lines).toHaveLength(1);
        expect(off.goalReservePerDay).toBe(0);                      // nothing held back
        expect(off.dailyAllowance).toBe(noGoals.dailyAllowance);
        expect(off.safeToSpend).toBe(noGoals.safeToSpend);
        expect(off.projectedTomorrowAllowance).toBe(noGoals.projectedTomorrowAllowance);
    });

    it('anything but an explicit false reserves (null, undefined)', () => {
        const on = deriveSafeToSpend(base);
        for (const v of [undefined, null as unknown as boolean]) {
            expect(deriveSafeToSpend({ ...base, reserveForTargets: v }).dailyAllowance).toBe(on.dailyAllowance);
        }
    });
});

describe('assessGoalReachability — the flag path', () => {
    const line = reserveLineForGoal(
        goal({ id: 'a', priority: 'high', target_amount: 1000, target_date: '2026-08-08' }), // £100/day
        { priority: 'high', now: NOW },
    )!;

    it('flags a target that needs more than the day can spare, with the real gap', () => {
        const r = assessGoalReachability({ line, allowancePerDay: 40 });
        expect(r.reachable).toBe(false);
        expect(r.neededPerDay).toBeCloseTo(100, 8);
        expect(r.sparePerDay).toBe(20);          // £40/day × the 0.5 cap
        expect(r.shortfallPerDay).toBeCloseTo(80, 8);
    });

    it('accepts a target that fits inside the spare capacity', () => {
        const r = assessGoalReachability({ line, allowancePerDay: 300 }); // spare = £150
        expect(r.reachable).toBe(true);
        expect(r.shortfallPerDay).toBe(0);
    });

    it('judges against what OTHER targets have already claimed', () => {
        const alone = assessGoalReachability({ line, allowancePerDay: 300 });
        const crowded = assessGoalReachability({ line, allowancePerDay: 300, existingReservePerDay: 90 });
        expect(alone.reachable).toBe(true);
        expect(crowded.sparePerDay).toBe(60);
        expect(crowded.reachable).toBe(false);
    });

    it('says "unknown" rather than "unreachable" when there is no allowance to judge against', () => {
        const r = assessGoalReachability({ line, allowancePerDay: null });
        expect(r.unknown).toBe(true);
        expect(r.reachable).toBe(true); // never accuse a user with no budget set
    });
});

// ── CLIENT ⇄ SERVER PARITY ───────────────────────────────────────────────────
//
// lib/goalReserve.ts and supabase/functions/cashflow-summary/index.ts implement
// the same reservation twice, by design (the edge function cannot import app
// code). Comparing constants alone would miss a drifting formula, so this block
// lifts the server's OWN source out of the file, strips the types, and executes
// it against the same fixtures the client runs.
describe('client/server parity — the reservation is identical on both sides', () => {
    const SERVER_PATH = path.join(__dirname, '..', 'supabase', 'functions', 'cashflow-summary', 'index.ts');
    const serverSource = fs.readFileSync(SERVER_PATH, 'utf8');

    /** Pull a top-level `function name(...) {...}` or `const NAME = ...;` out of
     *  the server file by brace matching, so the test executes the real thing
     *  rather than a copy that can itself drift. */
    function extract(name: string): string {
        const fnStart = serverSource.indexOf(`function ${name}(`);
        if (fnStart !== -1) {
            const open = serverSource.indexOf('{', serverSource.indexOf(')', fnStart));
            let depth = 0;
            for (let i = open; i < serverSource.length; i++) {
                if (serverSource[i] === '{') depth++;
                else if (serverSource[i] === '}') {
                    depth--;
                    if (depth === 0) return serverSource.slice(fnStart, i + 1);
                }
            }
        }
        const constMatch = serverSource.match(
            new RegExp(`^const ${name}[^=]*=\\s*[\\s\\S]*?;\\s*$`, 'm'),
        );
        if (constMatch) return constMatch[0];
        throw new Error(`parity test could not find "${name}" in cashflow-summary/index.ts`);
    }

    const serverModuleSource = [
        extract('MS_PER_DAY'),
        extract('PRIORITY_RESERVE_WEIGHTS'),
        extract('PLAN_CADENCE_DAYS'),
        extract('DEFAULT_GOAL_PRIORITY'),
        extract('GOAL_RESERVE_MAX_FRACTION'),
        extract('EMPTY_GOAL_RESERVE'),
        extract('startOfLocalDay'),
        extract('parseDateOnly'),
        extract('asNumber'),
        extract('coerceGoalPriority'),
        extract('resolveGoalPriority'),
        extract('dayNumberInZone'),
        extract('intendedDayFromLocalMidnight'),
        extract('inferUtcOffsetMs'),
        extract('todayDayNumber'),
        extract('daysUntilTarget'),
        extract('deriveGoalReserveMinor'),
    ].join('\n\n');

    const compiled = transformSync(serverModuleSource, {
        filename: 'cashflow-summary-extract.ts',
        presets: [[require.resolve('@babel/preset-typescript'), { onlyRemoveTypeImports: false }]],
        configFile: false,
        babelrc: false,
    })!.code!;

    // eslint-disable-next-line no-new-func
    const server = new Function(
        `${compiled}\nreturn { deriveGoalReserveMinor, daysUntilTarget, intendedDayFromLocalMidnight, inferUtcOffsetMs, todayDayNumber, PRIORITY_RESERVE_WEIGHTS, GOAL_RESERVE_MAX_FRACTION };`,
    )() as {
        deriveGoalReserveMinor: (
            goals: any[],
            viewerPrefs: Map<string, string>,
            now: Date,
            homeCurrency: string | null,
            allowanceMinor: number,
            timeZone: string | null,
        ) => { requestedMinor: number; appliedMinor: number; capMinor: number; capped: boolean };
        daysUntilTargetWithToday?: unknown;
        daysUntilTarget: (targetDate: string | null, now: Date, timeZone: string | null, todayNumber?: number) => number | null;
        intendedDayFromLocalMidnight: (instant: Date) => number;
        inferUtcOffsetMs: (goals: unknown[]) => number | null;
        todayDayNumber: (now: Date, timeZone: string | null, offsetMs: number | null) => number;
        PRIORITY_RESERVE_WEIGHTS: Record<string, number>;
        GOAL_RESERVE_MAX_FRACTION: number;
    };

    it('shares the same weights and cap', () => {
        expect(server.PRIORITY_RESERVE_WEIGHTS).toEqual(PRIORITY_RESERVE_WEIGHTS);
        expect(server.GOAL_RESERVE_MAX_FRACTION).toBe(GOAL_RESERVE_MAX_FRACTION);
    });

    /** Run one fixture through both implementations and compare to the penny. */
    function bothSides(
        goals: ReservableGoal[],
        allowance: number,
        opts: { prefs?: Map<string, GoalPriority>; homeCurrency?: string | null } = {},
    ) {
        const client = deriveGoalReserve({
            goals,
            viewerPrefs: opts.prefs,
            now: NOW,
            homeCurrency: opts.homeCurrency ?? null,
            allowancePerDay: allowance,
        });
        const srv = server.deriveGoalReserveMinor(
            goals.map((g) => ({
                ...g,
                completed_at: g.completed_at ?? null,
                archived_at: g.archived_at ?? null,
                currency_code: g.currency_code ?? null,
                target_date: (g.target_date ?? null) as string | null,
                plan: g.plan ? { amount: g.plan.amount, cadence: g.plan.cadence } : null,
            })),
            new Map(opts.prefs ?? []),
            NOW,
            opts.homeCurrency ?? null,
            Math.round(allowance * 100),
            // null = resolve the day in the runtime's own zone, which under jest
            // IS the client's zone. The timezone-specific behaviour the server
            // needs in production is asserted separately below.
            null,
        );
        return { client, srv };
    }

    const FIXTURES: { name: string; goals: ReservableGoal[]; allowance: number; prefs?: Map<string, GoalPriority>; homeCurrency?: string | null }[] = [
        {
            name: 'one HIGH dated target, comfortable allowance',
            goals: [goal({ id: 'a', priority: 'high' })],
            allowance: 120,
        },
        {
            name: 'a mixed portfolio across all three bands',
            goals: [
                goal({ id: 'a', priority: 'high', target_amount: 1200, current_amount: 200, target_date: '2026-09-27' }),
                goal({ id: 'b', priority: 'medium', target_amount: 500, current_amount: 100, target_date: '2026-08-12' }),
                goal({ id: 'c', priority: 'low', target_amount: 3000, target_date: '2027-07-29' }),
            ],
            allowance: 200,
        },
        {
            name: 'the cap binds',
            goals: [goal({ id: 'a', priority: 'high', target_amount: 1000, target_date: '2026-08-08' })],
            allowance: 40,
        },
        {
            name: 'excluded targets: undated, overdue, completed, archived, fully funded',
            goals: [
                goal({ id: 'undated', priority: 'high', target_date: null }),
                goal({ id: 'overdue', priority: 'high', target_date: '2026-07-01' }),
                goal({ id: 'done', priority: 'high', completed_at: '2026-07-10' }),
                goal({ id: 'archived', priority: 'high', archived_at: '2026-07-10' }),
                goal({ id: 'funded', priority: 'high', current_amount: 1000 }),
                goal({ id: 'real', priority: 'medium' }),
            ],
            allowance: 90,
        },
        {
            name: 'a shared target whose priority lives in the viewer prefs',
            goals: [goal({ id: 's1', is_shared: true, priority: 'low' }), goal({ id: 'own', priority: 'medium' })],
            allowance: 150,
            prefs: new Map<string, GoalPriority>([['s1', 'high']]),
        },
        {
            name: 'a foreign-currency target is excluded on both sides',
            goals: [goal({ id: 'eur', priority: 'high', currency_code: 'EUR' }), goal({ id: 'gbp', priority: 'high', currency_code: 'GBP' })],
            allowance: 150,
            homeCurrency: 'GBP',
        },
        {
            name: 'a TIMESTAMPTZ target_date (the real column type)',
            goals: [goal({ id: 'tz', priority: 'high', target_amount: 1500, target_date: new Date(2026, 7, 28).toISOString() })],
            allowance: 200,
        },
        {
            name: 'an accepted plan replaces the deadline reservation at full weight (dated and undated)',
            goals: [
                goal({ id: 'planned', priority: 'low', plan: { amount: 35, cadence: 'weekly', firstDueDate: '2026-07-29', acceptedDay: '2026-07-20' } }),
                goal({ id: 'undated-plan', priority: 'medium', target_date: null, plan: { amount: 100, cadence: 'monthly', firstDueDate: '2026-08-01', acceptedDay: '2026-07-20' } }),
                goal({ id: 'tiny-left', current_amount: 990, plan: { amount: 50, cadence: 'fortnightly', firstDueDate: '2026-07-29', acceptedDay: '2026-07-20' } }),
                goal({ id: 'when-paid', priority: 'high', plan: { amount: 50, cadence: 'when_paid', firstDueDate: null, acceptedDay: '2026-07-20' } }),
                goal({ id: 'no-plan', priority: 'medium' }),
            ],
            allowance: 200,
        },
        {
            name: 'zero allowance reserves nothing anywhere',
            goals: [goal({ id: 'a', priority: 'high' })],
            allowance: 0,
        },
    ];

    it.each(FIXTURES.map((f) => [f.name, f] as const))(
        'produces the same reservation for: %s',
        (_name, f) => {
            const { client, srv } = bothSides(f.goals, f.allowance, { prefs: f.prefs, homeCurrency: f.homeCurrency });

            // Compared in minor units and rounded to the penny — the server works
            // in integers, so anything finer is representation, not disagreement.
            expect(srv.requestedMinor).toBe(Math.round(client.requestedPerDay * 100));
            expect(srv.appliedMinor).toBe(Math.round(client.appliedPerDay * 100));
            expect(srv.capped).toBe(client.capped);
        },
    );

    // ── The bug the fixture table above CANNOT catch ────────────────────────
    //
    // Every fixture runs both sides in one process, so both resolve "today" in
    // the same zone and agree trivially. In production they do not: the edge
    // function runs in UTC, the client runs wherever the user is, and
    // `goals.target_date` is a TIMESTAMPTZ holding the user's LOCAL midnight.
    // On this project 17 of 24 dated targets are stored that way, so for most
    // users a UTC reader saw the PREVIOUS calendar day — collapsing a
    // due-tomorrow target to 0 days (→ null → server reserves nothing) while
    // the client reserved the full amount.
    describe('the server resolves the deadline in the USER\'s timezone, not the runtime\'s', () => {
        // 30 July 2026, 00:00 in London = 2026-07-29T23:00:00Z — exactly the
        // shape the date picker writes for a BST user.
        const LONDON_MIDNIGHT_30_JULY = '2026-07-29T23:00:00.000Z';
        // 29 July 2026, 12:00 in London.
        const NOW_UTC = new Date('2026-07-29T11:00:00.000Z');

        it('reads a London-midnight deadline as the 30th when told the user is in London', () => {
            expect(server.daysUntilTarget(LONDON_MIDNIGHT_30_JULY, NOW_UTC, 'Europe/London')).toBe(1);
        });

        it('WOULD have got it wrong reading the raw UTC day — this is the regression', () => {
            // An explicit 'UTC' timezone means "this user really is on UTC", so
            // 2026-07-29T23:00Z is still the 29th → today → target dropped.
            // That is correct FOR A UTC USER; it is what must not happen to the
            // London user, which the previous assertion covers.
            expect(server.daysUntilTarget(LONDON_MIDNIGHT_30_JULY, NOW_UTC, 'UTC')).toBeNull();
        });

        // profiles.timezone is set for 2 of 229 profiles, so the no-timezone
        // path is the one virtually every real request takes. It must recover
        // the intended day from the stored instant itself.
        it('recovers the intended day with NO timezone, for every real UTC offset', () => {
            const cases: [string, string][] = [
                ['BST +1',    '2026-07-29T23:00:00.000Z'],
                ['JST +9',    '2026-07-29T15:00:00.000Z'],
                ['IST +5:30', '2026-07-29T18:30:00.000Z'],
                ['NZST +12',  '2026-07-29T12:00:00.000Z'],
                ['UTC  0',    '2026-07-30T00:00:00.000Z'],
                ['EDT -4',    '2026-07-30T04:00:00.000Z'],
                ['HST -10',   '2026-07-30T10:00:00.000Z'],
            ];
            for (const [label, iso] of cases) {
                // All of these mean "30 July" to the user who picked them, and
                // NOW_UTC is 29 July — so every one is exactly 1 day out.
                expect([label, server.daysUntilTarget(iso, NOW_UTC, null)]).toEqual([label, 1]);
            }
        });

        it('leaves a genuine UTC-midnight row on its own day', () => {
            expect(server.intendedDayFromLocalMidnight(new Date('2026-07-30T00:00:00.000Z')))
                .toBe(Math.floor(Date.UTC(2026, 6, 30) / 86400000));
        });

        it('matches the client for a user whose device is in the same zone', () => {
            // What a London client computes: local-midnight Date, local day diff.
            const clientDays = daysUntilTarget(LONDON_MIDNIGHT_30_JULY, new Date('2026-07-29T11:00:00.000Z'));
            const serverDays = server.daysUntilTarget(LONDON_MIDNIGHT_30_JULY, NOW_UTC, 'Europe/London');
            // Only assert equality when this machine IS on London time; otherwise
            // just prove the server used the zone it was given.
            if (new Date('2026-07-29T23:00:00.000Z').getDate() === 30) {
                expect(serverDays).toBe(clientDays);
            }
            expect(serverDays).toBe(1);
        });

        it('handles a zone WEST of UTC too (New York midnight is the next UTC day)', () => {
            // 30 July 2026 00:00 in New York = 2026-07-30T04:00Z. A UTC reader
            // happens to agree here, but the zone must still be honoured.
            expect(server.daysUntilTarget('2026-07-30T04:00:00.000Z', NOW_UTC, 'America/New_York')).toBe(1);
        });

        it('falls back to the runtime day on a missing or bogus timezone rather than throwing', () => {
            expect(() => server.daysUntilTarget(LONDON_MIDNIGHT_30_JULY, NOW_UTC, null)).not.toThrow();
            expect(() => server.daysUntilTarget(LONDON_MIDNIGHT_30_JULY, NOW_UTC, 'Not/AZone')).not.toThrow();
        });

        // The other operand: "today". Fixing only the deadline left a Tokyo
        // user's server counting one day MORE than they do, under-reserving
        // every target. The offset is read off their own picker-written rows.
        it('infers the user\'s UTC offset from their own dated targets', () => {
            const row = (iso: string) => [{ target_date: iso }] as any[];
            expect(server.inferUtcOffsetMs(row('2026-07-29T23:00:00.000Z'))).toBe(3600000);        // +1 BST
            expect(server.inferUtcOffsetMs(row('2026-07-29T15:00:00.000Z'))).toBe(9 * 3600000);    // +9 JST
            expect(server.inferUtcOffsetMs(row('2026-07-30T04:00:00.000Z'))).toBe(-4 * 3600000);   // -4 EDT
            expect(server.inferUtcOffsetMs(row('2026-07-30T00:00:00.000Z'))).toBe(0);              //  0 UTC
            expect(server.inferUtcOffsetMs(row('2026-07-29T18:30:00.000Z'))).toBe(5.5 * 3600000);  // +5:30 IST
        });

        it('ignores bare-date and unparseable rows when inferring the offset', () => {
            expect(server.inferUtcOffsetMs([{ target_date: '2026-08-28' }] as any[])).toBeNull();
            expect(server.inferUtcOffsetMs([{ target_date: 'nonsense' }] as any[])).toBeNull();
            expect(server.inferUtcOffsetMs([] as any[])).toBeNull();
            // A bare date is skipped, the real instant behind it still counts.
            expect(server.inferUtcOffsetMs(
                [{ target_date: '2026-08-28' }, { target_date: '2026-07-29T23:00:00.000Z' }] as any[],
            )).toBe(3600000);
        });

        it('gives a Tokyo user the SAME days-left they would count themselves', () => {
            // 30 July 08:00 in Tokyo = 2026-07-29T23:00Z. To that user it is the
            // 30th; a raw UTC server thinks it is still the 29th.
            const tokyoNow = new Date('2026-07-29T23:00:00.000Z');
            // Their target: 5 Aug local midnight in Tokyo = 2026-08-04T15:00Z.
            const target = '2026-08-04T15:00:00.000Z';
            const offset = server.inferUtcOffsetMs([{ target_date: target }] as any[]);
            const today = server.todayDayNumber(tokyoNow, null, offset);

            expect(server.daysUntilTarget(target, tokyoNow, null, today)).toBe(6);
            // The regression, isolated to the "today" operand: the deadline is
            // recovered correctly (5 Aug local) but "today" is read as the UTC
            // day (29 Jul, while the user is already on the 30th), so the server
            // counted 7 — a full extra day to spread the money over, holding back
            // too little. The UTC day is pinned literally so this does not depend
            // on the test machine's timezone.
            const utcToday = Math.floor(Date.UTC(2026, 6, 29) / 86400000);
            expect(server.daysUntilTarget(target, tokyoNow, null, utcToday)).toBe(7);
        });

        it('reads a bare date-only deadline identically in every zone', () => {
            // No zone to honour — '2026-08-28' is the 28th for everyone.
            for (const tz of ['Europe/London', 'America/New_York', 'Asia/Tokyo', 'UTC', null]) {
                expect(server.daysUntilTarget('2026-08-28', NOW_UTC, tz)).toBe(30);
            }
        });
    });

    it('agrees on the final daily figure, not just the reservation', () => {
        // £120/day allowance, one HIGH £1000 target 30 days out → £33.33/day held
        // back → £86.67/day left. Both sides must land on the same pennies.
        const goals = [goal({ id: 'a', priority: 'high' })];
        const allowanceMinor = 12000;
        const srv = server.deriveGoalReserveMinor(
            goals.map((g) => ({ ...g, completed_at: null, archived_at: null, currency_code: null })),
            new Map(),
            NOW,
            null,
            allowanceMinor,
            null,
        );
        const client = deriveGoalReserve({ goals, now: NOW, allowancePerDay: 120 });

        expect(allowanceMinor - srv.appliedMinor).toBe(8667);
        expect(Math.round((120 - client.appliedPerDay) * 100)).toBe(8667);
    });
});

// ── Accepted plans (goal coach, 2026-10-08) ──────────────────────────────────
describe('an accepted plan replaces the deadline-derived reservation', () => {
    const plan = (over: Partial<NonNullable<ReservableGoal['plan']>> = {}): NonNullable<ReservableGoal['plan']> => ({
        amount: 35, cadence: 'weekly', firstDueDate: '2026-07-29', acceptedDay: '2026-07-20', ...over,
    });

    it('per-day: amount ÷ cadence days at weight 1, whatever the priority', () => {
        const r = deriveGoalReserve({ goals: [goal({ id: 'a', priority: 'low', plan: plan() })], now: NOW });
        expect(r.lines[0].weight).toBe(1);
        expect(r.requestedPerDay).toBeCloseTo(5, 10);
    });

    it('per-day: an undated goal with a plan reserves; a when-paid plan does not', () => {
        expect(deriveGoalReserve({ goals: [goal({ id: 'u', target_date: null, plan: plan() })], now: NOW }).requestedPerDay).toBeCloseTo(5, 10);
        expect(deriveGoalReserve({ goals: [goal({ id: 'w', plan: plan({ cadence: 'when_paid', firstDueDate: null }) })], now: NOW }).lines).toEqual([]);
    });

    it('per-day: never reserves more than what is left', () => {
        const r = deriveGoalReserve({ goals: [goal({ id: 'a', current_amount: 993, plan: plan() })], now: NOW });
        expect(r.requestedPerDay).toBeCloseTo(1, 10);
    });

    it('cycle: holds the plan contributions due in this cycle from acceptance to payday', () => {
        // Cycle 25 Jul → 25 Aug; weekly from 29 Jul → 29 Jul, 5, 12, 19 Aug = 4 × £35
        const r = deriveCycleGoalHold({
            goals: [goal({ id: 'a', target_date: null, plan: plan() })],
            cycleStart: new Date(2026, 6, 25),
            nextPayday: new Date(2026, 7, 25),
            now: NOW,
            contributions: [],
        });
        expect(r.requestedTotal).toBe(140);
        expect(r.lines[0].holdFraction).toBe(1);
    });

    it('cycle: a contribution mid-cycle does not move the hold, and the cap is still surfaced', () => {
        const r = deriveCycleGoalHold({
            goals: [goal({ id: 'a', target_date: null, current_amount: 35, plan: plan() })],
            cycleStart: new Date(2026, 6, 25),
            nextPayday: new Date(2026, 7, 25),
            now: NOW,
            contributions: [{ goal_id: 'a', amount: 35, created_at: new Date(2026, 6, 29) }],
            capBasis: 200,
        });
        expect(r.requestedTotal).toBe(140);
        expect(r.appliedTotal).toBe(100);
        expect(r.capped).toBe(true);
    });

    it('cycle: dates before acceptance are not held', () => {
        const r = deriveCycleGoalHold({
            goals: [goal({ id: 'a', target_date: null, plan: plan({ acceptedDay: '2026-08-10' }) })],
            cycleStart: new Date(2026, 6, 25),
            nextPayday: new Date(2026, 7, 25),
            now: new Date(2026, 7, 10, 12),
            contributions: [],
        });
        expect(r.requestedTotal).toBe(70); // 12 and 19 Aug
    });

    it('cycle: re-saving a plan mid-cycle does not let earlier contributions cancel the newer hold', () => {
        // Accepted again on 10 Aug (e.g. only the reason changed). £70 paid on
        // 29 Jul and 5 Aug covered dates the new hold no longer counts; only
        // contributions from 10 Aug on count against the £70 still held.
        const r = deriveCycleGoalHold({
            goals: [goal({ id: 'a', target_date: null, current_amount: 70, plan: plan({ acceptedDay: '2026-08-10' }) })],
            cycleStart: new Date(2026, 6, 25),
            nextPayday: new Date(2026, 7, 25),
            now: new Date(2026, 7, 10, 12),
            contributions: [
                { goal_id: 'a', amount: 35, created_at: new Date(2026, 6, 29) },
                { goal_id: 'a', amount: 35, created_at: new Date(2026, 7, 5) },
            ],
        });
        expect(r.requestedTotal).toBe(70);
        expect(r.lines[0].contributedThisCycle).toBe(0);
    });
});
