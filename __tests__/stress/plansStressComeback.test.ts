// Stress E: comebackProgress / bigDayResult / buildPlanState against an independent oracle.
//
// The oracle is written from the spec in INTEGER MINOR UNITS (pence, baisa, yen): the
// replay pool is daily_amount x m, each past day's allowance is a rational number of
// minor units, and "kept" is decided by exact integer cross-multiplication
// (2*spend*u <= 2*(pool - bigAhead) + u  <=>  spend <= allowance + half a minor unit),
// never by floating point. An exact half-unit tie is the one place two correct answers
// exist, so a tie accepts either. Inputs are deep-frozen: a helper that mutates throws.
//
// Scenarios: comebacks of 1..31 days with random daily spends (some big days), big days
// inside (duplicate dates, outside the range), started today / mid-way / last day /
// finished yesterday / long ago / not yet started, in 100-, 1000- and 1-unit currencies.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { bigDayResult, buildPlanState, comebackProgress, type SpendPlanRow } from '../../lib/spendPlans';
import { deriveSafeToSpend } from '../../lib/safeToSpend';
import {
    RANGE_START, baseInputs, check, deepFreeze, expense, genProfile, keyFromNumber, localAt, localNumber, runProperty, type PropertyCtx,
} from './plansStressKit';

const COUNT = 4000;
const stats: Record<string, number> = {};
const bump = (k: string): void => { stats[k] = (stats[k] ?? 0) + 1; };

interface Case {
    factor: number; start: number; end: number; today: number; m: number;
    D: number;                                   // daily_amount in minor units (integer)
    spendMinor: Map<number, number>;             // day -> minor units (>= 0)
    bigMinor: Map<number, number>;               // day -> minor units
    todayAllowanceMinor: number;
}

function genCase(ctx: PropertyCtx): Case {
    const { rng } = ctx;
    const factor = rng.pick([100, 100, 100, 1000, 1]);
    const m = rng.pick([1, 2, 3, 7, 13, 14, 28, 31, rng.int(1, 31)]);
    const start = rng.int(RANGE_START, RANGE_START + 80);
    const end = start + m - 1;
    // where "today" sits relative to the comeback
    const today = rng.pick([start - rng.int(1, 3), start, start, rng.int(start, end), end, end, end + 1, end + 1, end + rng.int(2, 40)]);
    const D = Math.round(rng.float(0.5, 80) * factor) + (rng.chance(0.05) ? 0 : 1);
    const spendMinor = new Map<number, number>();
    const bigMinor = new Map<number, number>();
    for (let d = start - 2; d <= end + 3; d++) {
        const r = rng.int(0, 9);
        spendMinor.set(d, r === 0 ? 0 : r === 1 ? Math.round(D * rng.float(1.5, 4)) : Math.round(D * rng.float(0, 1.4)));
    }
    for (let i = 0, k = rng.pick([0, 0, 1, 2, 3]); i < k; i++) {
        const d = rng.int(start - 2, end + 2);                        // may sit outside the comeback
        bigMinor.set(d, Math.round(D * rng.float(0, 5)));
    }
    return { factor, start, end, today, m, D, spendMinor, bigMinor, todayAllowanceMinor: Math.round(D * rng.float(0, 2)) };
}

type Outcome = { kept: boolean | 'tie' };

