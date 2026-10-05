// Stress D: previewPlannedDay (lib/spendPlans.ts, 2026-10-01): "one plan may never push
// another day below HALF its normal number".
//
// Seeded, synthetic plan-less results (base pace 0..120, 1..45 days, any minor-unit
// factor incl. 3-decimal OMR and 0-decimal JPY) with random existing plans; the checks
// use plain arithmetic on (base, n, plans), not the code under test:
//   * planning exactly maxAmount leaves every other day >= half the plan-less pace;
//   * maxAmount + one minor unit reports fits:false;
//   * stacking plans, each at its own maxAmount (computed sequentially), never drives
//     any ordinary day below half the pace;
//   * re-planning the same date replaces it (never double-counts);
//   * a date outside today .. payday-1 (past, payday, garbage) is not plannable.
// A final group runs the same promise against the real engine (deriveSafeToSpend).

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type PlannedDay } from '../../lib/safeToSpend';
import { previewPlannedDay, type PlanPreviewBase } from '../../lib/spendPlans';
import {
    RANGE_END, RANGE_START, baseInputs, check, genProfile, keyFromNumber, localAt, localNumber, runProperty, type PropertyCtx,
} from './plansStressKit';

const COUNT = 4000;
const FACTORS = [1, 100, 100, 100, 1000] as const;
const stats: Record<string, number> = {};
const bump = (k: string): void => { stats[k] = (stats[k] ?? 0) + 1; };

interface Synth { base: number; n: number; factor: number; todayNum: number; now: Date; plans: PlannedDay[]; baseResult: PlanPreviewBase }

function synth(ctx: PropertyCtx): Synth {
    const { rng } = ctx;
    const factor = rng.pick(FACTORS);
    const todayNum = rng.int(RANGE_START, RANGE_END);
    const n = rng.pick([1, 2, 3, 7, 13, 14, 28, 31, rng.int(1, 45)]);
    const base = rng.chance(0.05) ? 0 : Math.round(rng.float(0.5, 120) * factor) / factor;
    const plans: PlannedDay[] = [];
    // Existing plans only where the earlier ones left room (sequential max), so the start state is reachable.
    const k = rng.pick([0, 0, 1, 2, 3]);
    const baseResult: PlanPreviewBase = { allowanceWithoutPlans: base, payCycle: { daysRemaining: n } };
    const now = localAt(todayNum, rng.pick([0, 6, 12, 23]), rng.int(0, 59));
    for (let i = 0; i < k; i++) {
        const date = keyFromNumber(todayNum + rng.int(0, n - 1));
        if (plans.some(p => p.date === date)) continue;
        const room = previewPlannedDay(baseResult, date, 0, plans, { now, minorUnitFactor: factor }).maxAmount;
        plans.push({ date, amount: rng.pick([room, room, Math.round(room * rng.float(0, 1) * factor) / factor]) });
    }
    return { base, n, factor, todayNum, now, plans, baseResult };
}

const sumOthers = (plans: PlannedDay[], date: string): { S: number; k: number } => {
    const others = plans.filter(p => p.date !== date);
    return { S: others.reduce((t, p) => t + p.amount, 0), k: others.length };
};

