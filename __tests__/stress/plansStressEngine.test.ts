// Stress A: engine invariants for planned days (lib/safeToSpend.ts, 2026-10-01).
//
// Seeded, randomised users (budget 0..5000, three cadences, paydays anywhere incl.
// weekends, bills, goals, linked vs manual cash, unlogged-day pacing, random `now`)
// with 0..6 random plans (outside the window, duplicates on one date, amounts 0..3×pool,
// plans on today / tomorrow / the last day). The oracle re-derives every plan-aware
// figure from the spec's formulas with plain arithmetic on the PLAN-LESS result of the
// same call; it shares no code with spreadPlannedPool. Cross-surface checks compare
// different producers (the engine vs previewPlannedDay / ordinaryDayAllowance /
// comebackOffer) of the same quantity.
//
// Failing seed + repro are printed by runProperty; replay with that seed and count 1.
// No time zone is pinned here: run under TZ=… (see the task's per-zone loop).

import { isDeepStrictEqual } from 'node:util';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type PlannedDay, type SafeToSpendInputs, type SafeToSpendResult } from '../../lib/safeToSpend';
import { ordinaryDayAllowance } from '../../lib/safeToSpendTrend';
import { comebackOffer, previewPlannedDay } from '../../lib/spendPlans';
import { withoutGoalReserve } from '../../lib/goalReserve';
import { breakdownPerDay, buildSafeToSpendBreakdown, displayBreakdown } from '../../lib/safeToSpendBreakdown';
import {
    CATEGORIES, HOME, RANGE_END, RANGE_START, baseInputs, check, expense, genGoals, genProfile, genSubscriptions,
    keyFromNumber, localAt, localNumber, near, numberFromKey, runProperty, type PropertyCtx,
} from './plansStressKit';

const COUNT = 4000;

/** What the generator actually exercised: asserted below so a degenerate generator cannot pass vacuously. */
const cov: Record<string, number> = {};
const hit = (name: string): void => { cov[name] = (cov[name] ?? 0) + 1; };

interface World { inputs: SafeToSpendInputs; planless: SafeToSpendResult; nowNum: number; n: number; pool: number }

/** A random user at a random instant, plus its plan-less result and an INDEPENDENT day count. */
function world(ctx: PropertyCtx, opts: { stretch?: boolean } = {}): World {
    const { rng } = ctx;
    const nowNum = rng.int(RANGE_START, RANGE_END);
    const now = localAt(nowNum, rng.pick([0, 0, 1, 6, 12, 18, 23, 23]), rng.int(0, 59));
    const profile = genProfile(rng, nowNum, { stretch: opts.stretch });
    const subscriptions = genSubscriptions(rng, nowNum);
    const goals = genGoals(rng, nowNum);
    const cashKnown = rng.chance(0.6);
    const liquidCash = cashKnown ? rng.money(0, 6000) : null;
    const hasLinkedCashAccount = cashKnown ? rng.chance(0.4) : undefined;
    const skeleton = baseInputs(profile, now, {
        subscriptions, goals, liquidCash, hasLinkedCashAccount, walletBalance: liquidCash ?? 0,
        reserveForTargets: rng.chance(0.85),
    });
    const probe = deriveSafeToSpend(skeleton);
    const cycleStartNum = localNumber(probe.payCycle.cycleStart);

    const transactions = [];
    const count = rng.pick([0, 0, 3, 8, 15, 25]);
    for (let i = 0; i < count; i++) {
        const dayNum = rng.int(Math.min(cycleStartNum, nowNum), nowNum);
        const hour = dayNum === nowNum ? rng.int(0, now.getHours()) : rng.int(0, 23);
        const at = localAt(dayNum, hour, dayNum === nowNum && hour === now.getHours() ? 0 : rng.int(0, 59));
        const kind = rng.int(0, 19);
        const amount = rng.money(0.5, rng.chance(0.1) ? 600 : 90);
        if (kind === 0) transactions.push(expense(at, amount, { amount: amount }));                       // income
        else if (kind === 1) transactions.push(expense(at, amount, { category: 'Goal' }));                // transfer
        else if (kind === 2) transactions.push(expense(at, amount, { bank_account_id: 'b1', currency_code: 'EUR' })); // foreign linked
        else transactions.push(expense(at, amount, { category: rng.pick(CATEGORIES), bank_account_id: rng.chance(0.3) ? 'b1' : null, currency_code: HOME }));
    }
    const inputs: SafeToSpendInputs = { ...skeleton, transactions };
    const planless = deriveSafeToSpend(inputs);
    const n = Math.max(1, localNumber(planless.payCycle.nextPayday) - nowNum);
    return { inputs, planless, nowNum, n, pool: planless.dailyAllowance * n };
}

