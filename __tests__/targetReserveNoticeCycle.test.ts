/**
 * Audit A2 follow-up (2026-09-29): the create-target notice must quote the hold
 * the way the dashboard now applies it — a whole-cycle hold out of the pool, so
 * what it takes off TODAY's figure is hold ÷ days remaining — and must judge the
 * target against the allowance with NO goal held (allowanceBeforeGoalHold), not
 * `dailyAllowance + goalReservePerDay`.
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

import { buildTargetReserveNotice } from '../lib/targetReserveNotice';
import { deriveSafeToSpend } from '../lib/safeToSpend';
import type { ReservableGoal } from '../lib/goalReserve';

const profile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false };
const now = new Date(2026, 8, 10, 12, 0, 0);
const money = (n: number) => `£${n.toFixed(2)}`;
const cycle = { cycleStart: new Date(2026, 8, 1), nextPayday: new Date(2026, 9, 1), daysRemaining: 21 };

const goal = (over: Partial<ReservableGoal> = {}): ReservableGoal => ({
    id: 'new', name: 'Bike', target_amount: 100, current_amount: 0, target_date: '2026-09-20',
    is_shared: false, created_at: now.toISOString(), ...over,
});

describe('buildTargetReserveNotice in budget mode', () => {
    it('a target due inside this cycle holds its whole remaining amount, spread over the days left', () => {
        const notice = buildTargetReserveNotice({
            goal: goal(), priority: 'high', allowancePerDay: 30, existingReservePerDay: 0,
            cycle, now, homeCurrency: 'GBP', formatMoney: money, formatDate: d => d,
        })!;
        expect(notice).not.toBeNull();
        // £100 held out of the pool, spread over the 21 days left = £4.76/day off today's figure
        // (the legacy line said £10/day: £100 over the 10 days to the deadline).
        expect(notice.appliedPerDay).toBeCloseTo(100 / 21, 6);
        expect(notice.vars.amount).toBe(money(100 / 21));
        expect(notice.newDailyAllowance).toBeCloseTo(30 - 100 / 21, 6);
    });

    it('with the engine\'s own before/after, the promised daily number IS the post-creation headline', () => {
        // The closed form (no `engine`) cannot see the engine's pace rules and
        // drifts from the ring; the create flow therefore passes the real engine's
        // before/after (moneyFormPulseLoader.previewDailyAllowanceWithGoal) — see
        // targetReserveNoticeEngine.test.ts for the repros.
        const before = deriveSafeToSpend({ profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now });
        const created = goal({ id: 'g-new' });
        const after = deriveSafeToSpend({ profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now, goals: [created] });
        const notice = buildTargetReserveNotice({
            goal: created, priority: 'medium', allowancePerDay: before.allowanceBeforeGoalHold, existingReservePerDay: 0,
            cycle, now, homeCurrency: 'GBP', formatMoney: money, formatDate: d => d,
            engine: { dailyAllowanceBefore: before.dailyAllowance, dailyAllowanceAfter: after.dailyAllowance },
        })!;
        expect(notice.newDailyAllowance).toBeCloseTo(after.dailyAllowance, 6);
        expect(notice.appliedPerDay).toBeCloseTo(before.dailyAllowance - after.dailyAllowance, 6);
        expect(notice.vars.daily).toBe(money(after.dailyAllowance));
    });

    it('other targets\' holds come off the day before this one is judged, and the new daily number', () => {
        const existing = 5; // £/day other targets already take off today's figure
        const notice = buildTargetReserveNotice({
            goal: goal({ target_date: '2027-09-01', target_amount: 3650 }), priority: 'high',
            allowancePerDay: 40, existingReservePerDay: existing,
            cycle, now, homeCurrency: 'GBP', formatMoney: money, formatDate: d => d,
        })!;
        // Far goal: hold ÷ days remaining ≈ remaining ÷ days-to-deadline (£3,650 ÷ 356 ≈ £10.25).
        expect(notice.appliedPerDay).toBeCloseTo(3650 / 356, 4);
        expect(notice.newDailyAllowance).toBeCloseTo(40 - existing - 3650 / 356, 4);
    });

    it('an ask bigger than half the pre-hold day is flagged with the spare figure', () => {
        const notice = buildTargetReserveNotice({
            goal: goal({ target_amount: 900, target_date: '2026-09-12' }), priority: 'high',
            allowancePerDay: 20, existingReservePerDay: 0,
            cycle, now, homeCurrency: 'GBP', formatMoney: money, formatDate: d => d,
        })!;
        expect(notice.outcome).toBe('unreachable');
        expect(notice.reachability.sparePerDay).toBeCloseTo(10, 6);
    });

    it('without a cycle (stretch mode) it keeps the legacy per-day line', () => {
        const notice = buildTargetReserveNotice({
            goal: goal(), priority: 'high', allowancePerDay: 30, cycle: null,
            now, homeCurrency: 'GBP', formatMoney: money, formatDate: d => d,
        })!;
        expect(notice.appliedPerDay).toBeCloseTo(100 / 10, 6);
    });
});

describe('goals/new wiring', () => {
    it('adds back allowanceBeforeGoalHold, never dailyAllowance + goalReservePerDay', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'app', '(tabs)', 'goals', 'new.tsx'), 'utf8') as string;
        expect(src).toContain('budgetPulse.allowanceBeforeGoalHold');
        expect(src).not.toMatch(/dailyAllowance\s*\+\s*pulse\.goalReservePerDay/);
        expect(src).toContain("emitDashboardInvalidate('goal-created')");
    });
});
