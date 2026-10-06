/**
 * Audit B6/B7/B12 (2026-09-29) — the hero's zero states, the "why this number"
 * affordance and the like-for-like trend arrow. A bare £0.00 used to appear for
 * three different reasons; now each gets ONE short line and at most ONE tap.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { BalanceHeader } from '../components/BalanceHeader';
import { SafeToSpendWhySheet } from '../components/SafeToSpendWhySheet';
import { buildSafeToSpendBreakdown, heroZeroState, type HeroZeroState } from '../lib/safeToSpendBreakdown';
import { deriveSafeToSpend } from '../lib/safeToSpend';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
// The why sheet opens Atlas (router) and logs the tap (analytics): neither loads natively here.
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

/** Amounts embedded in prose carry LRI/PDI bidi isolates (Arabic currency gotcha). */
const iso = (text: string) => text.replace(/(-?£[\d,]+(?:\.\d+)?)/g, '\u2066$1\u2069');

const base = { safeToSpend: 0, walletBalance: 200, currencyCode: 'GBP', dailyBudget: 0, onEditWallet: jest.fn() };
const zero = (z: HeroZeroState) => ({ ...base, zeroState: z });

describe('zero states — one reason, at most one next step', () => {
    it('no budget → says so and opens the budget flow', () => {
        const onSetBudget = jest.fn();
        const ui = render(<BalanceHeader {...zero({ kind: 'set_budget' })} onSetBudget={onSetBudget} />);
        fireEvent.press(ui.getByText('Set a monthly budget to see your daily amount'));
        expect(onSetBudget).toHaveBeenCalledTimes(1);
    });

    it('budget used up → days to payday; a tap explains why', () => {
        const onExplain = jest.fn();
        const ui = render(<BalanceHeader {...zero({ kind: 'budget_used_up', daysLeft: 12, heldByBillsAndGoals: false })} onExplainAllowance={onExplain} />);
        fireEvent.press(ui.getByText('Budget used up until payday in 12 days'));
        expect(onExplain).toHaveBeenCalledTimes(1);
    });

    it('bills bigger than the budget → its own line, same single tap to the breakdown', () => {
        const onExplain = jest.fn();
        const ui = render(<BalanceHeader {...zero({ kind: 'bills_over_budget' })} onExplainAllowance={onExplain} />);
        fireEvent.press(ui.getByText('Your bills are more than your budget this cycle'));
        expect(onExplain).toHaveBeenCalledTimes(1);
        // Not the generic "budget used up" line.
        expect(ui.queryByText(/Budget used up/)).toBeNull();
    });

    it('the last day before payday says "tomorrow", not "in 1 days"', () => {
        const ui = render(<BalanceHeader {...zero({ kind: 'budget_used_up', daysLeft: 1, heldByBillsAndGoals: false })} />);
        expect(ui.getByText('Budget used up until payday tomorrow')).toBeTruthy();
    });

    it('bills and goals holding the rest is its own line', () => {
        const ui = render(<BalanceHeader {...zero({ kind: 'budget_used_up', daysLeft: 9, heldByBillsAndGoals: true })} />);
        expect(ui.getByText('Bills and goals are holding the rest until payday in 9 days')).toBeTruthy();
    });

    it('cash covering bills → calm line, no verdict colour on the amount', () => {
        const ui = render(<BalanceHeader {...zero({ kind: 'covering_bills' })} onExplainAllowance={jest.fn()} />);
        expect(ui.getByText('Your balance is covering upcoming bills')).toBeTruthy();
        // Neutral grey, not the amber/red warning ramp.
        const amount = ui.getAllByText('£0.00')[0];
        const flat = JSON.stringify(amount.props.style);
        expect(flat).toContain('#9CA3AF');
        expect(flat).not.toContain('#EF4444');
    });

    it('cash SHORT of the bills names the gap instead of claiming to cover them (same single tap)', () => {
        const onExplain = jest.fn();
        const ui = render(<BalanceHeader {...zero({ kind: 'covering_bills', shortfall: 35.5 })} onExplainAllowance={onExplain} />);
        expect(ui.getByText(iso('Your balance is £35.50 short of upcoming bills'))).toBeTruthy();
        expect(ui.queryByText('Your balance is covering upcoming bills')).toBeNull();
        fireEvent.press(ui.getByText(iso('Your balance is £35.50 short of upcoming bills')));
        expect(onExplain).toHaveBeenCalledTimes(1);
        // A zero (or absent) shortfall keeps the calm covering line.
        const ok = render(<BalanceHeader {...zero({ kind: 'covering_bills', shortfall: 0 })} />);
        expect(ok.getByText('Your balance is covering upcoming bills')).toBeTruthy();
    });

    it('the engine emits the shortfall: £30 cash vs £65 bills → £35', () => {
        const r = deriveSafeToSpend({
            profile: { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false },
            transactions: [], totalLocked: 0, walletBalance: 30, liquidCash: 30, homeCurrency: 'GBP',
            now: new Date(2026, 8, 10, 12),
            subscriptions: [{ merchant: 'Rent-a-thing', amount: 65, cycle: 'monthly', billing_day: 20, next_billing_date: '2026-09-20', is_active: true }],
        });
        expect(r.limitingConstraint).toBe('cash');
        expect(heroZeroState(r)).toEqual({ kind: 'covering_bills', shortfall: 35 });
    });

    it('empty wallet → update the balance', () => {
        const onEditWallet = jest.fn();
        const ui = render(<BalanceHeader {...zero({ kind: 'no_cash' })} onEditWallet={onEditWallet} />);
        fireEvent.press(ui.getByText('No cash left to spend. Update your balance'));
        expect(onEditWallet).toHaveBeenCalledTimes(1);
    });

    it('a reason with nothing to open is plain text, not a button', () => {
        const ui = render(<BalanceHeader {...zero({ kind: 'covering_bills' })} />);
        expect(ui.getByText('Your balance is covering upcoming bills')).toBeTruthy();
        expect(ui.queryByTestId('sts-zero-reason')).not.toBeNull();
        // testID sits on the Text itself when there is no handler.
        expect(ui.getByTestId('sts-zero-reason').props.onPress).toBeUndefined();
    });

    it('stays out of the way: a positive figure, hidden balance, or unavailable allowance show no reason', () => {
        const positive = render(<BalanceHeader {...base} safeToSpend={12} dailyBudget={20} zeroState={{ kind: 'set_budget' }} />);
        expect(positive.queryByText('Set a monthly budget to see your daily amount')).toBeNull();
        const unavailable = render(<BalanceHeader {...zero({ kind: 'set_budget' })} allowanceUnavailable />);
        expect(unavailable.queryByText('Set a monthly budget to see your daily amount')).toBeNull();
        expect(unavailable.getByText('Allowance unavailable')).toBeTruthy();
        expect(unavailable.getByText('Pull down to retry')).toBeTruthy();
    });

    it('spent out with allowance left keeps the "From tomorrow" note', () => {
        const ui = render(<BalanceHeader {...base} dailyBudget={20} projectedTomorrowAllowance={22.5} payCycleDaysRemaining={10} />);
        expect(ui.getByText(iso('From tomorrow: £22.50/day for the next 9 days'))).toBeTruthy();
    });
});

