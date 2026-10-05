// Stress B: whole-cycle trajectories (lib/safeToSpend.ts + lib/spendPlans.ts, 2026-10-01).
//
// A user is simulated day by day, from the first day of a pay cycle to the day before
// payday: each local day the engine is read in the morning, the user decides what to
// spend from the number they see at noon (exactly the allowance / a random 0-150 % of
// it / nothing), the spend is logged at 14:00 and the engine is read again at 23:30
// (that is "From tomorrow"). The promise under test:
//
//     projectedTomorrowAllowance(evening of d)  ==  dailyAllowance(morning of d+1)
//
// with and without plans, incl. a plan on today and on tomorrow. The cycle spans the
// UK (25 Oct), US (1 Nov), Sydney (4 Oct) and NZ (27 Sep) clock changes because the
// start days are drawn from 15 Aug .. 30 Oct; the zone itself comes from the shell.
//
// ORACLES. The "simple" group (budget mode, cash that cannot bind, a log every day)
// has a plain-arithmetic oracle written from the spec: pool = (cycle budget - spent
// before today), n = calendar days to payday, plans spread as in the spec. The
// "complex" group (bills, goals, binding cash, silent days) cannot have one, so each
// trajectory-day also derives a PLAN-LESS control on the very same transactions: a
// plan may not break a promise the plan-less engine keeps (pre-existing drift in the
// plan-less engine is counted and reported, never blamed on plans).

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type PlannedDay, type SafeToSpendInputs, type SafeToSpendResult, type SafeToSpendSubscription, type SafeToSpendTxn } from '../../lib/safeToSpend';
import { deriveYesterdayAllowance, hasOrdinaryDay, ordinaryDayAllowance } from '../../lib/safeToSpendTrend';
import { comebackOffer, comebackProgress, type ReplayBigDay } from '../../lib/spendPlans';
import {
    HOME, RANGE_START, baseInputs, check, expense, genGoals, genProfile, keyFromNumber, localAt, localNumber, numberFromKey,
    runProperty, type Cadence, type PropertyCtx,
} from './plansStressKit';

type Mode = 'exact' | 'random' | 'none';
type Cash = 'none' | 'manual' | 'linked';
interface PlanSpec { date: number; amount: number; createdOn: number }
interface Day { d: number; n: number; spend: number; inM: SafeToSpendInputs; R: SafeToSpendResult; M: SafeToSpendResult; Mpl: SafeToSpendResult; P: SafeToSpendResult; E: SafeToSpendResult; Epl: SafeToSpendResult }
interface Cycle { first: number; payday: number; days: Day[]; plans: PlanSpec[]; C: number }

const EPS = 0.005;
const stats: Record<string, number> = {};
const bump = (k: string, by = 1): void => { stats[k] = (stats[k] ?? 0) + by; };
const maxGap: Record<string, number> = {};
const gapOf = (k: string, v: number): void => { maxGap[k] = Math.max(maxGap[k] ?? 0, v); };

class Skip extends Error {}

interface Cfg {
    cadence: Cadence; budget: number; cash: Cash; wallet: number; mode: Mode; simple: boolean;
    subs: SafeToSpendSubscription[]; goals: ReturnType<typeof genGoals>; plans: PlanSpec[]; startNum: number; profile: ReturnType<typeof genProfile>;
}