/** The replay, exact: returns per-day outcomes for the PAST days of the comeback (d < today). */
function oracle(c: Case): { outcomes: Map<number, Outcome>; kept: number; missed: number; ties: number } {
    const big = new Map<number, number>();
    for (const [d, a] of c.bigMinor) if (d >= c.start && d <= c.end) big.set(d, a);
    let pool = c.D * c.m;
    const outcomes = new Map<number, Outcome>();
    let kept = 0; let missed = 0; let ties = 0;
    for (let d = c.start; d <= c.end && d < c.today; d++) {
        const spend = c.spendMinor.get(d) ?? 0;
        let lhs: number; let rhs: number;
        const planned = big.get(d);
        if (planned !== undefined) {
            // allowance = min(planned, max(0, pool)); kept <=> 2*spend <= 2*allowance + 1
            lhs = 2 * spend; rhs = 2 * Math.min(planned, Math.max(0, pool)) + 1;
        } else {
            let bigAhead = 0; let bigLeft = 0;
            for (const [bd, ba] of big) if (bd > d) { bigAhead += ba; bigLeft++; }
            const u = Math.max(1, (c.end - d + 1) - bigLeft);
            lhs = 2 * spend * u; rhs = 2 * Math.max(0, pool - bigAhead) + u;
        }
        if (lhs === rhs) { outcomes.set(d, { kept: 'tie' }); ties++; } else if (lhs < rhs) { outcomes.set(d, { kept: true }); kept++; } else { outcomes.set(d, { kept: false }); missed++; }
        pool -= spend;
    }
    return { outcomes, kept, missed, ties };
}

describe('E. comebackProgress vs the integer oracle', () => {
    it('kept / missed / dots / flags agree for 4,000 random comebacks, and no input is mutated', () => {
        runProperty('comebackReplay', 90_000_000, COUNT, ctx => {
            const c = genCase(ctx);
            const f = c.factor;
            const spendByDay: Record<string, number> = {};
            for (const [d, a] of c.spendMinor) spendByDay[keyFromNumber(d)] = a / f;
            // Garbage the replay must shrug off: a negative, an NaN and a far-away day.
            spendByDay[keyFromNumber(c.end + 400)] = 5;
            if (ctx.rng.chance(0.2)) spendByDay['not-a-day'] = 9;
            const bigDays = [...c.bigMinor].map(([d, a], i) => ({ date: keyFromNumber(d), amount: a / f, id: `b${i}` }));
            const plan = { day: keyFromNumber(c.start), ends_on: keyFromNumber(c.end), daily_amount: c.D / f };
            const todayAllowance = c.todayAllowanceMinor / f;
            ctx.repro({ plan, today: keyFromNumber(c.today), factor: f, spend: Object.fromEntries([...c.spendMinor]), big: [...c.bigMinor] });

            deepFreeze(spendByDay); deepFreeze(bigDays); deepFreeze(plan);
            const p = comebackProgress(plan, spendByDay, keyFromNumber(c.today), todayAllowance, bigDays, { minorUnitFactor: f });
            const o = oracle(c);

            check(p.totalDays === c.m && p.dots.length === c.m, 'totalDays / dots.length != m', { p, m: c.m });
            check(p.started === (c.today >= c.start), 'started flag', { p });
            check(p.dayIndex === (c.today < c.start ? 0 : Math.min(c.m, c.today - c.start + 1)), 'dayIndex', { p });
            check(p.finished === (c.today > c.end), 'finished flips on the wrong local day', { p, today: keyFromNumber(c.today), end: plan.ends_on });
            check(p.finishedYesterday === (c.today === c.end + 1), 'finishedYesterday flips on the wrong local day', { p, today: keyFromNumber(c.today), end: plan.ends_on });
            const elapsed = Math.max(0, Math.min(c.m, c.today - c.start));
            check(p.kept + p.missed <= elapsed, 'kept + missed exceeds the days that have passed', { p, elapsed });
            check(p.kept + p.missed === elapsed, 'every finished day must be kept or missed', { p, elapsed });

            for (let i = 0; i < c.m; i++) {
                const d = c.start + i;
                const dot = p.dots[i];
                if (d > c.today) check(dot === 'ahead', 'a future day must be ahead', { i, dot });
                else if (d === c.today) {
                    const want = 2 * (c.spendMinor.get(d) ?? 0) <= 2 * c.todayAllowanceMinor + 1 ? 'today' : 'over';
                    check(dot === want, 'today\'s dot must follow the LIVE allowance', { dot, want, spend: c.spendMinor.get(d), allowance: c.todayAllowanceMinor });
                    bump('replay.todayDot');
                } else {
                    const out = o.outcomes.get(d)!;
                    if (out.kept === 'tie') { bump('replay.tie'); continue; }
                    check(dot === (out.kept ? 'kept' : 'over'), 'a past day disagrees with the exact oracle', { i, day: keyFromNumber(d), dot, want: out.kept, plan, p });
                }
            }
            if (o.ties === 0) check(p.kept === o.kept && p.missed === o.missed, 'kept / missed counts differ from the oracle', { p, o: { kept: o.kept, missed: o.missed } });
            bump('replay.checked');
            if (c.today === c.end + 1) bump('replay.finishedYesterday');
            if (c.today > c.start && c.today <= c.end) bump('replay.midway');
            if (c.today < c.start) bump('replay.notStarted');
            if (c.bigMinor.size > 0) bump('replay.withBigDays');
            if (c.today > c.end + 1) bump('replay.longAgo');
        });
    });

    it('a flipped live allowance flips only today\'s dot', () => {
        runProperty('comebackTodayFlip', 91_000_000, 2000, ctx => {
            const c = genCase(ctx);
            if (c.today < c.start || c.today > c.end) return;
            const f = c.factor;
            const spendByDay: Record<string, number> = {};
            for (const [d, a] of c.spendMinor) spendByDay[keyFromNumber(d)] = a / f;
            const plan = { day: keyFromNumber(c.start), ends_on: keyFromNumber(c.end), daily_amount: c.D / f };
            const spent = (c.spendMinor.get(c.today) ?? 0) / f;
            const roomy = comebackProgress(plan, spendByDay, keyFromNumber(c.today), spent + 1, [], { minorUnitFactor: f });
            const tight = comebackProgress(plan, spendByDay, keyFromNumber(c.today), Math.max(0, spent - 1 / f), [], { minorUnitFactor: f });
            const i = c.today - c.start;
            ctx.repro({ plan, today: keyFromNumber(c.today), spent });
            check(roomy.dots[i] === 'today', 'with room today reads "today"', { roomy });
            check(spent === 0 || tight.dots[i] === 'over', 'once today passed the live allowance it reads "over"', { tight, spent });
            check(JSON.stringify(roomy.dots.slice(0, i)) === JSON.stringify(tight.dots.slice(0, i)), 'today\'s allowance must not change past days', { roomy, tight });
            bump('flip.checked');
        });
    });
});