/** 0..6 plans: some outside the window, duplicates on one date, amounts 0..3×pool. */
function genPlans(ctx: PropertyCtx, w: World): PlannedDay[] {
    const { rng } = ctx;
    const plans: PlannedDay[] = [];
    const count = rng.pick([0, 1, 1, 2, 3, 4, 6]);
    const amountMax = w.pool > 0 ? w.pool * 3 : 200;
    for (let i = 0; i < count; i++) {
        const where = rng.int(0, 9);
        const dayNum = where === 0 ? w.nowNum - rng.int(1, 4)                  // past
            : where === 1 ? w.nowNum + w.n + rng.int(0, 5)                      // payday or later
            : where === 2 ? w.nowNum                                             // today
            : where === 3 ? w.nowNum + 1                                         // tomorrow
            : where === 4 ? w.nowNum + w.n - 1                                   // last day
            : w.nowNum + rng.int(0, Math.max(0, w.n - 1));
        const amount = rng.pick([0, 0.01, rng.money(0, amountMax), rng.money(0, amountMax), rng.money(0, w.pool || 50)]);
        plans.push({ date: keyFromNumber(dayNum), amount, label: rng.chance(0.5) ? `p${i}` : null, id: `id-${i}` });
        if (rng.chance(0.15)) plans.push({ date: keyFromNumber(dayNum), amount: rng.money(0, amountMax), id: `dup-${i}` }); // duplicate date, later wins
    }
    return plans;
}

interface Oracle {
    inWindow: Map<number, PlannedDay>;
    S: number; k: number; shortfall: number;
    daily: number; before: number; projected: number | null;
}

/** The spec's formulas, re-derived from the PLAN-LESS result with plain arithmetic. */
function oracle(w: World, plans: PlannedDay[]): Oracle {
    const { planless: r0, nowNum, n } = w;
    const inWindow = new Map<number, PlannedDay>();
    for (const p of plans) {                                   // later duplicate wins
        const d = numberFromKey(p.date);
        if (!(p.amount >= 0) || !Number.isFinite(p.amount)) continue;
        if (d >= nowNum && d <= nowNum + n - 1) inWindow.set(d, p);
    }
    const transform = (base: number, days: number, first: number) => {
        const pool = base * days;
        const mine = [...inWindow.entries()].filter(([d]) => d >= first);
        const S = mine.reduce((t, [, p]) => t + p.amount, 0);
        const k = mine.length;
        const shared = k < days ? Math.max(0, (pool - S) / (days - k)) : 0;
        const firstPlan = inWindow.get(first);
        return { value: firstPlan ? Math.min(firstPlan.amount, Math.max(0, pool)) : shared, S, k, shortfall: Math.max(0, S - pool) };
    };
    if (inWindow.size === 0) {
        return { inWindow, S: 0, k: 0, shortfall: 0, daily: r0.dailyAllowance, before: r0.allowanceBeforeGoalHold, projected: r0.projectedTomorrowAllowance };
    }
    const today = transform(r0.dailyAllowance, n, nowNum);
    return {
        inWindow, S: today.S, k: today.k, shortfall: today.shortfall,
        daily: today.value,
        before: transform(r0.allowanceBeforeGoalHold, n, nowNum).value,
        projected: r0.projectedTomorrowAllowance == null ? null : transform(r0.projectedTomorrowAllowance, Math.max(1, n - 1), nowNum + 1).value,
    };
}

const finiteNonNegative = (v: number | null, name: string, detail: unknown) => {
    if (v == null) return;
    check(Number.isFinite(v) && v >= 0 && !Object.is(v, -0), `${name} must be finite and not negative`, { [name]: v, detail });
};