function genCfg(ctx: PropertyCtx, simple: boolean, opts: { knownPlans?: boolean; mode?: Mode } = {}): Cfg {
    const { rng } = ctx;
    const startNum = rng.int(RANGE_START, RANGE_START + 76);
    const cadence = rng.pick<Cadence>(['monthly', 'monthly', 'weekly', 'biweekly']);
    const budget = rng.money(150, 4000);
    const profile = genProfile(rng, startNum, { cadence, budget });
    const probe = deriveSafeToSpend(baseInputs(profile, localAt(startNum, 7)));
    const first = localNumber(probe.payCycle.cycleStart);
    const payday = localNumber(probe.payCycle.nextPayday);
    const cash: Cash = simple ? rng.pick<Cash>(['none', 'none', 'manual', 'linked']) : rng.pick<Cash>(['none', 'manual', 'manual', 'linked']);
    const C = cadence === 'weekly' ? budget / 4.333 : cadence === 'biweekly' ? budget / 2.166 : budget;
    const wallet = simple ? C * 8 + 500 : rng.money(C * 0.15, C * 1.4);
    const subs: SafeToSpendSubscription[] = [];
    if (!simple && rng.chance(0.6)) {
        subs.push({ amount: rng.money(3, 60), merchant: 'SubA', cycle: 'monthly', next_billing_date: keyFromNumber(rng.int(first, payday - 1)), is_active: true });
    }
    const plans: PlanSpec[] = [];
    const guess = Math.max(1, C / Math.max(1, payday - first));
    for (let i = 0, k = rng.pick([0, 1, 2, 2, 3, 4]); i < k; i++) {
        const date = rng.pick([first, first + 1, rng.int(first - 1, payday), rng.int(first, payday - 1), payday - 1]);
        if (plans.some(p => p.date === date)) continue;   // one active plan per date (re-planning is an update)
        const createdOn = opts.knownPlans || rng.chance(0.5) ? first - 1 : rng.int(first, Math.max(first, Math.min(date, payday - 1)));
        plans.push({ date, amount: rng.money(0.2, guess * 3.2), createdOn });
    }
    return {
        cadence, budget, cash, wallet, simple, startNum, profile, subs, plans,
        goals: simple ? [] : genGoals(rng, startNum), mode: opts.mode ?? (simple ? rng.pick<Mode>(['exact', 'random', 'random']) : rng.pick<Mode>(['exact', 'random', 'none'])),
    };
}

