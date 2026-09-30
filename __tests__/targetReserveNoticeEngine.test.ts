/**
 * Audit 2026-09-29 (P1): the create-target notice computed the new daily amount
 * in closed form and disagreed with what the engine then showed. It now re-runs
 * the REAL engine with the prospective goal added to the pulse inputs
 * (moneyFormPulseLoader.previewDailyAllowanceWithGoal), so the promised "your
 * new daily" equals the post-creation headline.
 *
 * Cycle: 1 Sep → 1 Oct 2026, "now" = 10 Sep noon (21 days left incl. today).
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/goalReserveLoader', () => ({ loadGoalReserveInputs: jest.fn() }));

import fs from 'fs';
import path from 'path';
import { buildSafeToSpendInputs, computeSafeToSpend } from '../lib/safeToSpendInputs';
import { deriveSafeToSpend } from '../lib/safeToSpend';
import { previewDailyAllowanceWithGoal } from '../lib/moneyFormPulseLoader';
import { buildTargetReserveNotice } from '../lib/targetReserveNotice';
import { goalHoldToday } from '../lib/heroGoalHold';
import type { ReservableGoal } from '../lib/goalReserve';

const now = new Date(2026, 8, 10, 12, 0, 0);
const money = (n: number) => `£${n.toFixed(2)}`;

// The spend is logged EVERY day 1–9 Sep (spent ÷ 9 each) so the plain normal math
// applies: a quiet run of 3+ days is assumed spent at the steady pace, so one big
// row on day 1 would be followed by eight assumed days (lib/unloggedDays.ts).
function scenario(budget: number, spent: number, target: number, date: string, priority: 'high' | 'medium' | 'low' = 'high') {
    const profile: any = {
        monthly_budget: budget, monthly_income: 2000, currency_code: 'GBP', pay_frequency: 'monthly',
        pay_day: 1, next_payday: '2026-10-01', working_days_only: false, manual_wallet_balance: 5000, wallet_balance: 5000,
    };
    const inputs = buildSafeToSpendInputs({
        profile, subscriptions: [], bankAccounts: [],
        transactions: spent
            ? Array.from({ length: 9 }, (_, i) => ({
                amount: -(spent / 9), category: 'Food', created_at: new Date(2026, 8, 1 + i, 10).toISOString(), bank_account_id: null,
            } as any))
            : [],
    });
    const before = computeSafeToSpend(inputs, now);
    const goal: ReservableGoal = {
        id: 'new', name: 'Big', target_amount: target, current_amount: 0, target_date: date,
        is_shared: false, currency_code: 'GBP', created_at: now.toISOString(),
    };
    const after = previewDailyAllowanceWithGoal({ engine: { inputs, now } }, goal, priority);
    const cycle = { cycleStart: before.payCycle.cycleStart, nextPayday: before.payCycle.nextPayday, daysRemaining: before.payCycle.daysRemaining };
    const notice = (withEngine: boolean) => buildTargetReserveNotice({
        goal, priority,
        allowancePerDay: before.allowanceBeforeGoalHold,
        existingReservePerDay: goalHoldToday(before),
        cycle, now, homeCurrency: 'GBP', formatMoney: money, formatDate: d => d,
        engine: withEngine ? { dailyAllowanceBefore: before.dailyAllowance, dailyAllowanceAfter: after } : null,
    })!;
    // What the ring shows after creation, computed through a separate path: the engine
    // over the same inputs with the goal actually in the list.
    const ring = deriveSafeToSpend({ ...inputs, now, goals: [{ ...goal, priority }] } as never).dailyAllowance;
    return { before, after, ring, goal, notice };
}

describe('the notice promises the post-creation headline (audit repros)', () => {
    it('budget £900, £600 spent, high £9,000 goal due 1 Dec: ring £0.00 — the closed form said £7.14', () => {
        const s = scenario(900, 600, 9000, '2026-12-01');
        expect(s.ring).toBe(0);
        expect(s.notice(false).newDailyAllowance).toBeGreaterThan(5); // the old, wrong promise
        const n = s.notice(true);
        expect(n.newDailyAllowance).toBe(s.ring);
        expect(n.vars.daily).toBe('£0.00');
        // What it takes off today's figure is the whole £14.29 that was there.
        expect(n.appliedPerDay).toBeCloseTo(s.before.dailyAllowance, 6);
        expect(n.vars.amount).toBe(money(s.before.dailyAllowance));
    });

    it('an unreachable notice quotes ONE number for "spare" and "holding back" (no two figures for one thing)', () => {
        const s = scenario(900, 600, 9000, '2026-12-01');
        const n = s.notice(true);
        expect(n.outcome).toBe('unreachable');
        expect(n.vars.spare).toBe(n.vars.amount);
        expect(n.reachability.sparePerDay).toBeCloseTo(n.appliedPerDay, 9);
        expect(n.reachability.shortfallPerDay).toBeCloseTo(Math.max(0, n.reachability.neededPerDay - n.appliedPerDay), 9);
        expect(n.vars.gap).toBe(money(n.reachability.shortfallPerDay));
        // The closed form (no engine) is untouched and self-consistent as before.
        const closed = s.notice(false);
        expect(closed.vars.spare).toBe(closed.vars.amount);
    });

    it('pool cap binding: £300 spent of £900, high £9,000 goal — the ring halves the day, the closed form said £14.29', () => {
        const s = scenario(900, 300, 9000, '2026-12-01');
        expect(s.notice(false).newDailyAllowance).toBeCloseTo(14.2857, 3);
        const n = s.notice(true);
        expect(n.newDailyAllowance).toBeCloseTo(s.ring, 9);
        expect(n.newDailyAllowance).toBeCloseTo(s.before.dailyAllowance / 4, 6);
    });

    it('an ACCEPTED target too: £900 budget, high £300 due 25 Sep — ring £20.00, the closed form said £15.71', () => {
        const s = scenario(900, 0, 300, '2026-09-25');
        expect(s.notice(false).outcome).toBe('accepted');
        expect(s.notice(false).newDailyAllowance).toBeCloseTo(15.71, 2);
        const n = s.notice(true);
        expect(n.outcome).toBe('accepted');
        expect(n.newDailyAllowance).toBeCloseTo(s.ring, 9);
        expect(n.vars.daily).toBe(money(s.ring));
        expect(n.appliedPerDay).toBeCloseTo(s.before.dailyAllowance - s.ring, 9);
    });

    it('a small budget: £100, high £100 goal due 1 Dec — ring £2.48, the closed form said £2.11', () => {
        const s = scenario(100, 0, 100, '2026-12-01');
        expect(s.notice(false).newDailyAllowance).toBeCloseTo(2.11, 2);
        expect(s.notice(true).newDailyAllowance).toBeCloseTo(s.ring, 9);
        expect(s.notice(true).newDailyAllowance).toBeCloseTo(2.48, 2);
    });

    it('every promised number equals the ring across a sweep of budgets, spends and goals', () => {
        for (const budget of [100, 900]) for (const spent of [0, 50, 90]) {
            for (const [target, date, pr] of [[9000, '2026-12-01', 'high'], [300, '2026-09-25', 'medium'], [2000, '2026-10-20', 'low']] as const) {
                if (spent > budget) continue;
                const s = scenario(budget, spent, target, date, pr);
                expect(s.notice(true).newDailyAllowance).toBeCloseTo(s.ring, 9);
            }
        }
    });

    it('the preview honours a shared goal\'s per-viewer priority pref (Map or Record)', () => {
        const s = scenario(900, 0, 300, '2026-09-25', 'low');
        const inputs = buildSafeToSpendInputs({
            profile: { monthly_budget: 900, monthly_income: 2000, currency_code: 'GBP', pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false, manual_wallet_balance: 5000, wallet_balance: 5000 } as any,
            transactions: [], subscriptions: [], bankAccounts: [],
        });
        const shared = { ...s.goal, is_shared: true };
        const pulse = (prefs: any) => ({ engine: { inputs: { ...inputs, goalPriorityPrefs: prefs }, now } });
        const high = previewDailyAllowanceWithGoal(pulse(new Map()), shared, 'high');
        const low = previewDailyAllowanceWithGoal(pulse(new Map()), shared, 'low');
        expect(previewDailyAllowanceWithGoal(pulse({}), shared, 'high')).toBeCloseTo(high, 9);
        expect(high).toBeLessThan(low); // high holds more than low
    });
});

describe('unknown allowance (no engine, no allowance) makes no false "new daily" promise', () => {
    it('null allowance → accepted with no new-daily footnote (Number(null) used to read as a known £0)', () => {
        const n = buildTargetReserveNotice({
            goal: { id: 'g', name: 'Trip', target_amount: 100, current_amount: 0, target_date: '2026-09-20', is_shared: false, created_at: now.toISOString() },
            priority: 'high', allowancePerDay: null, now, homeCurrency: 'GBP', formatMoney: money, formatDate: d => d,
        })!;
        expect(n.outcome).toBe('accepted');
        expect(n.footnoteKey).toBeNull();
    });
});

describe('goals/new wiring', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'goals', 'new.tsx'), 'utf8');
    it('re-runs the real engine with the new goal and hands the notice its before/after', () => {
        expect(src).toContain('previewDailyAllowanceWithGoal(budgetPulse, noticeGoal, priority)');
        expect(src).toContain('dailyAllowanceBefore: budgetPulse.engineDailyAllowance');
    });
    it('a Runway user (hero = the Runway figure) is promised no budget number', () => {
        expect(src).toContain("pulse && pulse.source === 'budget' ? pulse : null");
    });
});
