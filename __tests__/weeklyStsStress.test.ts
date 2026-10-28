// Stress tests for the weekly safe to spend changes (B1 pace colour, B2 future rows, B3 Monday line).
// Run with TZ=Europe/London. Scenario numbers match the stress brief.
process.env.TZ = 'Europe/London';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));

import {
    deriveSafeToSpend,
    type SafeToSpendInputs,
    type SafeToSpendProfile,
    type SafeToSpendSubscription,
    type SafeToSpendTxn,
} from '../lib/safeToSpend';
import { deriveLastWeekResult, deriveYesterday, deriveYesterdayAllowance, lastWeekFromYesterday, lastWeekStartDay, weekStartDayOf } from '../lib/safeToSpendTrend';
import { recordedWeekTotal, rememberWeekTotal } from '../lib/weekAllowanceRecord';
import {
    addWeeklySpend,
    buildWeeklyFigure,
    lastWeekResult,
    weekPaceBase,
    type WeeklySafeToSpend,
} from '../lib/weeklySafeToSpend';

// Deterministic PRNG (mulberry32).
function rng(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const finite = (n: number) => Number.isFinite(n);
const allFinite = (w: WeeklySafeToSpend) =>
    [w.left, w.spent, w.total, w.progress, w.perDay, w.poolLeft].every(finite) && (w.nextWeek == null || finite(w.nextWeek));

const monthly = (over: Partial<SafeToSpendProfile> = {}): SafeToSpendProfile => ({
    monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly',
    pay_day: 1, next_payday: '2026-11-01', working_days_only: false, ...over,
});
const row = (at: Date, amount: number, over: Partial<SafeToSpendTxn> = {}): SafeToSpendTxn =>
    ({ amount: -amount, category: 'Food', merchant: 'Shop', created_at: at, ...over });
const at = (y: number, m: number, d: number, h = 12, mi = 0, s = 0) => new Date(y, m - 1, d, h, mi, s);

function derive(profile: SafeToSpendProfile, transactions: SafeToSpendTxn[], now: Date, over: Partial<SafeToSpendInputs> = {}) {
    return deriveSafeToSpend({ profile, transactions, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now, ...over });
}

/** Monday result the way the dashboard does it. */
function mondayLine(profile: SafeToSpendProfile, transactions: SafeToSpendTxn[], now: Date, over: Partial<SafeToSpendInputs> = {}) {
    const inputs: SafeToSpendInputs = { profile, transactions, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now, ...over };
    const today = deriveSafeToSpend(inputs);
    const y = deriveYesterday(inputs, today, now);
    // The dashboard's own path (hooks/useDashboardData.ts): Sunday's assumed pace comes off.
    return { today, yesterday: y, result: lastWeekFromYesterday(today, y, now) };
}

const ratio = (w: WeeklySafeToSpend) => {
    const base = weekPaceBase(w);
    return base > 0 ? w.left / base : 1;
};

// ───────────────────────────── 1. invariants ─────────────────────────────
describe('1. buildWeeklyFigure invariants over generated inputs', () => {
    it('holds across ~20k generated figures', () => {
        const r = rng(42);
        let n = 0;
        for (let i = 0; i < 20000; i++) {
            const weekLen = 1 + Math.floor(r() * 7);
            const elapsed = Math.floor(r() * 7);
            const daysLeft = Math.max(1, Math.min(weekLen, 7 - elapsed));
            const spread = daysLeft + Math.floor(r() * 40);
            const pool = r() < 0.05 ? 0 : r() * 3000;
            const logged = r() < 0.3 ? 0 : r() * 600;
            const assumed = r() < 0.5 ? 0 : r() * 300;
            const today = r() < 0.4 ? 0 : r() * 200;
            const planDelta = r() < 0.7 ? 0 : (r() - 0.5) * 200;
            const rolling = r() < 0.2;
            const w = buildWeeklyFigure({
                poolNow: pool, spreadDays: spread, rolling, elapsed, todaySpending: today,
                spentBeforeToday: logged, assumedBeforeToday: assumed, planDelta,
                window: { daysLeft, endsAtPayday: r() < 0.3, cycleDaysAfter: Math.max(0, spread - daysLeft) },
            });
            n++;
            expect(allFinite(w)).toBe(true);
            expect(w.total).toBeGreaterThanOrEqual(0);
            expect(w.progress).toBeGreaterThanOrEqual(0);
            expect(w.progress).toBeLessThanOrEqual(1);
            const base = weekPaceBase(w);
            expect(base).toBeGreaterThanOrEqual(0);
            expect(base).toBeLessThanOrEqual(w.total + 1e-9);
            if (elapsed === 0) expect(base).toBeCloseTo(w.total, 9);
            if (w.left > 0 && w.total > 0) {
                // colour ratio vs pace is never lower than vs the whole week
                expect(w.left / base).toBeGreaterThanOrEqual(w.left / w.total - 1e-9);
            }
            // addWeeklySpend keeps total and weekDays
            const extra = r() * 100;
            const a = addWeeklySpend(w, extra);
            expect(allFinite(a)).toBe(true);
            expect(a.weekDays).toBe(w.weekDays);
            if (!w.noAllowance && w.left - extra > -1e300) {
                // total = left + spent is unchanged by an added spend (unless clamped at 0)
                if (w.total > 0) expect(a.total).toBeCloseTo(w.total, 6);
            }
        }
        expect(n).toBe(20000);
    });

    it('addWeeklySpend ignores junk amounts', () => {
        const w = buildWeeklyFigure({ poolNow: 600, spreadDays: 20, elapsed: 3, todaySpending: 0, spentBeforeToday: 30, window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 16 } });
        for (const bad of [NaN, Infinity, -5, 0, undefined as unknown as number, null as unknown as number]) {
            expect(addWeeklySpend(w, bad)).toBe(w);
        }
    });

    it('NaN / Infinity / negative inputs never leak out', () => {
        const w = buildWeeklyFigure({
            poolNow: NaN, spreadDays: NaN, elapsed: NaN, todaySpending: NaN, spentBeforeToday: -5,
            window: { daysLeft: 3, endsAtPayday: false, cycleDaysAfter: 3 },
        });
        expect(allFinite(w)).toBe(true);
        const v = buildWeeklyFigure({
            poolNow: Infinity, spreadDays: 10, elapsed: 0, todaySpending: 0, spentBeforeToday: 0,
            window: { daysLeft: 7, endsAtPayday: false, cycleDaysAfter: 3 },
        });
        // Infinity pool: documents behaviour (not expected in production)
        expect(typeof v.total).toBe('number');
    });
});