describe('A. engine invariants under random plans', () => {
    it('the independent day count agrees with payCycle.daysRemaining', () => {
        runProperty('daysRemaining', 1_000_000, COUNT, ctx => {
            const w = world(ctx);
            ctx.repro({ inputs: { ...w.inputs, transactions: w.inputs.transactions.length } });
            check(w.planless.payCycle.daysRemaining === w.n, 'daysRemaining != independent calendar count', { engine: w.planless.payCycle.daysRemaining, indep: w.n });
        });
    });

    it('(1) no plans, or only plans outside the window = the full result is deep-equal to the call without the field', () => {
        runProperty('noPlansIdentical', 2_000_000, COUNT, ctx => {
            const w = world(ctx);
            ctx.repro({ profile: w.inputs.profile, now: w.inputs.now });
            for (const plannedDays of [undefined, null, [] as PlannedDay[]]) {
                const r = deriveSafeToSpend({ ...w.inputs, plannedDays });
                check(isDeepStrictEqual(r, w.planless), 'result changed with an empty plannedDays', { plannedDays });
            }
            // Plans that all sit outside today … payday-1 are ignored too (the engine must not apply them).
            const outside: PlannedDay[] = [
                { date: keyFromNumber(w.nowNum - 1), amount: 77 },
                { date: keyFromNumber(w.nowNum + w.n), amount: 77 },
                { date: keyFromNumber(w.nowNum + w.n + 9), amount: 5 },
            ];
            const r = deriveSafeToSpend({ ...w.inputs, plannedDays: outside });
            // A plan for yesterday can still sit in THIS week, and the week keeps what it allowed
            // (2026-10-28 audit), so the weekly figure is left out; every daily figure must match.
            const { weekly: _w, ...daily } = r;
            const { weekly: _pw, ...planlessDaily } = w.planless;
            check(isDeepStrictEqual(daily, planlessDaily), 'plans outside the window changed the result', { outside });
        });
    });

    it('(2)(3)(4) plan-aware figures: never NaN / Infinity / negative; match the spec formulas; pool is conserved', () => {
        runProperty('planFormulas', 3_000_000, COUNT, ctx => {
            const w = world(ctx);
            const plans = genPlans(ctx, w);
            ctx.repro({ profile: w.inputs.profile, now: w.inputs.now, base: w.planless.dailyAllowance, n: w.n, plans });
            const r = deriveSafeToSpend({ ...w.inputs, plannedDays: plans });
            const o = oracle(w, plans);
            const detail = { plans, n: w.n, base: w.planless.dailyAllowance, pool: w.pool, S: o.S, k: o.k };

            for (const name of ['dailyAllowance', 'safeToSpend', 'allowanceBeforeGoalHold', 'projectedTomorrowAllowance', 'planShortfall', 'allowanceWithoutPlans'] as const) {
                finiteNonNegative(r[name], name, detail);
            }
            check(Number.isFinite(r.planAdjustment), 'planAdjustment must be finite', { v: r.planAdjustment, detail });

            check(near(r.allowanceWithoutPlans, w.planless.dailyAllowance), 'allowanceWithoutPlans != the plan-less dailyAllowance', detail);
            check(near(r.dailyAllowance, o.daily), 'dailyAllowance != spec', { got: r.dailyAllowance, want: o.daily, detail });
            check(near(r.allowanceBeforeGoalHold, o.before), 'allowanceBeforeGoalHold != spec', { got: r.allowanceBeforeGoalHold, want: o.before, detail });
            check(near(r.planShortfall, o.shortfall), 'planShortfall != max(0, S - pool)', { got: r.planShortfall, want: o.shortfall, detail });
            check(near(r.planAdjustment, r.dailyAllowance - r.allowanceWithoutPlans), 'planAdjustment != daily - base', detail);
            check(near(r.safeToSpend, r.dailyAllowance <= 0 ? 0 : Math.max(0, r.dailyAllowance - r.todaySpending)), 'safeToSpend != daily - spent', detail);
            check((r.projectedTomorrowAllowance == null) === (o.projected == null), 'projectedTomorrow null-ness changed', detail);
            if (o.projected != null) check(near(r.projectedTomorrowAllowance as number, o.projected), 'projectedTomorrow != spec', { got: r.projectedTomorrowAllowance, want: o.projected, detail });

            // (4) today planned => min(amount, pool).
            const today = o.inWindow.get(w.nowNum);
            hit('scenarios');
            if (o.inWindow.size > 0) hit('plansInWindow');
            if (today) hit('plannedToday');
            if (today && today.amount > w.pool) hit('plannedTodayOverPool');
            if ([...o.inWindow.keys()].some(d => d > w.nowNum)) hit('plansAhead');
            if (o.shortfall > 0) hit('shortfall');
            if (o.inWindow.size === w.n) hit('everyDayPlanned');
            if (w.pool <= 0) hit('zeroPool');
            if (r.projectedTomorrowAllowance == null) hit('lastDay');
            if (w.inputs.hasLinkedCashAccount === true) hit('linkedCash');
            if (w.inputs.hasLinkedCashAccount === false) hit('manualCash');
            if ((w.inputs.goals ?? []).length > 0) hit('goals');
            if ((r.goalReserve.appliedTotal ?? 0) > 0) hit('goalHoldApplied');
            if ((w.inputs.subscriptions ?? []).length > 0) hit('bills');
            if (r.pacingMode !== 'normal') hit('pacing');
            if (plans.some((p, i) => plans.findIndex(q => q.date === p.date) !== i)) hit('duplicateDates');
            check((r.plannedToday != null) === (today != null), 'plannedToday presence', detail);
            if (today) check(near(r.dailyAllowance, Math.min(today.amount, w.pool)), 'today planned: dailyAllowance != min(amount, pool)', detail);
            const ahead = [...o.inWindow.entries()].filter(([d]) => d > w.nowNum).sort((a, b) => a[0] - b[0]);
            check(isDeepStrictEqual(r.plansAhead.map(p => p.date), ahead.map(([d]) => keyFromNumber(d))), 'plansAhead dates', detail);

            // (3) conservation, on the days where today is unplanned (then the headline IS the shared figure).
            // k === n is the spec's explicit `0` branch: nothing is shared and any leftover is not redistributed.
            if (o.inWindow.size > 0 && !today && o.k < w.n && o.S <= w.pool) {
                check(near(r.dailyAllowance * (w.n - o.k) + o.S, w.pool, 1e-9), 'shared x (n-k) + S != pool', detail);
            }
            if (o.S > w.pool) check(r.dailyAllowance === 0 || today != null, 'S > pool and today unplanned: the shared figure must be 0', detail);
        });
    });

    it('(5) stretch mode ignores plans entirely', () => {
        runProperty('stretchIgnoresPlans', 4_000_000, COUNT, ctx => {
            const w = world(ctx, { stretch: true });
            check(w.planless.isStretchMode, 'generator must produce a stretch user');
            const plans: PlannedDay[] = Array.from({ length: ctx.rng.int(1, 5) }, (_, i) => ({
                date: keyFromNumber(w.nowNum + ctx.rng.int(0, 12)), amount: ctx.rng.money(0, 500), id: `s${i}`,
            }));
            ctx.repro({ profile: w.inputs.profile, plans });
            const r = deriveSafeToSpend({ ...w.inputs, plannedDays: plans });
            check(isDeepStrictEqual(r, w.planless), 'stretch result changed when plans were passed', { plans });
        });
    });
});