/** Run one pay cycle day by day. Throws Skip when the cycle moves under us (cannot be compared). */
function runCycle(ctx: PropertyCtx, cfg: Cfg): Cycle {
    const { rng } = ctx;
    const probe = deriveSafeToSpend(baseInputs(cfg.profile, localAt(cfg.startNum, 7)));
    const first = localNumber(probe.payCycle.cycleStart);
    const payday = localNumber(probe.payCycle.nextPayday);
    const C = cfg.cadence === 'weekly' ? cfg.budget / 4.333 : cfg.cadence === 'biweekly' ? cfg.budget / 2.166 : cfg.budget;
    const txns: SafeToSpendTxn[] = [];
    const subs = cfg.subs.map(s => ({ ...s }));
    const days: Day[] = [];
    let spentBefore = 0;
    const plansAt = (d: number): PlannedDay[] => cfg.plans.filter(p => p.createdOn <= d).map((p, i) => ({ date: keyFromNumber(p.date), amount: p.amount, id: `p${i}` }));

    const inputsFor = (now: Date, spentForCash: number, plannedDays: PlannedDay[]): SafeToSpendInputs => baseInputs(cfg.profile, now, {
        transactions: [...txns], subscriptions: subs.map(x => ({ ...x })), goals: cfg.goals, plannedDays,
        ...(cfg.cash === 'none' ? {} : { liquidCash: cfg.wallet - spentForCash, walletBalance: cfg.wallet - spentForCash, hasLinkedCashAccount: cfg.cash === 'linked' }),
    });
    const derive = (now: Date, spentForCash: number, plannedDays: PlannedDay[]): SafeToSpendResult => {
        const r = deriveSafeToSpend(inputsFor(now, spentForCash, plannedDays));
        if (localNumber(r.payCycle.nextPayday) !== payday || localNumber(r.payCycle.cycleStart) !== first) throw new Skip('cycle moved');
        return r;
    };

    for (let d = first; d < payday; d++) {
        // A tracked bill posts at 06:00 on its billing day and the processor advances the date.
        for (const s of subs) {
            if (s.next_billing_date === keyFromNumber(d)) {
                const amount = Number(s.amount);
                txns.push(expense(localAt(d, 6), amount, { category: 'Subscriptions', merchant: s.merchant, description: 'Auto-billed subscription', bank_account_id: cfg.cash === 'linked' ? 'b1' : null, currency_code: HOME }));
                spentBefore += amount;
                s.next_billing_date = keyFromNumber(d + 31);
            }
        }
        const before = spentBefore;
        const known = plansAt(d - 1);
        const inM = inputsFor(localAt(d, 7), before, known);
        const M = derive(localAt(d, 7), before, known);
        const Mpl = derive(localAt(d, 7), before, []);
        const P = plansAt(d).length === known.length ? M : derive(localAt(d, 12), before, plansAt(d));
        // What the replay must reproduce: the plans the hero knew on the MORNING of d, plus d's own plan whenever it was made.
        const replayPlans: PlannedDay[] = cfg.plans.filter(p => p.createdOn < d || p.date === d).map((p, i) => ({ date: keyFromNumber(p.date), amount: p.amount, id: `p${i}` }));
        const R = replayPlans.length === known.length && cfg.plans.every(p => p.date !== d || p.createdOn < d) ? M : derive(localAt(d, 12), before, replayPlans);

        const allowance = P.dailyAllowance;
        const floorSpend = cfg.simple ? 0.01 : 0;
        let spend = cfg.mode === 'none' ? 0
            : cfg.mode === 'exact' ? Math.round(allowance * 100) / 100
                : Math.round(allowance * rng.float(0, rng.chance(0.08) ? 3 : 1.5) * 100) / 100;
        if (spend < floorSpend && cfg.mode !== 'none') spend = floorSpend;
        if (spend > 0) {
            txns.push(expense(localAt(d, 14), spend, { category: 'Food', bank_account_id: cfg.cash === 'linked' ? 'b1' : null, currency_code: HOME }));
            spentBefore += spend;
        }
        const E = derive(localAt(d, 23, 30), spentBefore, plansAt(d));
        const Epl = derive(localAt(d, 23, 30), spentBefore, []);
        days.push({ d, n: payday - d, spend, inM, R, M, Mpl, P, E, Epl });
    }
    return { first, payday, days, plans: cfg.plans, C };
}

/** The spec's plan spread, plain arithmetic: today's number for `pool` over `n` days with plans from `from` on. */
function specToday(pool: number, n: number, d: number, plans: { date: number; amount: number }[]): number {
    const byDate = new Map<number, number>();
    for (const p of plans) if (p.date >= d && p.date <= d + n - 1) byDate.set(p.date, p.amount);
    if (byDate.size === 0) return Math.max(0, pool) / n;
    const S = [...byDate.values()].reduce((t, v) => t + v, 0);
    const k = byDate.size;
    const mine = byDate.get(d);
    return mine !== undefined ? Math.min(mine, Math.max(0, pool)) : (k < n ? Math.max(0, (pool - S) / (n - k)) : 0);
}

const finite = (r: SafeToSpendResult, tag: string, detail: unknown): void => {
    for (const k of ['dailyAllowance', 'safeToSpend', 'allowanceBeforeGoalHold', 'planShortfall'] as const) {
        check(Number.isFinite(r[k]) && r[k] >= 0, `${tag}: ${k} must be finite and not negative`, { v: r[k], detail });
    }
    if (r.projectedTomorrowAllowance != null) check(Number.isFinite(r.projectedTomorrowAllowance) && r.projectedTomorrowAllowance >= 0, `${tag}: projectedTomorrowAllowance`, { v: r.projectedTomorrowAllowance, detail });
};

const COUNT_SIMPLE = 2400;
const COUNT_COMPLEX = 2400;