describe('the "of £X/day" caption is the way into "why this number"', () => {
    it('looks and acts tappable when a breakdown exists', () => {
        const onExplain = jest.fn();
        const ui = render(<BalanceHeader {...base} safeToSpend={12} dailyBudget={20} onExplainAllowance={onExplain} />);
        const caption = ui.getByTestId('sts-why-caption');
        expect(caption.props.accessibilityRole).toBe('button');
        expect(ui.getByText(iso('of £20.00/day'))).toBeTruthy();
        fireEvent.press(caption);
        expect(onExplain).toHaveBeenCalledTimes(1);
    });

    it('is plain text under a runway hero (no handler), and still one translatable string', () => {
        const ui = render(<BalanceHeader {...base} safeToSpend={12} dailyBudget={20} />);
        expect(ui.queryByTestId('sts-why-caption')).toBeNull();
        // Hidden from VoiceOver (the amount already speaks it), so look past the a11y filter.
        expect(ui.getByText(iso('of £20.00/day'), { includeHiddenElements: true })).toBeTruthy();
    });
});

describe('trend arrow', () => {
    // lucide icons are mocked to a named component; find them by displayName-free props instead.
    const arrowColors = (ui: ReturnType<typeof render>) =>
        ui.UNSAFE_root.findAll((n: { props: { strokeWidth?: number; color?: string } }) => n.props.strokeWidth === 3 && typeof n.props.color === 'string')
            .map((n: { props: { color?: string } }) => n.props.color);

    it('compares today\'s allowance with yesterday\'s, not what is left today', () => {
        const down = render(<BalanceHeader {...base} safeToSpend={2} dailyBudget={18} yesterdayAllowance={20} />);
        expect(arrowColors(down)).toContain('#EF4444');
        const up = render(<BalanceHeader {...base} safeToSpend={2} dailyBudget={22} yesterdayAllowance={20} />);
        expect(arrowColors(up)).toContain('#10B981');
        // Spent most of today but the allowance is unchanged → grey, never red.
        const flat = render(<BalanceHeader {...base} safeToSpend={1} dailyBudget={20} yesterdayAllowance={20} />);
        expect([...new Set(arrowColors(flat))]).toEqual(['#888888']);
    });

    it('no arrow without a like-for-like yesterday, or for two zeros', () => {
        expect(arrowColors(render(<BalanceHeader {...base} safeToSpend={5} dailyBudget={20} />))).toEqual([]);
        expect(arrowColors(render(<BalanceHeader {...base} dailyBudget={0} yesterdayAllowance={0} />))).toEqual([]);
    });
});