describe('A++. "Why this number" reconciles with the engine, plan row included', () => {
    it('pool / days + plan row = dailyAllowance; the printed lines add up to the minor unit', () => {
        runProperty('breakdownReconciles', 6_000_000, COUNT, ctx => {
            const w = world(ctx);
            const plans = genPlans(ctx, w);
            ctx.repro({ profile: w.inputs.profile, now: w.inputs.now, plans, n: w.n });
            for (const plannedDays of [undefined, plans]) {
                const engine = deriveSafeToSpend({ ...w.inputs, plannedDays });
                // The dashboard hands the sheet the result WITHOUT the goal hold for a user who opted out of reserving.
                const r = w.inputs.reserveForTargets === false ? withoutGoalReserve(engine) : engine;
                const b = buildSafeToSpendBreakdown(r);
                check(Math.abs(breakdownPerDay(b) - r.dailyAllowance) < 1e-5, 'breakdown pool / days + plan != dailyAllowance', { implied: breakdownPerDay(b), engine: r.dailyAllowance, basis: b.basis, plan: b.plan });
                check((b.plan != null) === (Math.abs(r.planAdjustment) > 1e-6), 'a plan row must exist exactly when the plan moves today\'s number', { plan: b.plan, adj: r.planAdjustment });
                check(Math.abs((b.perDayBeforePlan as number) - r.allowanceWithoutPlans) < 1e-9, 'perDayBeforePlan != allowanceWithoutPlans');
                const d = displayBreakdown(b, 100);
                if (d.plan && d.perDay != null && d.perDayBeforePlan != null) {
                    check(Math.abs(d.perDayBeforePlan + d.plan.amount - d.perDay) < 1e-9, 'printed: before + plan != your daily amount', { d: { before: d.perDayBeforePlan, plan: d.plan.amount, perDay: d.perDay } });
                    hit('breakdownPlanRowChecked');
                }
                check(Math.abs(d.rows.reduce((t, x) => t + x.amount, 0) - d.pool) < 1e-9, 'printed rows do not add up to the printed pool');
                hit('breakdownChecked');
            }
        });
    });
});