describe('B1. simple users: an independent oracle checks every day of every cycle', () => {
    it('morning/noon numbers follow the spec; "From tomorrow" is tomorrow\'s number; exact spending never busts the budget', () => {
        runProperty('trajectorySimple', 10_000_000, COUNT_SIMPLE, ctx => {
            const cfg = genCfg(ctx, true);
            ctx.repro({ ...cfg, goals: undefined });
            let cyc: Cycle;
            try { cyc = runCycle(ctx, cfg); } catch (e) { if (e instanceof Skip) { bump('simple.skipped'); return; } throw e; }
            bump('simple.cycles');
            let spentBefore = 0;
            let spentTotal = 0;
            for (let i = 0; i < cyc.days.length; i++) {
                const day = cyc.days[i];
                const detail = { d: keyFromNumber(day.d), mode: cfg.mode, cash: cfg.cash, plans: cfg.plans.map(p => ({ ...p, date: keyFromNumber(p.date) })) };
                const pool = cyc.C - spentBefore;
                const known = cfg.plans.filter(p => p.createdOn <= day.d - 1);
                const noon = cfg.plans.filter(p => p.createdOn <= day.d);
                const wantM = specToday(pool, day.n, day.d, known);
                const wantP = specToday(pool, day.n, day.d, noon);
                check(Math.abs(day.M.dailyAllowance - wantM) < 1e-7, 'morning dailyAllowance != spec', { got: day.M.dailyAllowance, want: wantM, ...detail });
                check(Math.abs(day.P.dailyAllowance - wantP) < 1e-7, 'noon dailyAllowance != spec', { got: day.P.dailyAllowance, want: wantP, ...detail });
                if (known.some(p => p.date === day.d) && pool >= known.find(p => p.date === day.d)!.amount) {
                    check(Math.abs(day.M.dailyAllowance - known.find(p => p.date === day.d)!.amount) < 1e-7, 'a planned day must read its amount when the pool allows', detail);
                    bump('simple.plannedDayChecked');
                }
                finite(day.M, 'M', detail); finite(day.P, 'P', detail); finite(day.E, 'E', detail);
                // The number is stable through the day (spending drains the headline, not the allowance).
                check(Math.abs(day.E.dailyAllowance - day.P.dailyAllowance) < 1e-7, 'dailyAllowance moved with today\'s spend', { e: day.E.dailyAllowance, p: day.P.dailyAllowance, ...detail });
                // "From tomorrow" is tomorrow's number.
                const next = cyc.days[i + 1];
                if (next) {
                    const gap = Math.abs((day.E.projectedTomorrowAllowance as number) - next.M.dailyAllowance);
                    gapOf('simple.projectedVsNextMorning', gap);
                    check(day.E.projectedTomorrowAllowance != null && gap < 1e-7, 'projectedTomorrowAllowance != tomorrow morning dailyAllowance', { projected: day.E.projectedTomorrowAllowance, tomorrow: next.M.dailyAllowance, ...detail });
                    if (cfg.plans.some(p => p.date === day.d + 1 && p.createdOn <= day.d)) bump('simple.planOnTomorrow');
                    if (cfg.plans.some(p => p.date === day.d && p.createdOn <= day.d)) bump('simple.planOnToday');
                    bump('simple.promiseChecks');
                } else {
                    check(day.E.projectedTomorrowAllowance == null, 'the last day of the cycle has no projection', detail);
                }
                // The trend arrow is plan-neutral: a user who spent exactly what they were shown yesterday sees no move today.
                if (cfg.mode === 'exact' && i > 0 && cyc.days[i - 1].M.planShortfall === 0 && day.M.planShortfall === 0 && day.M.allowanceWithoutPlans > 1 && cyc.days[i - 1].spend > 0.011) {
                    const prevDay = cyc.days[i - 1];
                    const yesterday = deriveYesterdayAllowance(day.inM, day.M, localAt(day.d, 7));
                    // No ordinary day left (every remaining day planned): the dashboard hands the hero no arrow at all.
                    if (!hasOrdinaryDay(day.M, localAt(day.d, 7))) {
                        check(yesterday === undefined, 'with no ordinary day left the hero must get no yesterday figure (no arrow)', { yesterday, ...detail });
                        bump('simple.noOrdinaryDay');
                    } else if (yesterday !== undefined && prevDay.P.dailyAllowance > 0.02) {
                        const today = ordinaryDayAllowance(day.M, localAt(day.d, 7));
                        gapOf('simple.trendFlat', Math.abs(today - yesterday));
                        check(Math.abs(today - yesterday) < 0.011, 'a plan faked a trend: today\'s ordinary day != yesterday\'s after spending exactly as shown', { today, yesterday, ...detail });
                        bump('simple.trendChecked');
                    }
                }
                spentBefore += day.spend;
                spentTotal += day.spend;
            }
            if (cfg.mode === 'exact') {
                check(spentTotal <= cyc.C + cyc.days.length * EPS + 1e-6, 'spending exactly the allowance every day exceeded the cycle budget', { spentTotal, budget: cyc.C });
                bump('simple.exactBudgetChecks');
            }
        });
    });
});