// ───────────────────────────── 2. whole-week simulations ─────────────────────────────
/** Run a Monday-based (or given start) week and return the weekly figure at 09:00 each day. */
function simulate(opts: {
    profile: SafeToSpendProfile;
    start: Date; // local midnight of day 0
    days?: number;
    spendFor: (dayIdx: number) => number; // total logged on that day (0 = log nothing)
    subscriptions?: (dayIdx: number) => SafeToSpendSubscription[] | undefined;
    extraTxns?: SafeToSpendTxn[];
    inputs?: Partial<SafeToSpendInputs>;
    history?: SafeToSpendTxn[];
}) {
    const out: { idx: number; r: ReturnType<typeof derive>; w: WeeklySafeToSpend }[] = [];
    const days = opts.days ?? 7;
    for (let k = 0; k < days; k++) {
        const d = new Date(opts.start.getFullYear(), opts.start.getMonth(), opts.start.getDate() + k);
        const txns: SafeToSpendTxn[] = [...(opts.history ?? []), ...(opts.extraTxns ?? [])];
        for (let j = 0; j < k; j++) {
            const s = opts.spendFor(j);
            if (s > 0) txns.push(row(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (k - j), 13), s));
        }
        const now = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0, 0);
        const r = derive(opts.profile, txns, now, { subscriptions: opts.subscriptions?.(k), ...opts.inputs });
        out.push({ idx: k, r, w: r.weekly });
    }
    return out;
}

describe('2. whole-week simulations', () => {
    // Mon 12 Oct 2026 → Sun 18 Oct; cycle 1 Oct → 1 Nov (31 days).
    const mon = at(2026, 10, 12, 0);
    const daily = 900 / 31;
    // History: the user logged evenly from 1 Oct to 11 Oct so pacing is "plain math".
    const history = Array.from({ length: 11 }, (_, i) => row(at(2026, 10, 1 + i, 13), daily));

    it('even spender stays at or above 40% of pace every day (non-amber)', () => {
        const sim = simulate({ profile: monthly(), start: mon, spendFor: () => daily, history });
        for (const { idx, w } of sim) {
            expect(allFinite(w)).toBe(true);
            expect(w.weekDays).toBe(7);
            expect(w.daysLeft).toBe(7 - idx);
            expect(ratio(w)).toBeGreaterThanOrEqual(0.4);
            expect(ratio(w)).toBeCloseTo(1, 1);
        }
        // total is stable through the week for an even spender
        const totals = sim.map(s => s.w.total);
        expect(Math.max(...totals) - Math.min(...totals)).toBeLessThan(0.01);
    });

    it('heavy spender (double pace) goes amber before the week ends', () => {
        const sim = simulate({ profile: monthly(), start: mon, spendFor: () => daily * 2.2, history });
        const amber = sim.filter(s => s.w.left > 0 && ratio(s.w) < 0.4);
        expect(amber.length).toBeGreaterThan(0);
        // And the old rule (whole-week) is never calmer than the new one for the same row.
        for (const { w } of sim) if (w.left > 0) expect(w.left / w.total).toBeLessThanOrEqual(ratio(w) + 1e-9);
    });

    it('light spender never goes amber', () => {
        const sim = simulate({ profile: monthly(), start: mon, spendFor: () => daily * 0.3, history });
        for (const { w } of sim) expect(ratio(w)).toBeGreaterThan(0.9);
    });

    it('payday mid-week (Thursday 15 Oct): week is Mon-Wed, cut at payday, even spender never amber', () => {
        const profile = monthly({ pay_day: 15, next_payday: '2026-10-15' });
        const cycleDaily = 900 / 30; // 15 Sep → 15 Oct
        const hist = Array.from({ length: 27 }, (_, i) => row(at(2026, 9, 15 + i, 13), cycleDaily)); // 15 Sep → 11 Oct
        const sim = simulate({ profile, start: mon, days: 3, spendFor: () => cycleDaily, history: hist.filter(t => t.created_at < mon) });
        sim.forEach(({ idx, w, r }) => {
            expect(w.endsAtPayday).toBe(true);
            expect(w.weekDays).toBe(3);
            expect(w.daysLeft).toBe(3 - idx);
            expect(r.payCycle.daysRemaining).toBe(3 - idx);
            expect(ratio(w)).toBeGreaterThanOrEqual(0.4);
            expect(allFinite(w)).toBe(true);
        });
    });

    it('payday on the Monday itself starts a fresh full week', () => {
        const profile = monthly({ pay_day: 12, next_payday: '2026-10-12' });
        const r = derive(profile, [], at(2026, 10, 12, 9));
        expect(r.weekly.weekDays).toBe(7);
        expect(r.weekly.daysLeft).toBe(7);
        expect(r.weekly.endsAtPayday).toBe(false);
    });

    it('weekly pay cadence: the week is the pay cycle (Fri-Thu)', () => {
        const profile: SafeToSpendProfile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'weekly', next_payday: '2026-10-16', working_days_only: false };
        const start = at(2026, 10, 9, 0); // Friday payday-start
        const per = 900 / (52 / 12) / 7;
        const sim = simulate({ profile, start, spendFor: () => per });
        sim.forEach(({ idx, w }) => {
            expect(w.endsAtPayday).toBe(true);
            expect(w.weekDays).toBe(7);
            expect(w.daysLeft).toBe(7 - idx);
            expect(ratio(w)).toBeGreaterThanOrEqual(0.4);
            expect(allFinite(w)).toBe(true);
        });
    });

    it('biweekly: week stays Monday-Sunday inside the fortnight', () => {
        const profile: SafeToSpendProfile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'biweekly', next_payday: '2026-10-23', working_days_only: false };
        // Cycle 9 Oct → 23 Oct. Monday 12 Oct ... Sunday 18.
        const per = (900 * 12 / 26) / 14;
        const hist = Array.from({ length: 3 }, (_, i) => row(at(2026, 10, 9 + i, 13), per)); // 9, 10, 11 Oct
        const sim = simulate({ profile, start: mon, spendFor: () => per, history: hist });
        sim.forEach(({ idx, w }) => {
            expect(w.weekDays).toBe(7);
            expect(w.daysLeft).toBe(7 - idx);
            expect(allFinite(w)).toBe(true);
            expect(ratio(w)).toBeGreaterThanOrEqual(0.4);
        });
    });

    it('stretch mode (irregular, no income): rolling horizon, finite, even spender not amber', () => {
        const profile: SafeToSpendProfile = { monthly_budget: 0, monthly_income: 0, pay_frequency: 'irregular', stretch_horizon_days: 30 };
        const per = 20;
        const sim = simulate({ profile, start: mon, spendFor: () => per, inputs: { walletBalance: 600 - 0, liquidCash: null } });
        // wallet is the pool; spending is not auto-deducted in this harness, so emulate by lowering wallet.
        sim.forEach(({ r, w }) => {
            expect(r.isStretchMode).toBe(true);
            expect(allFinite(w)).toBe(true);
            expect(w.cycleDaysAfter).toBeNull();
            expect(w.endsAtPayday).toBe(false);
        });
        const sim2 = [0, 1, 2, 3, 4, 5, 6].map(k => {
            const now = at(2026, 10, 12 + k, 9);
            const txns = Array.from({ length: k }, (_, j) => row(at(2026, 10, 12 + j, 13), per));
            return derive(profile, txns, now, { walletBalance: 600 - per * k }).weekly;
        });
        sim2.forEach((w, k) => {
            expect(allFinite(w)).toBe(true);
            expect(w.weekDays).toBe(7);
            expect(w.daysLeft).toBe(7 - k);
            expect(ratio(w)).toBeGreaterThanOrEqual(0.4);
        });
        const totals = sim2.map(w => w.total);
        expect(Math.max(...totals) - Math.min(...totals)).toBeLessThan(0.01);
    });

    it('planned big day (Sat 17 Oct £100): total rises by the plan up to and including the plan day, not amber Mon-Sat', () => {
        const plan = [{ date: '2026-10-17', amount: 100, label: 'Night out' }];
        const base = simulate({ profile: monthly(), start: mon, spendFor: () => daily, history });
        const planned = simulate({ profile: monthly(), start: mon, spendFor: j => (j === 5 ? 100 : daily), history, inputs: { plannedDays: plan } });
        planned.slice(0, 6).forEach(({ w, idx }) => {
            expect(allFinite(w)).toBe(true);
            expect(w.total).toBeGreaterThan(base[idx].w.total - 0.01);
            expect(ratio(w)).toBeGreaterThanOrEqual(0.4);
        });
    });

    // REAL (pre-existing engine behaviour, surfaced by this sim): once a planned day is behind us
    // the plan's raise leaves `total` (planDelta only covers the REST of the week) but the plan's spend
    // stays in `spent`. A user who spent exactly their plan reads "over this week" the next day, and
    // the Monday line says "Last week went £X over".
    it('planned big day: the day AFTER the plan day is not "over" for a user who spent exactly the plan', () => {
        const plan = [{ date: '2026-10-17', amount: 100 }];
        const planned = simulate({ profile: monthly(), start: mon, spendFor: j => (j === 5 ? 100 : daily), history, inputs: { plannedDays: plan } });
        expect(planned[6].w.left).toBeGreaterThan(0);
    });

    // The plan funds Saturday's £100 evenly from the cycle's 19 other days (12 Oct to 31 Oct),
    // 6 of them in this week. Following the plan means spending those lower days.
    const planShared = (daily * 20 - 100) / 19;

    it('planned big day: Monday line does not say "over" for a user who followed the plan last week', () => {
        const plan = [{ date: '2026-10-17', amount: 100 }];
        const txns = [...history, ...Array.from({ length: 7 }, (_, j) => row(at(2026, 10, 12 + j, 13), j === 5 ? 100 : planShared))];
        const m = mondayLine(monthly(), txns, at(2026, 10, 19, 9), { plannedDays: plan });
        expect(m.result?.status).not.toBe('over');
    });

    // Review 2026-10-28 P1: the week keeps only the share of the big day that LATER weeks
    // paid for. Spending the flat amount on the other six days ignores their part of it.
    it('planned big day: a user who ignored the plan\'s lower days is over by just this week\'s share', () => {
        const plan = [{ date: '2026-10-17', amount: 100 }];
        const txns = [...history, ...Array.from({ length: 7 }, (_, j) => row(at(2026, 10, 12 + j, 13), j === 5 ? 100 : daily))];
        const m = mondayLine(monthly(), txns, at(2026, 10, 19, 9), { plannedDays: plan });
        expect(m.result?.status).toBe('over');
        expect(m.result?.amount).toBeCloseTo((100 - daily) * 6 / 19, 0);
    });

    it('planned LOW day (Wed £0): week total is lower, still finite and not amber for an even-but-plan-respecting spender', () => {
        const plan = [{ date: '2026-10-14', amount: 0 }];
        const sim = simulate({ profile: monthly(), start: mon, spendFor: j => (j === 2 ? 0 : daily), history, inputs: { plannedDays: plan } });
        sim.forEach(({ w }) => {
            expect(allFinite(w)).toBe(true);
            expect(w.total).toBeGreaterThanOrEqual(0);
        });
    });

    it('unlogged days: a user who logs nothing is assumed on pace, ring stays calm', () => {
        const sim = simulate({ profile: monthly(), start: mon, spendFor: () => 0 });
        sim.forEach(({ w, idx }) => {
            expect(allFinite(w)).toBe(true);
            expect(ratio(w)).toBeGreaterThanOrEqual(0.4);
            expect(w.daysLeft).toBe(7 - idx);
        });
    });

    it('tracked subscription posting mid-week (Wed 14 Oct) does not drain the ring', () => {
        const sub = (posted: boolean): SafeToSpendSubscription => ({
            merchant: 'Netflix', amount: 15.99, cycle: 'monthly', billing_day: 14,
            next_billing_date: posted ? '2026-11-14' : '2026-10-14', is_active: true,
        });
        const charge = row(at(2026, 10, 14, 6, 0), 15.99, { merchant: 'Netflix', category: 'Subscriptions', description: 'Netflix – auto-billed subscription' });
        const sim = simulate({
            profile: monthly(), start: mon, spendFor: () => daily, history,
            extraTxns: [charge],
            subscriptions: k => [sub(k >= 2)],
        });
        // Tue (before) vs Wed 09:00 (after the charge posted)
        const tue = sim[1].w, wed = sim[2].w;
        // Wed's discretionary left should fall by exactly one day's pace (daily), not by the bill too.
        expect(tue.left - wed.left).toBeCloseTo(daily, 0);
        expect(Math.abs(tue.total - wed.total)).toBeLessThan(0.5);
        sim.forEach(({ w }) => expect(ratio(w)).toBeGreaterThanOrEqual(0.4));
    });
});