describe('E+. bigDayResult and buildPlanState', () => {
    it('bigDayResult: exact integer comparison, "ask" only for a manual user with nothing logged', () => {
        runProperty('bigDayResult', 92_000_000, COUNT, ctx => {
            const { rng } = ctx;
            const f = rng.pick([100, 1000, 1]);
            const planned = Math.round(rng.float(0, 200) * f);
            const spent = rng.pick([planned, planned + 1, Math.max(0, planned - 1), Math.round(rng.float(0, 300) * f), 0]);
            const logged = rng.chance(0.5);
            const linked = rng.chance(0.4);
            ctx.repro({ planned, spent, logged, linked, f });
            const r = bigDayResult({ amount: planned / f }, spent / f, logged, linked, { minorUnitFactor: f });
            if (spent === 0 && !logged && !linked) { check(r.kind === 'ask' && r.diff === 0 && r.spent === 0, 'a silent manual day must ask', { r }); return; }
            check(r.kind !== 'ask', 'only a silent manual day asks', { r });
            const want = spent === planned ? 'exact' : spent < planned ? 'under' : 'over';
            check(r.kind === want, 'under/over/exact', { r, want });
            check(Math.abs(r.diff - Math.abs(planned - spent) / f) < 1e-9 && r.diff >= 0, 'diff is the absolute gap', { r });
            bump('bigDay.checked');
        });
    });

    it('buildPlanState: frozen inputs, withheld tally when the history read failed, no NaN anywhere', () => {
        runProperty('buildPlanState', 93_000_000, 1500, ctx => {
            const { rng } = ctx;
            const nowNum = rng.int(RANGE_START + 20, RANGE_START + 80);
            const now = localAt(nowNum, rng.pick([0, 12, 23]), rng.int(0, 59));
            const profile = genProfile(rng, nowNum, { budget: rng.money(300, 3000) });
            const r = deriveSafeToSpend(baseInputs(profile, now));
            const endNum = localNumber(r.payCycle.nextPayday) - 1;
            const startNum = rng.int(nowNum - 20, Math.max(nowNum - 20, endNum));
            const rows: SpendPlanRow[] = [];
            if (rng.chance(0.7)) rows.push({ id: 'cb', kind: 'comeback', day: keyFromNumber(startNum), ends_on: keyFromNumber(Math.max(startNum, endNum)), amount: 12, daily_amount: rng.money(1, 40), normal_daily: 10, label: null, currency_code: 'GBP', source: 'hero', status: 'active' });
            if (rng.chance(0.6)) rows.push({ id: 'y', kind: 'big_day', day: keyFromNumber(nowNum - 1), ends_on: null, amount: rng.money(1, 80), daily_amount: null, normal_daily: null, label: 'Night out', currency_code: 'GBP', source: 'manual', status: 'active' });
            if (rng.chance(0.4)) rows.push({ id: 'eur', kind: 'big_day', day: keyFromNumber(nowNum + 1), ends_on: null, amount: 40, daily_amount: null, normal_daily: null, label: null, currency_code: 'EUR', source: 'manual', status: 'active' });
            const txns = Array.from({ length: rng.int(0, 25) }, () => expense(localAt(rng.int(nowNum - 25, nowNum), rng.int(0, 11), rng.int(0, 59)), rng.money(0.5, 60)));
            const complete = rng.chance(0.6);
            ctx.repro({ now, rows, complete, txns: txns.length });
            deepFreeze(rows); deepFreeze(txns);
            const state = buildPlanState({
                result: r, rows, transactions: txns.slice(0, 12), olderTransactions: txns.slice(12), historyComplete: complete,
                subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: rng.chance(0.5), now,
            });
            const text = JSON.stringify(state);
            check(!/NaN|Infinity/.test(text.replace(/"(created_at|updated_at)":[^,}]*/g, '')), 'a NaN/Infinity leaked into the plan state', { text: text.slice(0, 400) });
            if (state.comebackProgress && !complete) {
                check(state.comebackProgress.tallyKnown === false && state.comebackProgress.kept === 0 && state.comebackProgress.missed === 0 && state.comebackProgress.dots.length === 0, 'tally must be withheld when history is incomplete', { p: state.comebackProgress });
                bump('state.withheld');
            }
            if (!complete) check(state.yesterdayBigDayResult === null, 'yesterday\'s result must be withheld when history is incomplete');
            check(state.rows.every(x => x.status === 'active') && state.rows !== rows, 'rows are copied, never aliased');
            bump('state.checked');
        });
    });
});

it('replay scenarios reach the states they claim to (coverage floor)', () => {
    const floor: Record<string, number> = {
        'replay.checked': 3999, 'replay.finishedYesterday': 300, 'replay.midway': 800, 'replay.notStarted': 100, 'replay.withBigDays': 1500, 'replay.longAgo': 300,
        'flip.checked': 500, 'bigDay.checked': 2500, 'state.checked': 1499, 'state.withheld': 100,
    };
    const short = Object.entries(floor).filter(([k, v]) => (stats[k] ?? 0) < v).map(([k, v]) => `${k}: ${stats[k] ?? 0} < ${v}`);
    console.log('plansStressComeback', JSON.stringify(stats));
    expect(short).toEqual([]);
});