describe('B2. complex users (bills, goals, binding cash, silent days): a plan must not break a promise the plan-less engine keeps', () => {
    it('projected tomorrow == tomorrow morning whenever the plan-less control agrees with itself', () => {
        runProperty('trajectoryComplex', 20_000_000, COUNT_COMPLEX, ctx => {
            const cfg = genCfg(ctx, false);
            ctx.repro({ ...cfg, goals: cfg.goals });
            let cyc: Cycle;
            try { cyc = runCycle(ctx, cfg); } catch (e) { if (e instanceof Skip) { bump('complex.skipped'); return; } throw e; }
            bump('complex.cycles');
            for (let i = 0; i + 1 < cyc.days.length; i++) {
                const day = cyc.days[i];
                const next = cyc.days[i + 1];
                const detail = { d: keyFromNumber(day.d), mode: cfg.mode, cash: cfg.cash, plans: cfg.plans.map(p => ({ ...p, date: keyFromNumber(p.date) })) };
                for (const r of [day.M, day.P, day.E]) finite(r, 'complex', detail);
                if (day.E.projectedTomorrowAllowance == null) continue;
                const controlGap = Math.abs((day.Epl.projectedTomorrowAllowance as number) - next.Mpl.dailyAllowance);
                const planGap = Math.abs(day.E.projectedTomorrowAllowance - next.M.dailyAllowance);
                bump('complex.dayChecks');
                if (controlGap > EPS) { bump('complex.preExistingDrift'); gapOf('complex.controlDrift', controlGap); continue; }
                gapOf('complex.planGapWhenControlClean', planGap);
                if (day.E.plansAhead.length || day.E.plannedToday) bump('complex.dayChecksWithPlans');
                check(planGap <= EPS, 'plans broke "From tomorrow" where the plan-less engine keeps it', { planGap, controlGap, projected: day.E.projectedTomorrowAllowance, tomorrow: next.M.dailyAllowance, ...detail });
            }
        });
    });
});