describe('D. previewPlannedDay invariants', () => {
    it('planning exactly maxAmount keeps every other day >= half the pace; one unit more does not fit', () => {
        runProperty('previewMax', 40_000_000, COUNT, ctx => {
            const s = synth(ctx);
            const { rng } = ctx;
            const date = keyFromNumber(s.todayNum + rng.int(0, s.n - 1));
            ctx.repro({ base: s.base, n: s.n, factor: s.factor, plans: s.plans, date });
            const opts = { now: s.now, minorUnitFactor: s.factor };
            const probe = previewPlannedDay(s.baseResult, date, 0, s.plans, opts);
            const { S, k } = sumOthers(s.plans, date);
            const pool = s.base * s.n;
            const rawMax = pool - S - Math.max(0, s.n - k - 1) * s.base / 2;       // the documented formula, plain arithmetic
            const unit = 1 / s.factor;

            check(probe.inWindow, 'an in-window date must be inWindow', { date });
            check(Number.isFinite(probe.maxAmount) && probe.maxAmount >= 0, 'maxAmount finite and >= 0', { probe });
            check(probe.maxAmount <= Math.max(0, rawMax) + 1e-7, 'maxAmount above the documented cap', { probe, rawMax });
            check(probe.maxAmount >= Math.max(0, rawMax) - unit - 1e-7, 'maxAmount floors by more than one minor unit', { probe, rawMax });
            // Whole minor units: "Plan £75" must be typeable (and OMR keeps its third decimal).
            check(Math.abs(probe.maxAmount * s.factor - Math.round(probe.maxAmount * s.factor)) < 1e-6, 'maxAmount is not a whole number of minor units', { probe });

            // Planning exactly the max: it fits, and every OTHER day reads >= half the pace.
            const atMax = previewPlannedDay(s.baseResult, date, probe.maxAmount, s.plans, opts);
            check(atMax.fits, 'maxAmount must fit itself', { atMax, probe });
            const unplanned = s.n - k - 1;
            if (unplanned > 0 && rawMax >= 0) {
                const others = (pool - S - probe.maxAmount) / unplanned;                        // plain arithmetic
                check(others >= s.base / 2 - 1e-7, 'planning exactly maxAmount pushed another day below half the pace', { others, half: s.base / 2, probe });
                check(Math.abs(atMax.otherDaily - others) < 1e-7 && atMax.otherDays === unplanned, 'preview.otherDaily/otherDays disagree with the arithmetic', { atMax, others, unplanned });
                bump('max.checkedOthers');
            }
            // One minor unit more never fits.
            const over = previewPlannedDay(s.baseResult, date, probe.maxAmount + unit, s.plans, opts);
            check(!over.fits, 'maxAmount + one minor unit reported fits:true', { over, probe });
            bump('max.checked');
            if (probe.maxAmount === 0) bump('max.zero');
        });
    });

    it('stacking plans, each at its own maxAmount, never drives an ordinary day below half the pace', () => {
        runProperty('previewStack', 50_000_000, COUNT, ctx => {
            const { rng } = ctx;
            const factor = rng.pick(FACTORS);
            const todayNum = rng.int(RANGE_START, RANGE_END);
            const n = rng.pick([2, 3, 7, 14, 28, rng.int(2, 40)]);
            const base = Math.round(rng.float(1, 100) * factor) / factor;
            const baseResult: PlanPreviewBase = { allowanceWithoutPlans: base, payCycle: { daysRemaining: n } };
            const now = localAt(todayNum, 12);
            const opts = { now, minorUnitFactor: factor };
            const plans: PlannedDay[] = [];
            ctx.repro({ base, n, factor });
            const order = Array.from({ length: n }, (_, i) => i).sort(() => rng.float(-1, 1));
            for (const offset of order.slice(0, rng.int(1, Math.min(n, 8)))) {
                const date = keyFromNumber(todayNum + offset);
                const room = previewPlannedDay(baseResult, date, 0, plans, opts);
                if (room.maxAmount <= 0) continue;
                const amount = rng.pick([room.maxAmount, room.maxAmount, Math.round(room.maxAmount * rng.float(0.1, 1) * factor) / factor || 1 / factor]);
                const after = previewPlannedDay(baseResult, date, amount, plans, opts);
                check(after.fits, 'a figure at or below maxAmount must fit', { after, amount, room });
                plans.push({ date, amount });
                const S = plans.reduce((t, p) => t + p.amount, 0);
                const unplanned = n - plans.length;
                if (unplanned > 0) {
                    const each = (base * n - S) / unplanned;
                    check(each >= base / 2 - 1e-7, 'stacked plans pushed an ordinary day below half the pace', { each, half: base / 2, plans, base, n });
                    bump('stack.checked');
                }
            }
        });
    });

    it('re-planning the same date replaces it: the result does not depend on the old plan for that date', () => {
        runProperty('previewReplace', 60_000_000, COUNT, ctx => {
            const s = synth(ctx);
            const { rng } = ctx;
            const date = keyFromNumber(s.todayNum + rng.int(0, s.n - 1));
            const opts = { now: s.now, minorUnitFactor: s.factor };
            const amount = Math.round(rng.float(0, Math.max(1, s.base * s.n)) * s.factor) / s.factor;
            const without = s.plans.filter(p => p.date !== date);
            ctx.repro({ base: s.base, n: s.n, plans: s.plans, date, amount });
            const fresh = previewPlannedDay(s.baseResult, date, amount, without, opts);
            for (const old of [0, 1, 7.77, s.base * s.n * 2]) {
                const replaced = previewPlannedDay(s.baseResult, date, amount, [...without, { date, amount: old }], opts);
                check(JSON.stringify(replaced) === JSON.stringify(fresh), 're-planning a date double-counted its old amount', { old, replaced, fresh });
            }
            bump('replace.checked');
        });
    });

    it('a date outside today .. the day before payday is not plannable (past, payday, garbage)', () => {
        runProperty('previewWindow', 70_000_000, COUNT, ctx => {
            const s = synth(ctx);
            const { rng } = ctx;
            const opts = { now: s.now, minorUnitFactor: s.factor };
            const bad = [
                keyFromNumber(s.todayNum - rng.int(1, 30)),           // past
                keyFromNumber(s.todayNum + s.n),                       // payday itself
                keyFromNumber(s.todayNum + s.n + rng.int(1, 40)),
                '2026-02-30', '2026-13-01', '', 'tonight', '2026-1-5',
            ];
            ctx.repro({ base: s.base, n: s.n, bad });
            for (const date of bad) {
                const p = previewPlannedDay(s.baseResult, date, rng.money(0, 500), s.plans, opts);
                check(!p.inWindow && !p.fits && p.maxAmount === 0, 'an out-of-window date must be inert', { date, p });
                check(Number.isFinite(p.otherDaily) && p.otherDaily >= 0, 'otherDaily finite', { p });
            }
            // Local midnight edges: 00:30 and 23:30 on the same day agree about "today".
            const late = previewPlannedDay(s.baseResult, keyFromNumber(s.todayNum), 1, [], { now: localAt(s.todayNum, 23, 30), minorUnitFactor: s.factor });
            const early = previewPlannedDay(s.baseResult, keyFromNumber(s.todayNum), 1, [], { now: localAt(s.todayNum, 0, 30), minorUnitFactor: s.factor });
            check(late.inWindow && early.inWindow, 'today must be plannable at 00:30 and 23:30 local', { late, early });
            bump('window.checked');
        });
    });
});