// ───────────────────────────── 3. Monday line ─────────────────────────────
describe('3. Monday line (deriveYesterday + lastWeekResult)', () => {
    const histTo = (y: number, m: number, d: number, per: number, fromM = 10, fromD = 1) => {
        const out: SafeToSpendTxn[] = [];
        for (let dt = new Date(y, fromM - 1, fromD); dt < new Date(y, m - 1, d); dt = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1)) {
            out.push(row(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 13), per));
        }
        return out;
    };

    it('kept: a normal Monday after an under-spent week says kept, amount = last week allowance - spent', () => {
        const txns = histTo(2026, 10, 19, 10); // £10/day from 1 Oct to 18 Oct
        const { result, yesterday, today } = mondayLine(monthly(), txns, at(2026, 10, 19, 9));
        expect(today.weekly.weekDays).toBe(7);
        expect(today.weekly.daysLeft).toBe(7);
        // Independent calc: pool at Mon 12 Oct start = 900 - 110; 20 days left (12..31) → rate 39.5/day; week = 276.5; spent 70
        const expectedLeft = ((900 - 110) / 20) * 7 - 70;
        expect(yesterday!.weekly.left).toBeCloseTo(expectedLeft, 5);
        expect(result).toEqual({ status: 'kept', amount: expect.closeTo(expectedLeft, 5) });
    });

    it('over: heavy last week says over', () => {
        const txns = histTo(2026, 10, 12, 29).concat(histTo(2026, 10, 19, 80, 10, 12));
        const { result } = mondayLine(monthly(), txns, at(2026, 10, 19, 9));
        expect(result?.status).toBe('over');
        expect(result!.amount).toBeGreaterThan(1);
    });

    it('payday on the Monday: null (cycle changed under it)', () => {
        const profile = monthly({ pay_day: 19, next_payday: '2026-10-19' });
        const txns = histTo(2026, 10, 19, 10, 9, 19).filter(() => true);
        const { result, yesterday, today } = mondayLine(profile, txns, at(2026, 10, 19, 9));
        expect(today.weekly.weekDays).toBe(7);
        expect(yesterday).toBeUndefined();
        expect(result).toBeNull();
    });

    it('payday on the Thursday before: Monday week is the full week after the cut, line is about Mon-Sun', () => {
        const profile = monthly({ pay_day: 15, next_payday: '2026-11-15' });
        const { result, today } = mondayLine(profile, histTo(2026, 10, 19, 10, 10, 15), at(2026, 10, 19, 9));
        expect(today.weekly.weekDays).toBe(7);
        // last week = Thu 15 → Sun 18 (4 days), weekStart = cycle start
        expect(result?.status).toBe('kept');
    });

    it('payday on SUNDAY: a one-day "week" gets no Monday line', () => {
        const profile = monthly({ pay_day: 18, next_payday: '2026-10-18' });
        const { result, yesterday } = mondayLine(profile, [row(at(2026, 10, 18, 13), 5)], at(2026, 10, 19, 9));
        // yesterday (Sun 18) is day 1 of the new cycle; its weekDays = 1
        expect(yesterday!.weekly.weekDays).toBe(1);
        expect(result).toBeNull();
    });

    it('cycle began Thursday (4-day first week): Monday summarises the 4-day week', () => {
        const profile = monthly({ pay_day: 15, next_payday: '2026-11-15' });
        const txns = [row(at(2026, 10, 16, 13), 20), row(at(2026, 10, 17, 13), 20), row(at(2026, 10, 18, 13), 20), row(at(2026, 10, 15, 13), 20)];
        const { result, yesterday } = mondayLine(profile, txns, at(2026, 10, 19, 9));
        // eslint-disable-next-line no-console
        console.log('[4-day first week Monday line]', result, 'yesterday weekDays', yesterday!.weekly.weekDays, 'total', yesterday!.weekly.total, 'left', yesterday!.weekly.left);
        expect(yesterday!.weekly.weekDays).toBe(4);
        expect(result).not.toBeNull();
    });

    // REAL: at the last instant of Sunday the engine has not assumed Sunday itself as spent (unlogged
    // days are only assumed for days BEFORE "today"), so a user who logs nothing ends the week with one
    // full day's allowance "left": every such user would read "You kept £29" every Monday.
    it('user who logged nothing all last week: Monday does not say "kept" a whole day\'s allowance', () => {
        const { result, today } = mondayLine(monthly(), [], at(2026, 10, 19, 9));
        expect(result === null || result.amount < today.dailyAllowance * 0.5).toBe(true);
    });

    it('user who logged nothing all last week: no Monday line (Sunday\'s assumed pace comes off)', () => {
        const { result } = mondayLine(monthly(), [], at(2026, 10, 19, 9));
        expect(result).toBeNull();
    });

    it('a refund (positive amount) last week does not create phantom kept money', () => {
        const base = histTo(2026, 10, 19, 10);
        const withRefund = [...base, { amount: 50, category: 'Shopping', merchant: 'Zara', created_at: at(2026, 10, 14, 11) } as SafeToSpendTxn];
        const a = mondayLine(monthly(), base, at(2026, 10, 19, 9)).yesterday!.weekly;
        const b = mondayLine(monthly(), withRefund, at(2026, 10, 19, 9)).yesterday!.weekly;
        expect(b.left).toBeCloseTo(a.left, 6);
        expect(b.spent).toBeCloseTo(a.spent, 6);
    });

    it('foreign-currency linked rows last week are excluded from the week', () => {
        const base = histTo(2026, 10, 19, 10);
        const eur = [...base, row(at(2026, 10, 14, 11), 200, { bank_account_id: 'acc1', currency_code: 'EUR' } as Partial<SafeToSpendTxn>)];
        const a = mondayLine(monthly(), base, at(2026, 10, 19, 9)).yesterday!.weekly;
        const b = mondayLine(monthly(), eur, at(2026, 10, 19, 9)).yesterday!.weekly;
        expect(b.left).toBeCloseTo(a.left, 6);
    });

    it('future-dated rows (after Monday today) never change the Monday line', () => {
        const base = histTo(2026, 10, 19, 10);
        const a = mondayLine(monthly(), base, at(2026, 10, 19, 9));
        const b = mondayLine(monthly(), [...base, row(at(2026, 10, 22, 9), 500), row(at(2026, 10, 20, 0, 0, 0), 500)], at(2026, 10, 19, 9));
        expect(b.result).toEqual(a.result);
        expect(b.today.weekly.left).toBeCloseTo(a.today.weekly.left, 6);
    });

    it('account created mid-last-week (no rows before Wed 14 Oct)', () => {
        const txns = [row(at(2026, 10, 14, 13), 20), row(at(2026, 10, 15, 13), 20), row(at(2026, 10, 16, 13), 20), row(at(2026, 10, 17, 13), 20), row(at(2026, 10, 18, 13), 20)];
        const { result, yesterday } = mondayLine(monthly(), txns, at(2026, 10, 19, 9));
        expect(allFinite(yesterday!.weekly)).toBe(true);
        // eslint-disable-next-line no-console
        console.log('[late-start account Monday line]', result);
        expect(result === null || result.amount > 0).toBe(true);
    });

    it('stretch mode, nothing logged last week: no Monday line (nothing is assumed in stretch)', () => {
        const profile: SafeToSpendProfile = { monthly_budget: 0, monthly_income: 0, pay_frequency: 'irregular' };
        const { result, yesterday } = mondayLine(profile, [], at(2026, 10, 19, 9), { walletBalance: 500 });
        expect(yesterday?.weekly).toBeDefined();
        expect(result).toBeNull();
    });

    it('stretch mode, a light logged week: the Monday line says what was kept', () => {
        const profile: SafeToSpendProfile = { monthly_budget: 0, monthly_income: 0, pay_frequency: 'irregular' };
        // £500 cash over the default 30-day horizon is about £16.67 a day; £5 spent each day last week.
        const txns = Array.from({ length: 7 }, (_, j) => row(at(2026, 10, 12 + j, 13), 5));
        const inputs = { walletBalance: 500, liquidCash: 500 };
        const { result, yesterday } = mondayLine(profile, txns, at(2026, 10, 19, 9), inputs);
        expect(result?.status).toBe('kept');
        expect(result!.amount).toBeCloseTo(yesterday!.weekly.left, 6);
        expect(result!.amount).toBeGreaterThan(0);
    });

    it('weekly-cadence payer: never a Monday line (week = cycle)', () => {
        const profile: SafeToSpendProfile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'weekly', next_payday: '2026-10-23' };
        const { result } = mondayLine(profile, [], at(2026, 10, 19, 9));
        expect(result).toBeNull();
    });

    it('non-Monday weekday never has a Monday line', () => {
        for (let d = 20; d <= 25; d++) {
            const { result } = mondayLine(monthly(), histTo(2026, 10, d, 10), at(2026, 10, d, 9));
            expect(result).toBeNull();
        }
    });

    describe('autumn DST change (Sun 25 Oct 2026, Europe/London)', () => {
        it('TZ is Europe/London and the clocks really change', () => {
            expect(new Date(2026, 9, 26).getTime() - new Date(2026, 9, 25).getTime()).toBe(25 * 3600 * 1000);
        });

        it('Monday 26 Oct: last week (Mon 19 - Sun 25, with a 25-hour Sunday) is judged on the right days', () => {
            const profile = monthly({ pay_day: 5, next_payday: '2026-11-05' }); // cycle 5 Oct -> 5 Nov (31 days)
            const txns = histTo(2026, 10, 26, 10, 10, 5);
            const { result, yesterday, today } = mondayLine(profile, txns, at(2026, 10, 26, 9));
            expect(today.weekly.weekDays).toBe(7);
            expect(today.weekly.daysLeft).toBe(7);
            expect(yesterday!.weekly.daysLeft).toBe(1);
            expect(yesterday!.weekly.weekDays).toBe(7);
            // pool at Mon 19 Oct = 900 - 14 days x 10; 17 days left (19 Oct..4 Nov)
            const expectedLeft = ((900 - 140) / 17) * 7 - 70;
            expect(yesterday!.weekly.left).toBeCloseTo(expectedLeft, 5);
            expect(result?.status).toBe('kept');
        });

        it('payday on Sunday 1 Nov: Monday 26 Oct week is Mon-Sat (6 days) and the DST Monday line is about the 7-day week before', () => {
            const { today, result, yesterday } = mondayLine(monthly(), histTo(2026, 10, 26, 10), at(2026, 10, 26, 9));
            expect(today.weekly.weekDays).toBe(6);
            expect(today.weekly.endsAtPayday).toBe(true);
            // weekDays === daysLeft (6) still holds on Monday, so the Monday line still appears
            expect(yesterday!.weekly.weekDays).toBe(7);
            expect(result?.status).toBe('kept');
        });

        it('every day of the DST week has a consistent day count (7..1)', () => {
            for (let k = 0; k < 7; k++) {
                const r = derive(monthly(), histTo(2026, 10, 19 + k, 29), at(2026, 10, 19 + k, k === 6 ? 23 : 9, k === 6 ? 59 : 0, k === 6 ? 59 : 0));
                expect(r.weekly.daysLeft).toBe(7 - k);
                expect(r.weekly.weekDays).toBe(7);
                expect(allFinite(r.weekly)).toBe(true);
            }
        });

        it('a row at 23:30 Sunday 25 Oct (post clock change) counts as Sunday, not Monday', () => {
            const sunLate = row(at(2026, 10, 25, 23, 30), 40);
            const sun = derive(monthly(), [sunLate], at(2026, 10, 25, 23, 45));
            const mon = derive(monthly(), [sunLate], at(2026, 10, 26, 9));
            expect(sun.todaySpending).toBe(40);
            expect(mon.todaySpending).toBe(0);
        });

        it('a row at 01:30 on the repeated hour (Sunday) is Sunday', () => {
            const rep = row(new Date(Date.UTC(2026, 9, 25, 1, 30)), 12); // 01:30 UTC = 01:30 GMT (after change)
            const r = derive(monthly(), [rep], at(2026, 10, 25, 12));
            expect(r.todaySpending).toBe(12);
        });
    });
});

