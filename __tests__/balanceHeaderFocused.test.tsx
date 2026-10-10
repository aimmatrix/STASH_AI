/**
 * Focused Home hero (spec docs/design/home-focused-build-spec-2026-10-08.md §1):
 * a slim top row, captions that never repeat the amount, ONE line under the ring,
 * a single wallet row, and a plain unavailable card. `focused` false = the hero as before.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { Text } from 'react-native';
import { BalanceHeader } from '../components/BalanceHeader';
import { SafeToSpendWhySheet } from '../components/SafeToSpendWhySheet';
import { buildWeeklyFigure, type WeeklySafeToSpend } from '../lib/weeklySafeToSpend';
import { buildSafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import { deriveSafeToSpend } from '../lib/safeToSpend';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

const hidden = { includeHiddenElements: true } as const;
const iso = (text: string) => text.replace(/(-?£[\d,]+(?:\.\d+)?)/g, '⁦$1⁩');

function week(): WeeklySafeToSpend {
    return buildWeeklyFigure({
        poolNow: 690, spreadDays: 21, elapsed: 3, todaySpending: 20, spentBeforeToday: 30,
        window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 17 }, ...{},
    });
}

const base = { safeToSpend: 12, walletBalance: 642.18, walletName: 'Monzo', currencyCode: 'GBP', dailyBudget: 30, onEditWallet: jest.fn() };

describe('focused hero', () => {
    it('weekly: Left this week / of £X (no /week) / one pill / one wallet row', () => {
        const onExplain = jest.fn();
        const ui = render(<BalanceHeader {...base} weekly={week()} focused loggingStreak={4} onExplainAllowance={onExplain} lockedInPots={150} totalDebt={20} />);
        expect(ui.getByText('Left this week', hidden)).toBeTruthy();
        expect(ui.getByText(iso('of £210.00'), hidden)).toBeTruthy();
        expect(ui.queryByText(iso('of £210.00/week'), hidden)).toBeNull();
        expect(ui.queryByText('Weekly Safe to Spend')).toBeNull();
        expect(ui.getByTestId('focused-hero-streak')).toBeTruthy();
        // Removed from the hero: debt, total, pots.
        expect(ui.queryByText('Tracked debt')).toBeNull();
        expect(ui.queryByText('Locked in Pots')).toBeNull();
        expect(ui.queryByText('Total, incl. savings & debt')).toBeNull();
        expect(ui.getByText('Monzo')).toBeTruthy();
        expect(ui.getByText('£642.18')).toBeTruthy();
        fireEvent.press(ui.getByTestId('weekly-daily-average'));
        expect(onExplain).toHaveBeenCalledTimes(1);
        fireEvent.press(ui.getByTestId('focused-hero-wallet'));
        expect(base.onEditWallet).toHaveBeenCalled();
    });

    it('hides the streak chip at zero', () => {
        const ui = render(<BalanceHeader {...base} weekly={week()} focused loggingStreak={0} />);
        expect(ui.queryByTestId('focused-hero-streak')).toBeNull();
    });

    it('daily plan: Today / a day until <date>, and the Improve-your-plan row stays the one line', () => {
        const ui = render(
            <BalanceHeader {...base} focused focusedUntil="2026-11-12" belowRing={<Text>Improve your plan</Text>} />,
        );
        expect(ui.getByText('Today', hidden)).toBeTruthy();
        expect(ui.getByText('a day until 12 November', hidden)).toBeTruthy();
        expect(ui.getByText('Improve your plan')).toBeTruthy();
        expect(ui.queryByText('Left today', hidden)).toBeNull();
    });

    it('no date: "a day"', () => {
        const ui = render(<BalanceHeader {...base} focused />);
        expect(ui.getByText('a day', hidden)).toBeTruthy();
    });

    it('runway: the one line is "Why this number" and it opens the runway sheet', () => {
        const onRunway = jest.fn();
        const ui = render(<BalanceHeader {...base} focused runwayActive focusedUntil="2027-01-12" onExplainRunway={onRunway} />);
        expect(ui.getByText('a day until 12 January', hidden)).toBeTruthy();
        fireEvent.press(ui.getByTestId('focused-hero-why'));
        expect(onRunway).toHaveBeenCalledTimes(1);
    });

    it('runway without a handler shows no dead line', () => {
        const ui = render(<BalanceHeader {...base} focused runwayActive />);
        expect(ui.queryByTestId('focused-hero-why')).toBeNull();
    });

    it('balance hidden: no amount in the caption', () => {
        const ui = render(<BalanceHeader {...base} weekly={week()} focused />);
        fireEvent.press(ui.getByLabelText('Hide balance'));
        expect(ui.queryByText(iso('of £210.00'), hidden)).toBeNull();
    });

    it('unavailable offline: grey card, never £0, Try again retries, the muted line is shown', () => {
        const onRetry = jest.fn();
        const ui = render(<BalanceHeader {...base} safeToSpend={0} allowanceUnavailable focused offline onRetry={onRetry} />);
        expect(ui.getByText("We couldn't work out your number")).toBeTruthy();
        expect(ui.getByText("You're offline. Your numbers come back when you reconnect.")).toBeTruthy();
        expect(ui.getByText('You can still add an expense. It saves now and syncs later.')).toBeTruthy();
        expect(ui.queryByText('£0.00')).toBeNull();
        fireEvent.press(ui.getByTestId('focused-hero-retry'));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('unavailable, not offline: says something went wrong', () => {
        const ui = render(<BalanceHeader {...base} allowanceUnavailable focused />);
        expect(ui.getByText('Something went wrong loading your numbers.')).toBeTruthy();
        expect(ui.queryByTestId('focused-hero-retry')).toBeNull();
    });

    it('focused false: the hero is unchanged', () => {
        const ui = render(<BalanceHeader {...base} weekly={week()} lockedInPots={150} />);
        expect(ui.getByText('Weekly Safe to Spend')).toBeTruthy();
        expect(ui.getByText(iso('of £210.00/week'), hidden)).toBeTruthy();
        expect(ui.getByText('Locked in Pots')).toBeTruthy();
        expect(ui.queryByTestId('focused-hero-wallet')).toBeNull();
    });
});

describe('focused why sheet', () => {
    const profile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false };
    const breakdown = buildSafeToSpendBreakdown(deriveSafeToSpend({
        profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: new Date(2026, 8, 10, 12),
    }));
    const props = { visible: true, onClose: jest.fn(), breakdown, currencyCode: 'GBP' };

    it('lists what left the hero when focused', () => {
        const ui = render(
            <SafeToSpendWhySheet {...props} focused heldForGoals={12} hint="Your pay usually lands on a Friday"
                upcomingBill={{ name: 'Netflix', dayLabel: 'Sunday', amount: 12.99 }} />,
        );
        expect(ui.getByText('Held for your goals')).toBeTruthy();
        expect(ui.getByText('until payday')).toBeTruthy();
        expect(ui.getByTestId('sts-why-held').props.children).toBe(iso('£12.00'));
        expect(ui.getByText(iso('Upcoming · Netflix on Sunday').replace('Netflix', '⁨Netflix⁩'))).toBeTruthy();
        expect(ui.getByTestId('sts-why-upcoming')).toBeTruthy();
        expect(ui.getByText('Your pay usually lands on a Friday')).toBeTruthy();
        expect(ui.getByTestId('sts-why-atlas')).toBeTruthy();
    });

    it('adds nothing when not focused', () => {
        const ui = render(<SafeToSpendWhySheet {...props} heldForGoals={12} hint="x" upcomingBill={{ name: 'Netflix', dayLabel: 'Sunday', amount: 12.99 }} />);
        expect(ui.queryByTestId('sts-why-held')).toBeNull();
        expect(ui.queryByTestId('sts-why-upcoming')).toBeNull();
        expect(ui.queryByTestId('sts-why-hint')).toBeNull();
    });
});
