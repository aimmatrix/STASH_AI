/**
 * Audit 2026-09-29 — the hero's goal footnote must quote the SAME figure the
 * "why this number" sheet shows (P1), and an old-shape cached snapshot must not
 * print a per-day figure as a cycle total (item 9).
 *
 * Repro (P1): budget £900, cash £100, one HIGH goal. The engine is CASH-limited,
 * so the pool is reduced by `cashGoalHold` (the sheet row said −£50.00) while the
 * footnote used `goalReserve.appliedTotal` (the BUDGET hold, £300): "Holding
 * £300.00 for Trip until payday" above a £50.00 sheet row.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import { act, render } from '@testing-library/react-native';
import { BalanceHeader } from '../components/BalanceHeader';
import { deriveSafeToSpend } from '../lib/safeToSpend';
import { buildSafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import { goalHoldToday, resolveGoalHoldTotal } from '../lib/heroGoalHold';
import type { ReservableGoal } from '../lib/goalReserve';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

const profile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false };
const now = new Date(2026, 8, 1, 12, 0, 0);
// £3,650 over 365 days → £10/day unweighted; HIGH → X = £300 over the 30-day cycle.
const trip: ReservableGoal = {
    id: 'g1', name: 'Trip', target_amount: 3650, current_amount: 0, target_date: '2027-09-01',
    priority: 'high', is_shared: false, created_at: new Date(2026, 7, 1).toISOString(),
};
const derive = (over: Record<string, unknown> = {}) => deriveSafeToSpend({
    profile, transactions: [], totalLocked: 0, walletBalance: 100, homeCurrency: 'GBP', now,
    liquidCash: 100, goals: [trip], ...over,
} as never);

const base = { safeToSpend: 5, walletBalance: 100, currencyCode: 'GBP', dailyBudget: 10, onEditWallet: jest.fn() };
const iso = (text: string) => text.replace(/(-?£[\d,]+(?:\.\d+)?)/g, '⁦$1⁩');

describe('resolveGoalHoldTotal reads the sheet\'s own goals row', () => {
    it('cash-limited: the footnote total is the CASH hold, equal to the sheet row (never the budget appliedTotal)', () => {
        const sts = derive();
        expect(sts.limitingConstraint).toBe('cash');
        // The two holds genuinely differ here — that is the bug's precondition.
        expect(sts.goalReserve.appliedTotal).toBeCloseTo(300, 6);
        expect(sts.cashGoalHold).toBeLessThan(300);

        const breakdown = buildSafeToSpendBreakdown(sts);
        const row = breakdown.rows.find(r => r.key === 'goals')!;
        const total = resolveGoalHoldTotal({ breakdown, goalReserve: sts.goalReserve, isStretchMode: sts.isStretchMode });
        expect(total).toBeCloseTo(-row.amount, 9);
        expect(total).toBeCloseTo(sts.cashGoalHold, 9);
    });

    it('budget-limited: the footnote total is the budget hold (appliedTotal), as before', () => {
        const sts = derive({ liquidCash: 100000, walletBalance: 100000 });
        expect(sts.limitingConstraint).toBe('budget');
        const breakdown = buildSafeToSpendBreakdown(sts);
        expect(resolveGoalHoldTotal({ breakdown, goalReserve: sts.goalReserve })).toBeCloseTo(300, 6);
    });

    it('no goal row in the sheet → nothing held → 0 (footnote hides)', () => {
        const sts = derive({ goals: [] });
        expect(resolveGoalHoldTotal({ breakdown: buildSafeToSpendBreakdown(sts), goalReserve: sts.goalReserve })).toBe(0);
    });

    it('the rendered hero says the cash figure, not the budget one', () => {
        const sts = derive();
        const total = resolveGoalHoldTotal({ breakdown: buildSafeToSpendBreakdown(sts), goalReserve: sts.goalReserve })!;
        const ui = render(<BalanceHeader {...base} goalReserveLines={sts.goalReserve.lines} goalHoldTotal={total} />);
        const money = `£${total.toFixed(2)}`;
        expect(ui.getByLabelText(`Holding ${money} for Trip until payday`)).toBeTruthy();
        expect(ui.queryByLabelText('Holding £300.00 for Trip until payday')).toBeNull();
    });
});

describe('old-shape snapshots never show a per-day figure as a cycle total (item 9)', () => {
    const lines = [{ goalId: 'g1', name: 'Trip', priority: 'high' as const, daysLeft: 300, remaining: 3650, requiredPerDay: 10, weight: 1, reservedPerDay: 10 }];

    it('no breakdown and no appliedTotal → null, not the lines\' per-day sum', () => {
        expect(resolveGoalHoldTotal({ goalReserve: { appliedTotal: undefined } })).toBeNull();
        expect(resolveGoalHoldTotal({ goalReserve: null })).toBeNull();
    });

    it('stretch mode has no payday to hold "until": null', () => {
        expect(resolveGoalHoldTotal({ isStretchMode: true, goalReserve: { appliedTotal: 40 } })).toBeNull();
        const stretch = derive({ profile: { monthly_income: 0, monthly_budget: 0 }, liquidCash: 900 });
        if (stretch.isStretchMode) {
            expect(resolveGoalHoldTotal({ breakdown: buildSafeToSpendBreakdown(stretch), goalReserve: stretch.goalReserve })).toBeNull();
        }
    });

    it('BalanceHeader hides the footnote when it has lines but no total (it used to sum per-day figures)', () => {
        const ui = render(<BalanceHeader {...base} goalReserveLines={lines} goalHoldTotal={null} />);
        expect(ui.queryByLabelText(/Holding .* until payday/)).toBeNull();
        const ui2 = render(<BalanceHeader {...base} goalReserveLines={lines} />);
        expect(ui2.queryByLabelText(/Holding .* until payday/)).toBeNull();
    });

    it('a positive total still renders', () => {
        const ui = render(<BalanceHeader {...base} goalReserveLines={lines} goalHoldTotal={300} />);
        expect(ui.getByLabelText(iso('Holding £300.00 for Trip until payday').replace(/[⁦⁩]/g, ''))).toBeTruthy();
    });
});

describe('goalHoldToday — what TODAY loses, not the stable pace', () => {
    it('prefers the engine field, else allowanceBeforeGoalHold − dailyAllowance (floored at 0)', () => {
        expect(goalHoldToday({ dailyAllowance: 10, allowanceBeforeGoalHold: 25, goalHoldToday: 7 })).toBe(7);
        expect(goalHoldToday({ dailyAllowance: 10, allowanceBeforeGoalHold: 25 })).toBe(15);
        expect(goalHoldToday({ dailyAllowance: 30, allowanceBeforeGoalHold: 25 })).toBe(0);
        expect(goalHoldToday({ dailyAllowance: NaN, allowanceBeforeGoalHold: 25 })).toBe(0);
    });

    it('equals the real engine\'s gap on the repro', () => {
        const sts = derive();
        expect(goalHoldToday(sts)).toBeCloseTo(sts.allowanceBeforeGoalHold - sts.dailyAllowance, 9);
        // …which is NOT the stable pace (appliedTotal ÷ cycle days = £10/day).
        expect(sts.goalReservePerDay).toBeCloseTo(10, 6);
    });
});

describe('wiring', () => {
    const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
    it('the dashboard passes the resolved total, not goalReserve.appliedTotal', () => {
        const src = read('app', '(tabs)', 'index.tsx');
        expect(src).toContain('resolveGoalHoldTotal({');
        expect(src).not.toContain('goalHoldTotal={data.goalReserve?.appliedTotal');
    });
    it('the Money Profile loader reads what today loses via goalHoldToday, keeping goalReservePerDay as the stable pace', () => {
        const src = read('lib', 'moneyFormPulseLoader.ts');
        expect(src).toContain('goalHoldToday(result)');
        expect(src).toMatch(/goalReservePerDay:\s*result\.goalReservePerDay/);
        expect(src).not.toMatch(/appliedTotal \?\? 0\) \/ Math\.max/);
    });
});