// ───────────────────────────── 4. future-dated rows ─────────────────────────────
describe('4. future-dated rows', () => {
    const now = at(2026, 10, 14, 12); // Wednesday
    const none = derive(monthly(), [], now);

    it('23:59:59 today counts', () => {
        const r = derive(monthly(), [row(at(2026, 10, 14, 23, 59, 59), 20)], now);
        expect(r.todaySpending).toBe(20);
        expect(r.weekly.left).toBeLessThan(none.weekly.left);
    });

    it('00:00:00 tomorrow does not count anywhere', () => {
        const r = derive(monthly(), [row(at(2026, 10, 15, 0, 0, 0), 20)], now);
        expect(r.todaySpending).toBe(0);
        expect(r.cycleSpent).toBe(none.cycleSpent);
        expect(r.weekly.left).toBeCloseTo(none.weekly.left, 8);
        expect(r.safeToSpend).toBeCloseTo(none.safeToSpend, 8);
    });

    it('00:00:00 today counts, 23:59:59.999 yesterday does not', () => {
        expect(derive(monthly(), [row(at(2026, 10, 14, 0, 0, 0), 20)], now).todaySpending).toBe(20);
        expect(derive(monthly(), [row(new Date(2026, 9, 13, 23, 59, 59, 999), 20)], now).todaySpending).toBe(0);
    });

    it('a tracked bill dated tomorrow neither counts as spend nor settles the reserve', () => {
        const sub: SafeToSpendSubscription = { merchant: 'Netflix', amount: 15.99, cycle: 'monthly', billing_day: 15, next_billing_date: '2026-10-15', is_active: true };
        const bill = row(at(2026, 10, 15, 6), 15.99, { merchant: 'Netflix', category: 'Subscriptions', description: 'Netflix – auto-billed subscription' });
        const a = derive(monthly(), [], now, { subscriptions: [sub] });
        const b = derive(monthly(), [bill], now, { subscriptions: [sub] });
        expect(b.todaySpending).toBe(0);
        expect(b.todaySubscriptionCharges).toBe(0);
        expect(b.upcomingBillsReserve).toBeCloseTo(a.upcomingBillsReserve, 8);
        expect(b.weekly.left).toBeCloseTo(a.weekly.left, 8);
        expect(b.cycleSpent).toBe(a.cycleSpent);
    });

    it('B6: today\'s posted tracked bill still counts as yesterday\'s reserve in the trend', () => {
        const sub: SafeToSpendSubscription = { merchant: 'Netflix', amount: 60, cycle: 'monthly', billing_day: 14, next_billing_date: '2026-11-14', is_active: true };
        const bill = row(at(2026, 10, 14, 6), 60, { merchant: 'Netflix', category: 'Subscriptions', description: 'Netflix – auto-billed subscription' });
        const inputs: SafeToSpendInputs = { profile: monthly(), transactions: [bill], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', subscriptions: [sub], now };
        const today = deriveSafeToSpend(inputs);
        const y = deriveYesterday(inputs, today, now)!;
        // Yesterday's engine saw the bill as spend-before-today (tracked), so the pool is net of it.
        const yPrev = deriveYesterdayAllowance(inputs, today, now)!;
        expect(yPrev).toBeCloseTo(today.dailyAllowance, 1);
        expect(y.cycleSpent).toBe(60);
        expect(y.todaySpending).toBe(0);
    });

    it('trend: rows from tomorrow are dropped from yesterday too, and a row today is dropped', () => {
        const inputs: SafeToSpendInputs = {
            profile: monthly(), transactions: [row(at(2026, 10, 14, 10), 25), row(at(2026, 10, 15, 9), 99)],
            totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now,
        };
        const today = deriveSafeToSpend(inputs);
        const y = deriveYesterday(inputs, today, now)!;
        expect(y.cycleSpent).toBe(0);
    });
});

// ───────────────────────────── 5. JPY & tiny budget ─────────────────────────────
describe('5. JPY and tiny budgets for the within-one-unit threshold', () => {
    const last = (left: number, over: Partial<WeeklySafeToSpend> = {}) =>
        ({ left, daysLeft: 1, endsAtPayday: false, noAllowance: false, ...over });
    const thisMon = { daysLeft: 7, weekDays: 7 };

    it('threshold boundaries', () => {
        expect(lastWeekResult(thisMon, last(0.99))).toBeNull();
        expect(lastWeekResult(thisMon, last(-0.99))).toBeNull();
        expect(lastWeekResult(thisMon, last(1))).toEqual({ status: 'kept', amount: 1 });
        expect(lastWeekResult(thisMon, last(-1))).toEqual({ status: 'over', amount: 1 });
        expect(lastWeekResult(thisMon, last(NaN))).toBeNull();
        expect(lastWeekResult(thisMon, last(Infinity))).toBeNull();
    });

    it('JPY: a ¥1.5 leftover is announced as "kept ¥2" territory (1 unit = ¥1)', () => {
        const jpy: SafeToSpendProfile = { monthly_budget: 90000, monthly_income: 200000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-11-01', working_days_only: false };
        const per = 90000 / 31;
        const txns = Array.from({ length: 18 }, (_, i) => row(at(2026, 10, 1 + i, 13), per));
        const inputs: SafeToSpendInputs = { profile: jpy, transactions: txns, totalLocked: 0, walletBalance: 0, homeCurrency: 'JPY', now: at(2026, 10, 19, 9) };
        const today = deriveSafeToSpend(inputs);
        const y = deriveYesterday(inputs, today, inputs.now!)!;
        expect(allFinite(y.weekly)).toBe(true);
        const res = lastWeekResult(today.weekly, y.weekly);
        // Evenly spending in JPY lands within ¥1: no line.
        expect(res).toBeNull();
        // Overspend by ~¥300 (about £1.50): line says over ¥300, which is correct for JPY.
        const heavy = txns.map((t, i) => (i === 17 ? { ...t, amount: Number(t.amount) - 300 } : t));
        const hi = { ...inputs, transactions: heavy };
        const t2 = deriveSafeToSpend(hi);
        const y2 = deriveYesterday(hi, t2, hi.now!)!;
        const r2 = lastWeekResult(t2.weekly, y2.weekly);
        expect(r2?.status).toBe('over');
        expect(r2!.amount).toBeGreaterThan(200);
    });

    it('tiny £7/month budget: weekly allowance ~£1.6; a one-unit threshold swallows a whole week of difference', () => {
        const tiny = monthly({ monthly_budget: 7 });
        const w = derive(tiny, [], at(2026, 10, 19, 9)).weekly;
        expect(allFinite(w)).toBe(true);
        expect(w.total).toBeLessThan(2);
        // Last week fully spent vs not spent: both are < £1 apart from the allowance so the line is null.
        const spentAll = Array.from({ length: 7 }, (_, i) => row(at(2026, 10, 12 + i, 13), 0.22));
        const { result } = mondayLine(tiny, spentAll, at(2026, 10, 19, 9));
        // eslint-disable-next-line no-console
        console.log('[tiny budget Monday line]', result);
        expect(result).toBeNull();
        // Overspending the whole £7 budget: pool is empty, so noAllowance; the zero reason owns it, no Monday line.
        const { result: r2, yesterday } = mondayLine(tiny, [row(at(2026, 10, 15, 13), 6.5)], at(2026, 10, 19, 9));
        expect(yesterday!.weekly.noAllowance).toBe(true);
        expect(r2).toBeNull();
        // A £7 budget's whole weekly allowance is under £3, so the 1-unit floor means "over" can never be shown
        // and "kept" only when more than ~40% of the week was untouched.
        const kept = mondayLine(tiny, [], at(2026, 10, 19, 9));
        // eslint-disable-next-line no-console
        console.log('[tiny budget nothing logged]', kept.result, 'total', kept.yesterday!.weekly.total);
    });

    it('tiny budget, pace colour: finite, never NaN, ratio defined when total is a few pence', () => {
        const tiny = monthly({ monthly_budget: 0.5 });
        for (let k = 0; k < 7; k++) {
            const w = derive(tiny, [], at(2026, 10, 12 + k, 9)).weekly;
            expect(allFinite(w)).toBe(true);
            expect(Number.isFinite(ratio(w))).toBe(true);
        }
    });
});

// ───────────────────────────── 6. BalanceHeader render ─────────────────────────────
describe('6. BalanceHeader Monday render cases', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const React = require('react');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { act, fireEvent, render } = require('@testing-library/react-native');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { BalanceHeader } = require('../components/BalanceHeader');

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
        act(() => { jest.runOnlyPendingTimers(); });
        jest.useRealTimers();
    });

    const base = { safeToSpend: 12, walletBalance: 1240.1, currencyCode: 'GBP', dailyBudget: 30, onEditWallet: jest.fn() };
    const monday = () => buildWeeklyFigure({
        poolNow: 630, spreadDays: 21, elapsed: 0, todaySpending: 0, spentBeforeToday: 0,
        window: { daysLeft: 7, endsAtPayday: false, cycleDaysAfter: 14 },
    });
    const kept = { status: 'kept' as const, amount: 18 };

    it('balance hidden: no amount of any kind (including the last-week figure) is shown', () => {
        const ui = render(React.createElement(BalanceHeader, { ...base, weekly: monday(), lastWeek: kept }));
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('You kept £18.00 last week');
        fireEvent.press(ui.getByLabelText('Hide balance'));
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
        expect(ui.queryByText(/£18/)).toBeNull();
        expect(ui.queryByText(/last week/i, { includeHiddenElements: true })).toBeNull();
        const json = JSON.stringify(ui.toJSON());
        expect(json).not.toMatch(/18\.00/);
        expect(json).not.toMatch(/You kept/);
    });

    it('account pager: total page shows last week; an account page keeps its own daily-average line', () => {
        const total = { id: 'total', kind: 'total' as const, label: 'Budget', amount: 12, currency: 'GBP' };
        const acc = (id: string, label: string) => ({
            id, kind: 'account' as const, label, amount: 41.33, currency: 'GBP', accountType: 'TRANSACTION' as const,
            balanceMajor: 1240, spreadDays: 30, isNegativeBalance: false,
        });
        const pages = [total, acc('a1', 'Revolut'), acc('a2', 'Monzo')];
        const ui = render(React.createElement(BalanceHeader, { ...base, weekly: monday(), lastWeek: kept, safeToSpendPages: pages, onExplainAllowance: jest.fn() }));
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('You kept £18.00 last week');
        fireEvent.press(ui.getByLabelText('Show Revolut'));
        const label = ui.getByTestId('weekly-daily-average').props.accessibilityLabel;
        expect(label).toMatch(/^About £[\d.]+ a day until Sunday$/);
        expect(label).not.toMatch(/last week/);
    });

    it('already over this week: the over/next-week line wins, last week hidden', () => {
        const over = buildWeeklyFigure({
            poolNow: 630, spreadDays: 21, elapsed: 0, todaySpending: 300, spentBeforeToday: 0,
            window: { daysLeft: 7, endsAtPayday: false, cycleDaysAfter: 14 },
        });
        expect(over.left).toBeLessThan(0);
        const ui = render(React.createElement(BalanceHeader, { ...base, safeToSpend: 0, weekly: over, lastWeek: kept }));
        const label = ui.getByTestId('weekly-daily-average').props.accessibilityLabel;
        expect(label).not.toMatch(/last week/i);
        expect(label).toMatch(/Next week/);
    });

    it('exactly £0 left this week: "Nothing left until Monday" wins over last week', () => {
        const zero = buildWeeklyFigure({
            poolNow: 630, spreadDays: 21, elapsed: 0, todaySpending: 210, spentBeforeToday: 0,
            window: { daysLeft: 7, endsAtPayday: false, cycleDaysAfter: 14 },
        });
        expect(zero.left).toBe(0);
        const ui = render(React.createElement(BalanceHeader, { ...base, safeToSpend: 0, weekly: zero, lastWeek: kept }));
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('Nothing left until Monday');
    });

    it('noAllowance week: no pill at all even with a lastWeek prop', () => {
        const none = buildWeeklyFigure({
            poolNow: 0, spreadDays: 12, elapsed: 0, todaySpending: 0, spentBeforeToday: 0,
            window: { daysLeft: 7, endsAtPayday: false, cycleDaysAfter: 5 },
        });
        const ui = render(React.createElement(BalanceHeader, {
            ...base, safeToSpend: 0, dailyBudget: 0, weekly: none, lastWeek: kept,
            zeroState: { kind: 'budget_used_up', daysLeft: 12, heldByBillsAndGoals: false },
        }));
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
        expect(ui.queryByText(/last week/i, { includeHiddenElements: true })).toBeNull();
    });

    it('over-last-week line uses the over wording', () => {
        const ui = render(React.createElement(BalanceHeader, { ...base, weekly: monday(), lastWeek: { status: 'over', amount: 40 } }));
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('Last week went £40.00 over');
    });

    it('Monday colour is unchanged by pace (first day: pace base = total)', () => {
        const w = monday();
        expect(weekPaceBase(w)).toBeCloseTo(w.total);
    });
});