describe('B3. the comeback replay agrees with what the engine showed each day', () => {
    it('kept / over per day == (spend <= the number the hero knew that day + half a penny), at every "today", plans made mid-comeback included', () => {
        runProperty('trajectoryComeback', 30_000_000, COUNT_SIMPLE, ctx => {
            const cfg = genCfg(ctx, true, { mode: 'random' });
            ctx.repro({ ...cfg, goals: undefined });
            let cyc: Cycle;
            try { cyc = runCycle(ctx, cfg); } catch (e) { if (e instanceof Skip) return; throw e; }
            const star = cyc.days.findIndex((day, i) => i + 1 < cyc.days.length && day.spend > day.P.dailyAllowance + 0.05);
            if (star < 0) return;
            const over = cyc.days[star];
            const offer = comebackOffer(over.E, { now: localAt(over.d, 23, 30) });
            if (!offer) return;
            bump('comeback.cycles');
            const plan = { day: offer.startDay, ends_on: offer.endsOn, daily_amount: offer.dailyAmount };
            const spendByDay: Record<string, number> = {};
            for (const day of cyc.days) spendByDay[keyFromNumber(day.d)] = day.spend;
            const bigDays: ReplayBigDay[] = cfg.plans.map((p, i) => ({ date: keyFromNumber(p.date), amount: p.amount, id: `b${i}`, createdOn: keyFromNumber(p.createdOn) }));
            const startNum = numberFromKey(plan.day);
            const endNum = numberFromKey(plan.ends_on);
            const total = endNum - startNum + 1;

            for (let t = startNum; t <= endNum + 1; t++) {
                const day = cyc.days.find(x => x.d === t);
                const live = day ? day.P.dailyAllowance : 0;
                const frozen = JSON.stringify({ plan, spendByDay, bigDays });
                const prog = comebackProgress(plan, spendByDay, keyFromNumber(t), live, bigDays, { minorUnitFactor: 100 });
                check(JSON.stringify({ plan, spendByDay, bigDays }) === frozen, 'comebackProgress mutated its inputs');
                let kept = 0; let missed = 0;
                for (let d = startNum; d < Math.min(t, endNum + 1); d++) {
                    const x = cyc.days.find(y => y.d === d)!;
                    const margin = x.spend - (x.R.dailyAllowance + EPS);
                    if (Math.abs(margin) < 1e-7) { bump('comeback.tieSkipped'); kept = NaN; break; }   // exact half-penny tie: either answer is right
                    if (margin <= 0) kept++; else missed++;
                }
                if (!Number.isNaN(kept)) {
                    check(prog.kept === kept && prog.missed === missed, 'replay kept/missed != the engine\'s own daily numbers', { t: keyFromNumber(t), kept, missed, prog, plan, spend: spendByDay, big: bigDays });
                    bump('comeback.dayChecks');
                }
                check(prog.dots.length === total && prog.totalDays === total, 'dots.length != totalDays', { prog, total });
                check(prog.kept + prog.missed <= Math.max(0, Math.min(t - startNum, total)), 'kept + missed > elapsed days', { prog });
                check(prog.finished === (t > endNum), 'finished flips on the wrong day', { t: keyFromNumber(t), end: plan.ends_on, prog });
                check(prog.finishedYesterday === (t === endNum + 1), 'finishedYesterday flips on the wrong day', { t: keyFromNumber(t), end: plan.ends_on, prog });
                if (t >= startNum && t <= endNum && day) {
                    const todayDot = prog.dots[t - startNum];
                    const x = day;
                    check(todayDot === (x.spend <= live + EPS ? 'today' : 'over'), 'today\'s dot must use the LIVE allowance', { todayDot, spend: x.spend, live });
                }
            }
        });
    });
});

afterAll(() => {
    console.log('plansStressTrajectory', JSON.stringify({ stats, maxGap }));
});

it('the trajectories reach the states they claim to (coverage floor)', () => {
    // Runs after the describes above (jest keeps declaration order within a file).
    const floor: Record<string, number> = {
        'simple.cycles': 500, 'simple.promiseChecks': 5000, 'simple.planOnTomorrow': 150, 'simple.planOnToday': 150, 'simple.plannedDayChecked': 150, 'simple.exactBudgetChecks': 150, 'simple.trendChecked': 500,
        'complex.cycles': 300, 'complex.dayChecks': 3000, 'complex.dayChecksWithPlans': 800, 'comeback.cycles': 100, 'comeback.dayChecks': 600,
    };
    const short = Object.entries(floor).filter(([k, v]) => (stats[k] ?? 0) < v).map(([k, v]) => `${k}: ${stats[k] ?? 0} < ${v}`);
    expect(short).toEqual([]);
});