describe('goal-hold footnote states what is exactly true', () => {
    const lines = [{ goalId: 'g', name: 'Holiday', priority: 'high' as const, daysLeft: 200, remaining: 900, requiredPerDay: 4.5, weight: 1, reservedPerDay: 10, holdTotal: 300 }];
    it('"Holding £X for {goal} until payday" — the cycle hold, not a per-day figure', () => {
        const ui = render(<BalanceHeader {...base} safeToSpend={10} dailyBudget={20} goalReserveLines={lines} goalHoldTotal={300} />);
        expect(ui.getByLabelText('Holding £300.00 for Holiday until payday')).toBeTruthy();
    });
    it('plural wording for several goals', () => {
        const two = [...lines, { ...lines[0], goalId: 'h', name: 'Bike' }];
        const ui = render(<BalanceHeader {...base} safeToSpend={10} dailyBudget={20} goalReserveLines={two} goalHoldTotal={250} />);
        expect(ui.getByLabelText('Holding £250.00 for your goals until payday')).toBeTruthy();
    });
});

describe('SafeToSpendWhySheet', () => {
    const profile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false };
    const result = deriveSafeToSpend({
        // Logged every day 1–9 Sep (8 × £16 + £22 = £150): no unlogged day.
        profile, transactions: [16, 16, 16, 16, 16, 16, 16, 16, 22].map((a, i) => (
            { amount: -a, category: 'Food', created_at: new Date(2026, 8, 1 + i, 12) })),
        totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: new Date(2026, 8, 10, 12),
        subscriptions: [{ merchant: 'Netflix', amount: 60, cycle: 'monthly', billing_day: 20, next_billing_date: '2026-09-20' }],
        goals: [{ id: 'g1', name: 'Trip', target_amount: 3650, current_amount: 0, target_date: '2027-09-01', priority: 'high', is_shared: false }],
    });

    it('shows every line that adds up to the daily amount, and tomorrow', () => {
        const b = buildSafeToSpendBreakdown(result);
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" />);
        expect(ui.getByText('Why this number')).toBeTruthy();
        expect(ui.getByText('Budget left this cycle')).toBeTruthy();
        expect(ui.getByText(iso('£750.00'))).toBeTruthy();                 // 900 − 150
        expect(ui.getByText('Upcoming bills')).toBeTruthy();
        expect(ui.getByText(iso('-£60.00'))).toBeTruthy();
        expect(ui.getByText(/^Held for .*Trip/)).toBeTruthy();
        expect(ui.getByText(iso('-£300.00'))).toBeTruthy();
        expect(ui.getByText('Available to spread')).toBeTruthy();
        expect(ui.getByText(iso('£390.00'))).toBeTruthy();                 // 750 − 60 − 300
        expect(ui.getByText(`÷ ${b.days} days`)).toBeTruthy();
        expect(ui.getByText('Your daily amount')).toBeTruthy();
        expect(ui.getByText(/^From tomorrow: /)).toBeTruthy();
    });

    it('a user who started logging part-way sees ONE extra line for the days before, and the lines still add up', () => {
        // First logged spend on 4 Sep, then every day: 3 lead-in days at the steady
        // pace (900 − 60 − 300) ÷ 30 = £18/day → £54 assumed.
        const mid = deriveSafeToSpend({
            profile, transactions: Array.from({ length: 6 }, (_, i) => (
                { amount: -25, category: 'Food', created_at: new Date(2026, 8, 4 + i, 12) })),
            totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: new Date(2026, 8, 10, 12),
            subscriptions: [{ merchant: 'Netflix', amount: 60, cycle: 'monthly', billing_day: 20, next_billing_date: '2026-09-20' }],
            goals: [{ id: 'g1', name: 'Trip', target_amount: 3650, current_amount: 0, target_date: '2027-09-01', priority: 'high', is_shared: false }],
        });
        expect(mid.assumedUnloggedSpend).toBeCloseTo(54, 8);
        const b = buildSafeToSpendBreakdown(mid);
        expect(b.rows.map(r => r.key)).toEqual(['budgetLeft', 'assumed', 'bills', 'goals']);
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" />);
        expect(ui.getAllByText("Days you didn't log are counted at your usual pace")).toHaveLength(1);
        expect(ui.getByText(iso('-£54.00'))).toBeTruthy();
        expect(ui.getByText(iso('£336.00'))).toBeTruthy();                 // 750 − 54 − 60 − 300
        // The plain user (logged every day) has no such line.
        expect(buildSafeToSpendBreakdown(result).rows.map(r => r.key)).not.toContain('assumed');
    });

    it('names the cash limit when the cash cap binds', () => {
        const cash = deriveSafeToSpend({ profile, transactions: [], totalLocked: 0, walletBalance: 100, homeCurrency: 'GBP', now: new Date(2026, 8, 10, 12), liquidCash: 100 });
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={buildSafeToSpendBreakdown(cash)} currencyCode="GBP" />);
        expect(ui.getByText('Limited by the cash in your accounts')).toBeTruthy();
        expect(ui.getByText('Cash in your accounts')).toBeTruthy();
        expect(ui.queryByText('Budget left this cycle')).toBeNull();
    });

    it('closes from its one button and renders nothing when closed', () => {
        const onClose = jest.fn();
        const b = buildSafeToSpendBreakdown(result);
        const open = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={b} currencyCode="GBP" />);
        fireEvent.press(open.getByTestId('sts-why-close'));
        expect(onClose).toHaveBeenCalledTimes(1);
        const closed = render(<SafeToSpendWhySheet visible={false} onClose={onClose} breakdown={b} currencyCode="GBP" />);
        expect(closed.queryByText('Why this number')).toBeNull();
    });
});