describe('D+. the half-pace promise holds against the real engine', () => {
    it('plan at maxAmount, derive: every unplanned day >= half the plan-less pace', () => {
        runProperty('previewEngine', 80_000_000, 2500, ctx => {
            const { rng } = ctx;
            const nowNum = rng.int(RANGE_START, RANGE_END);
            const now = localAt(nowNum, rng.pick([0, 12, 23]), rng.int(0, 59));
            const profile = genProfile(rng, nowNum, { budget: rng.money(100, 4500) });
            const inputs = baseInputs(profile, now);
            const r0 = deriveSafeToSpend(inputs);
            const n = Math.max(1, localNumber(r0.payCycle.nextPayday) - nowNum);
            const base = r0.dailyAllowance;
            if (base <= 0) return;
            const plans: PlannedDay[] = [];
            ctx.repro({ profile, now, n, base });
            for (let i = 0, steps = rng.int(1, 4); i < steps; i++) {
                const date = keyFromNumber(nowNum + rng.int(0, n - 1));
                if (plans.some(p => p.date === date)) continue;
                const pv = previewPlannedDay(r0, date, 0, plans, { now });
                if (pv.maxAmount <= 0) continue;
                plans.push({ date, amount: pv.maxAmount });
            }
            if (!plans.length) return;
            const r1 = deriveSafeToSpend({ ...inputs, plannedDays: plans });
            const S = plans.reduce((t, p) => t + p.amount, 0);
            const unplanned = n - plans.length;
            const todayPlanned = plans.some(p => p.date === keyFromNumber(nowNum));
            if (unplanned > 0 && !todayPlanned) {
                check(r1.dailyAllowance >= base / 2 - 1e-7, 'engine: an ordinary day fell below half the plan-less pace', { got: r1.dailyAllowance, half: base / 2, plans });
                check(Math.abs(r1.dailyAllowance - (base * n - S) / unplanned) < 1e-7, 'engine ordinary day != (pool - S) / (n - k)', { got: r1.dailyAllowance, plans });
                bump('engine.checked');
            }
            if (todayPlanned) check(Math.abs(r1.dailyAllowance - Math.min(plans.find(p => p.date === keyFromNumber(nowNum))!.amount, base * n)) < 1e-7, 'engine planned today != its amount', { got: r1.dailyAllowance, plans });
        });
    });
});

it('previews reach the states they claim to (coverage floor)', () => {
    const floor: Record<string, number> = {
        'max.checked': 3999, 'max.checkedOthers': 2000, 'stack.checked': 2000, 'replace.checked': 3999, 'window.checked': 3999, 'engine.checked': 600,
    };
    const short = Object.entries(floor).filter(([k, v]) => (stats[k] ?? 0) < v).map(([k, v]) => `${k}: ${stats[k] ?? 0} < ${v}`);
    console.log('plansStressPreview', JSON.stringify(stats));
    expect(short).toEqual([]);
});