describe('A+. the same number from different producers', () => {
    it('previewPlannedDay / ordinaryDayAllowance / comebackOffer agree with the engine', () => {
        runProperty('crossSurface', 5_000_000, COUNT, ctx => {
            const w = world(ctx);
            const existing = genPlans(ctx, w);
            const r0 = w.planless;
            if (r0.allowanceWithoutPlans <= 0) return;
            const now = w.inputs.now as Date;
            const targetNum = w.nowNum + ctx.rng.int(0, w.n - 1);
            const amount = ctx.rng.money(0, Math.max(1, w.pool * 1.2));
            ctx.repro({ profile: w.inputs.profile, now, existing, targetNum, amount, base: r0.dailyAllowance, n: w.n });

            // Everything but the target's own date, as the sheet holds them: previewPlannedDay REPLACES the target.
            const targetKey = keyFromNumber(targetNum);
            const preview = previewPlannedDay(r0, targetKey, amount, existing, { now });
            const withTarget: PlannedDay[] = [...existing.filter(p => p.date !== targetKey), { date: targetKey, amount }];
            const r1 = deriveSafeToSpend({ ...w.inputs, plannedDays: withTarget });

            check(preview.inWindow, 'a date inside the window must preview as inWindow', { targetKey });
            if (targetNum === w.nowNum) {
                check(near(preview.plannedAllowance, r1.dailyAllowance), 'preview.plannedAllowance != engine dailyAllowance on a planned today', { preview, engine: r1.dailyAllowance });
            } else if (!r1.plannedToday) {
                check(near(preview.otherDaily, r1.dailyAllowance), 'preview.otherDaily != engine dailyAllowance on an unplanned today', { preview, engine: r1.dailyAllowance });
                check(near(ordinaryDayAllowance(r1, now), r1.dailyAllowance), 'ordinaryDayAllowance != engine dailyAllowance on an unplanned today', { ord: ordinaryDayAllowance(r1, now), engine: r1.dailyAllowance });
            }
            // The ordinary day never reads the plan-less base once a plan is in the window, and equals it when none is.
            const ordinary = ordinaryDayAllowance(r1, now);
            check(Number.isFinite(ordinary) && ordinary >= 0, 'ordinaryDayAllowance must be finite and not negative', { ordinary });
            if (r1.plansAhead.length === 0 && !r1.plannedToday) check(near(ordinary, r1.allowanceWithoutPlans), 'no plan in window: ordinary != base');

            // comebackOffer: spend past today's number, then the offer's pace is tomorrow's projection.
            const over = deriveSafeToSpend({
                ...w.inputs,
                plannedDays: existing,
                transactions: [...w.inputs.transactions, expense(localAt(w.nowNum, 0, 1), Math.max(500, w.pool * 2 + 50), { category: 'Food', bank_account_id: null })],
            });
            const offer = comebackOffer(over, { now });
            if (offer) {
                const tomorrowKey = keyFromNumber(w.nowNum + 1);
                const tomorrowPlanned = over.plansAhead.some(p => p.date === tomorrowKey);
                check(near(offer.dailyAmount, over.projectedTomorrowWithoutPlans as number), 'offer.dailyAmount != projectedTomorrowWithoutPlans');
                if (!tomorrowPlanned) {
                    check(near(offer.unplannedDaily, over.projectedTomorrowAllowance as number), 'offer.unplannedDaily != projectedTomorrowAllowance (tomorrow unplanned)', { offer, projected: over.projectedTomorrowAllowance });
                }
                check(offer.days === w.n - 1, 'offer.days != n - 1', { offer, n: w.n });
                check(offer.endsOn === keyFromNumber(w.nowNum + w.n - 1), 'offer.endsOn != the day before payday', { offer });
                check(offer.startDay === tomorrowKey, 'offer.startDay != tomorrow', { offer });
            }
        });
    });
});

it('the generator reaches the interesting states (coverage floor)', () => {
    const floor: Record<string, number> = {
        scenarios: 3999, breakdownChecked: 7999, breakdownPlanRowChecked: 1500, plansInWindow: 2000, plannedToday: 400, plannedTodayOverPool: 100, plansAhead: 1500, shortfall: 200,
        zeroPool: 50, lastDay: 50, linkedCash: 300, manualCash: 300, goals: 300, goalHoldApplied: 100, bills: 800, pacing: 300, duplicateDates: 200,
    };
    console.log('plansStressEngine coverage', JSON.stringify(cov));
    const short = Object.entries(floor).filter(([name, min]) => (cov[name] ?? 0) < min).map(([name, min]) => `${name}: ${cov[name] ?? 0} < ${min}`);
    expect(short).toEqual([]);
});