// ───────────────────── review 2026-10-28: the three new findings ─────────────────────
describe('review 2026-10-28', () => {
    // P1: £1 a day 1–26 Oct, a planned £100 on Tue 27 Oct, the cycle's last week before payday.
    describe('P1: a past big day never raises the week above the money there is', () => {
        const profile = monthly({ monthly_budget: 310, monthly_income: 2000 });
        const plan = [{ date: '2026-10-27', amount: 100 }];
        const spendOn = (d: number) => (d === 27 ? 100 : 1);
        function weekOn(day: number, hour = 9) {
            const txns = Array.from({ length: day - 1 }, (_, i) => row(at(2026, 10, 1 + i, 13), spendOn(1 + i)));
            const cash = 310 - txns.reduce((sum, t) => sum - Number(t.amount), 0);
            return derive(profile, txns, at(2026, 10, day, hour), { walletBalance: cash, liquidCash: cash, plannedDays: plan }).weekly;
        }

        it('the week total is stable across the planned day and `left` never exceeds the pool', () => {
            const weeks = [26, 27, 28, 31].map(d => weekOn(d));
            weeks.forEach(w => {
                expect(allFinite(w)).toBe(true);
                expect(w.left).toBeLessThanOrEqual(w.poolLeft + 0.005);
            });
            const totals = weeks.map(w => w.total);
            expect(Math.max(...totals) - Math.min(...totals)).toBeLessThan(1);
            // 28 Oct, after the £100: £184 of cash is all there is.
            expect(weeks[2].left).toBeLessThanOrEqual(184 + 0.005);
        });

        it('buildWeeklyFigure: a past premium is kept only for the share later weeks paid', () => {
            const win = { daysLeft: 4, endsAtPayday: true, cycleDaysAfter: 0 };
            const w = buildWeeklyFigure({ poolNow: 184, spreadDays: 4, elapsed: 2, todaySpending: 0, spentBeforeToday: 101, window: win, pastPlanned: [100] });
            expect(w.total).toBeCloseTo(285);
            expect(w.left).toBeCloseTo(184);
        });
    });

    // P2: a stretch user on Monday 2 Nov; the dashboard's read starts on 1 Nov.
    describe('P2: no Monday line when last week is not fully loaded', () => {
        const profile: SafeToSpendProfile = { monthly_budget: 0, monthly_income: 0, pay_frequency: 'irregular', stretch_horizon_days: 30 };
        const txns = [
            ...Array.from({ length: 6 }, (_, i) => row(at(2026, 10, 26 + i, 13), 50)),
            row(at(2026, 11, 1, 13), 10),
        ];
        const now = at(2026, 11, 2, 9);
        const inputsFrom = (from: Date): SafeToSpendInputs => ({
            profile, transactions: txns.filter(t => new Date(t.created_at) >= from),
            totalLocked: 0, walletBalance: 500, liquidCash: 500, homeCurrency: 'GBP', now,
        });

        it('says nothing when the read starts after last Monday', () => {
            const from = at(2026, 11, 1, 0);
            const inputs = inputsFrom(from);
            const today = deriveSafeToSpend(inputs);
            expect(deriveLastWeekResult(inputs, today, now, deriveYesterday(inputs, today, now), from)).toBeNull();
        });

        it('still speaks with the whole week loaded', () => {
            const from = at(2026, 10, 1, 0);
            const inputs = inputsFrom(from);
            const today = deriveSafeToSpend(inputs);
            const yesterday = deriveYesterday(inputs, today, now);
            // The week's total as Sunday showed it (lib/weekAllowanceRecord.ts).
            expect(deriveLastWeekResult(inputs, today, now, yesterday, from, yesterday!.weekly!.total)?.status).toBe('over');
        });
    });

    // P2: Monday's income must not change how last week ended.
    it('P2: income that arrives on Monday does not rewrite last week', () => {
        const profile = monthly({ monthly_budget: 0 });
        const week = Array.from({ length: 7 }, (_, j) => row(at(2026, 10, 12 + j, 13), 10));
        const now = at(2026, 10, 19, 12);
        // Sunday morning, before Sunday's £10: what the dashboard recorded for the week.
        const sunday = at(2026, 10, 18, 9);
        const recorded = deriveSafeToSpend({
            profile, transactions: week.slice(0, 6), totalLocked: 0,
            walletBalance: 210, liquidCash: 210, homeCurrency: 'GBP', now: sunday,
        }).weekly!.total;
        const result = (cash: number, extra: SafeToSpendTxn[], rec: number | null = recorded) => {
            const inputs: SafeToSpendInputs = {
                profile, transactions: [...week, ...extra], totalLocked: 0,
                walletBalance: cash, liquidCash: cash, homeCurrency: 'GBP', now,
            };
            const today = deriveSafeToSpend(inputs);
            return deriveLastWeekResult(inputs, today, now, deriveYesterday(inputs, today, now), at(2026, 10, 1, 0), rec);
        };
        const income = [{ amount: 200, category: 'Income', merchant: 'Employer', created_at: at(2026, 10, 19, 10) }];
        const before = result(200, []);
        const after = result(400, income);
        expect(before?.status).toBe('kept');
        expect(after?.status).toBe(before?.status);
        expect(after?.amount).toBeCloseTo(before!.amount, 2);
        // No record: last week's allowance is not known, so nothing is said (review R4).
        expect(result(400, income, null)).toBeNull();
    });

    // P3 complete: a balance typed in on Monday leaves no row, so only the allowance recorded
    // during last week keeps the result still (lib/weekAllowanceRecord.ts).
    describe('P3: the allowance recorded last week', () => {
        const profile = monthly({ monthly_budget: 0 });
        const week = Array.from({ length: 7 }, (_, j) => row(at(2026, 10, 12 + j, 13), 10));
        const monday = at(2026, 10, 19, 12);
        const inputsAt = (now: Date, cash: number): SafeToSpendInputs => ({
            profile, transactions: week.filter(t => new Date(t.created_at) <= now), totalLocked: 0,
            walletBalance: cash, liquidCash: cash, homeCurrency: 'GBP', now,
        });
        const mondayResult = (cash: number, recorded?: number | null) => {
            const inputs = inputsAt(monday, cash);
            const today = deriveSafeToSpend(inputs);
            const yesterday = deriveYesterday(inputs, today, monday);
            return deriveLastWeekResult(inputs, today, monday, yesterday, at(2026, 10, 1, 0), recorded);
        };
        // What the dashboard showed on Sunday morning, before Sunday's £10 (£210 then).
        const sunday = at(2026, 10, 18, 9);
        const sundayResult = deriveSafeToSpend(inputsAt(sunday, 210));
        const recorded = sundayResult.weekly!.total;

        it('records the same week the Monday line asks for', () => {
            const inputs = inputsAt(monday, 200);
            const today = deriveSafeToSpend(inputs);
            const yesterday = deriveYesterday(inputs, today, monday)!;
            expect(lastWeekStartDay(yesterday, monday)).toBe(weekStartDayOf(sundayResult, sunday));
            const rec = rememberWeekTotal(
                rememberWeekTotal(null, weekStartDayOf(sundayResult, sunday), recorded, 'GBP'),
                weekStartDayOf(today, monday), today.weekly!.total, 'GBP');
            expect(recordedWeekTotal(rec, lastWeekStartDay(yesterday, monday), 'GBP')).toBe(recorded);
        });

        it('matches yesterday\'s own week when nothing changed', () => {
            const inputs = inputsAt(monday, 200);
            const today = deriveSafeToSpend(inputs);
            const unchanged = lastWeekFromYesterday(today, deriveYesterday(inputs, today, monday), monday);
            const withRecord = mondayResult(200, recorded);
            expect(withRecord?.status).toBe(unchanged?.status);
            expect(withRecord?.amount).toBeCloseTo(unchanged!.amount, 2);
        });

        it('says nothing without a record (review R4)', () => {
            expect(mondayResult(200)).toBeNull();
            expect(mondayResult(200, null)).toBeNull();
        });

        it('a balance edited by hand on Monday does not move it', () => {
            const plain = mondayResult(200, recorded);
            expect(plain?.status).toBe('kept');
            const edited = mondayResult(400, recorded);
            expect(edited?.status).toBe('kept');
            expect(edited?.amount).toBeCloseTo(plain!.amount, 2);
        });

        it('a spend logged late for last week still counts against the recorded allowance', () => {
            const late = row(at(2026, 10, 17, 15), 30);
            const inputs = { ...inputsAt(monday, 170), transactions: [...week, late] };
            const today = deriveSafeToSpend(inputs);
            const result = deriveLastWeekResult(inputs, today, monday, deriveYesterday(inputs, today, monday), at(2026, 10, 1, 0), recorded);
            const signed = result!.status === 'kept' ? result!.amount : -result!.amount;
            expect(signed).toBeCloseTo(mondayResult(200, recorded)!.amount - 30, 2);
        });
    });
});

describe('weekAllowanceRecord', () => {
    it('keeps last week when the first total of a new week arrives', () => {
        const rec = rememberWeekTotal(rememberWeekTotal(null, 100, 50, 'GBP'), 107, 60, 'GBP');
        expect(recordedWeekTotal(rec, 100, 'GBP')).toBe(50);
        expect(recordedWeekTotal(rec, 107, 'GBP')).toBe(60);
    });

    it('overwrites the same week with the latest total', () => {
        const rec = rememberWeekTotal(rememberWeekTotal(rememberWeekTotal(null, 93, 40, 'GBP'), 100, 50, 'GBP'), 100, 55, 'GBP');
        expect(recordedWeekTotal(rec, 100, 'GBP')).toBe(55);
        expect(recordedWeekTotal(rec, 93, 'GBP')).toBe(40);
    });

    it('drops weeks older than the one before, and a clock set back', () => {
        const rec = rememberWeekTotal(rememberWeekTotal(rememberWeekTotal(null, 93, 40, 'GBP'), 100, 50, 'GBP'), 107, 60, 'GBP');
        expect(recordedWeekTotal(rec, 93, 'GBP')).toBeNull();
        const back = rememberWeekTotal(rec, 100, 45, 'GBP');
        expect(recordedWeekTotal(back, 100, 'GBP')).toBe(45);
        expect(recordedWeekTotal(back, 107, 'GBP')).toBeNull();
    });

    it('ignores junk', () => {
        expect(recordedWeekTotal({ current: { weekStartDay: 100, total: NaN, currency: 'GBP' } }, 100, 'GBP')).toBeNull();
        expect(recordedWeekTotal(null, 100, 'GBP')).toBeNull();
        expect(rememberWeekTotal(null, 100, -5, 'GBP')).toEqual({});
        expect(rememberWeekTotal(null, 100, 5, null)).toEqual({});
    });
});
