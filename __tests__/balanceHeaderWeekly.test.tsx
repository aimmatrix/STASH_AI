/**
 * 2026-10-06 — the home hero headlines the WEEK. One big number (left this week,
 * signed), one quiet daily-average line under the ring, nothing else added.
 *
 * Pins: the three states (on track / tight / over), the daily-average pill and its
 * single tap to the "why this number" sheet, balance hiding, the zero state keeping
 * its reasons, and that without a weekly figure (runway, weekly plan, an old cached
 * snapshot) the hero is the daily one it always was.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { BalanceHeader, totalTextColor } from '../components/BalanceHeader';
import { buildWeeklyFigure, type WeeklySafeToSpend } from '../lib/weeklySafeToSpend';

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

/** The ring's captions are hidden from VoiceOver (the amount's own label speaks them), so look past that. */
const hidden = { includeHiddenElements: true } as const;

/** Amounts embedded in prose carry LRI/PDI bidi isolates (Arabic currency gotcha). */
const iso = (text: string) => text.replace(/(-?£[\d,]+(?:\.\d+)?)/g, '⁦$1⁩');

/** Thursday of a full week: Mon–Wed gone, Thu–Sun left, £30 a day → a £210 week. */
function week(todaySpending: number, spentBefore = 30, over: Partial<Parameters<typeof buildWeeklyFigure>[0]> = {}): WeeklySafeToSpend {
    return buildWeeklyFigure({
        poolNow: 690, spreadDays: 21, elapsed: 3, todaySpending, spentBeforeToday: spentBefore,
        window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 17 }, ...over,
    });
}

const base = { safeToSpend: 12, walletBalance: 1240.1, currencyCode: 'GBP', dailyBudget: 30, onEditWallet: jest.fn() };

describe('weekly hero', () => {
    it('on track: left this week, of the week total, and the daily average underneath', () => {
        const ui = render(<BalanceHeader {...base} weekly={week(20)} />);
        expect(ui.getByText('Weekly Safe to Spend')).toBeTruthy();
        expect(ui.getByText('Left this week', hidden)).toBeTruthy();
        expect(ui.getByText('£160.00')).toBeTruthy();
        expect(ui.getByText(iso('of £210.00/week'), hidden)).toBeTruthy();
        // 160 ÷ 4 days left = £40 a day, until Sunday.
        const pill = ui.getByTestId('weekly-daily-average');
        expect(pill.props.accessibilityLabel).toBe('About £40.00 a day until Sunday');
        // The daily headline is gone.
        expect(ui.queryByText('Daily Safe to Spend')).toBeNull();
        expect(ui.queryByText(/of £30.00\/day/, hidden)).toBeNull();
    });

    it('tight: amber under 40% of what an even week would have left now (audit 2026-10-28)', () => {
        // Thursday, 4 of 7 days left: an even week has £120 of its £210 left.
        const w = week(140); // 210 − 30 − 140 = £40 left → 33% of pace
        expect(w.left).toBeCloseTo(40);
        const ui = render(<BalanceHeader {...base} weekly={w} />);
        expect(JSON.stringify(ui.getByText('£40.00').props.style)).toContain('#FBBF24');
        expect(totalTextColor(40, 120)).toBe('#FBBF24');
    });

    it('on pace late in the week stays calm: Saturday with two days\' share left is not amber', () => {
        // Saturday of a £210 week, £150 spent Mon–Fri, nothing yet today: £60 left = 2 × £30.
        const w = buildWeeklyFigure({
            poolNow: 600, spreadDays: 20, elapsed: 5, todaySpending: 0, spentBeforeToday: 150,
            window: { daysLeft: 2, endsAtPayday: false, cycleDaysAfter: 18 },
        });
        expect(w.total).toBeCloseTo(210);
        expect(w.left).toBeCloseTo(60); // 29% of the week: the old rule read this amber
        const ui = render(<BalanceHeader {...base} weekly={w} />);
        const flat = JSON.stringify(ui.getByText('£60.00').props.style);
        expect(flat).not.toContain('#FBBF24');
        expect(flat).not.toContain('#EF4444');
    });

    it('a figure cached before weekDays existed keeps the whole-week colour rule', () => {
        const { weekDays: _dropped, ...old } = week(110); // £70 of £210
        const ui = render(<BalanceHeader {...base} weekly={old as WeeklySafeToSpend} />);
        expect(JSON.stringify(ui.getByText('£70.00').props.style)).toContain('#FBBF24');
    });

    it('Monday: the line says how last week ended, and still opens "Why this number"', () => {
        const monday = buildWeeklyFigure({
            poolNow: 630, spreadDays: 21, elapsed: 0, todaySpending: 0, spentBeforeToday: 0,
            window: { daysLeft: 7, endsAtPayday: false, cycleDaysAfter: 14 },
        });
        const onExplain = jest.fn();
        const kept = render(<BalanceHeader {...base} weekly={monday} lastWeek={{ status: 'kept', amount: 18 }} onExplainAllowance={onExplain} />);
        const pill = kept.getByTestId('weekly-daily-average');
        expect(pill.props.accessibilityLabel).toBe('You kept £18.00 last week');
        fireEvent.press(pill);
        expect(onExplain).toHaveBeenCalled();
        kept.unmount();
        const over = render(<BalanceHeader {...base} weekly={monday} lastWeek={{ status: 'over', amount: 12.5 }} />);
        expect(over.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('Last week went £12.50 over');
    });

    it('a Monday line carried into a later day of the week is not shown', () => {
        // Thursday's week (3 days gone) with a stale lastWeek from Monday.
        const ui = render(<BalanceHeader {...base} weekly={week(20)} lastWeek={{ status: 'kept', amount: 18 }} />);
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('About £40.00 a day until Sunday');
    });

    it('Monday but already over this week: the over line wins', () => {
        const ui = render(<BalanceHeader {...base} safeToSpend={0} weekly={week(250)} lastWeek={{ status: 'kept', amount: 18 }} />);
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toMatch(/^Next week starts at/);
    });

    it('over: negative amount in red, "Over this week", and what next week starts at', () => {
        const w = week(250); // −£70, next week from the £440 of pool left
        const ui = render(<BalanceHeader {...base} safeToSpend={0} weekly={w} />);
        expect(ui.getByText('Over this week', hidden)).toBeTruthy();
        const amount = ui.getByText(/^[-−]£70\.00$/);
        expect(JSON.stringify(amount.props.style)).toContain('#EF4444');
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel)
            .toBe(`Next week starts at £${(((440 / 17) * 7)).toFixed(2)}`);
        // The daily "From tomorrow" note belongs to the daily hero only.
        expect(ui.queryByText(/From tomorrow/)).toBeNull();
    });

    it('nothing left but not over: says when the next week comes', () => {
        const ui = render(<BalanceHeader {...base} safeToSpend={0} weekly={week(180)} />);
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('Nothing left until Monday');
    });

    it('the last day of the week says so instead of "£X a day until Sunday"', () => {
        const w = week(0, 30, { window: { daysLeft: 1, endsAtPayday: false, cycleDaysAfter: 17 } });
        const ui = render(<BalanceHeader {...base} weekly={w} />);
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('Last day of this week');
    });

    it('a week cut short by payday says "until payday"', () => {
        const w = week(0, 30, { window: { daysLeft: 2, endsAtPayday: true, cycleDaysAfter: 0 } });
        const ui = render(<BalanceHeader {...base} weekly={w} />);
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toMatch(/a day until payday$/);
    });

    it('the daily-average line is the one tap: it opens the "why this number" sheet', () => {
        const onExplain = jest.fn();
        const ui = render(<BalanceHeader {...base} weekly={week(20)} onExplainAllowance={onExplain} />);
        fireEvent.press(ui.getByTestId('weekly-daily-average'));
        expect(onExplain).toHaveBeenCalledTimes(1);
        // The week caption is plain text: only one thing on the ring explains the number.
        expect(ui.queryByTestId('sts-why-caption')).toBeNull();
        // Without a handler (a runway hero never has one) it is not a button.
        const quiet = render(<BalanceHeader {...base} weekly={week(20)} />);
        expect(quiet.getByTestId('weekly-daily-average').props.accessibilityRole).not.toBe('button');
    });

    it('a no-allowance week keeps the daily zero reasons and shows no daily-average line', () => {
        const none = buildWeeklyFigure({
            poolNow: 0, spreadDays: 12, elapsed: 3, todaySpending: 0, spentBeforeToday: 80,
            window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 5 },
        });
        const ui = render(
            <BalanceHeader {...base} safeToSpend={0} dailyBudget={0} weekly={none}
                zeroState={{ kind: 'budget_used_up', daysLeft: 12, heldByBillsAndGoals: false }} onExplainAllowance={jest.fn()} />,
        );
        expect(ui.getByText('Budget used up until payday in 12 days')).toBeTruthy();
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
        // Neutral grey, not a red "over" verdict.
        expect(JSON.stringify(ui.getAllByText('£0.00')[0].props.style)).toContain('#9CA3AF');
    });

    it('hiding the balance hides the weekly figure and the daily average too', () => {
        const ui = render(<BalanceHeader {...base} weekly={week(20)} />);
        fireEvent.press(ui.getByLabelText('Hide balance'));
        expect(ui.queryByText('£160.00')).toBeNull();
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
    });

    it('spoken: the amount, the week it is out of, and the over case', () => {
        const ui = render(<BalanceHeader {...base} weekly={week(20)} />);
        expect(ui.getByLabelText('Weekly safe to spend, £160.00 of £210.00 this week')).toBeTruthy();
        const over = render(<BalanceHeader {...base} safeToSpend={0} weekly={week(250)} />);
        expect(over.getByLabelText('Over this week by £70.00')).toBeTruthy();
    });
});

describe('with linked accounts', () => {
    const total = { id: 'total', kind: 'total' as const, label: 'Budget', amount: 12, currency: 'GBP' };
    const account = (id: string, label: string, amount: number, balanceMajor = 1240) => ({
        id, kind: 'account' as const, label, amount, currency: 'GBP',
        accountType: 'TRANSACTION' as const, balanceMajor, spreadDays: 30 as number | undefined,
        isNegativeBalance: false,
    });

    it('two accounts: the budget page is the week, and so is every current account page', () => {
        const pages = [total, account('acc1', 'Revolut', 41.33), account('acc2', 'Monzo', 17.5, 525)];
        const ui = render(<BalanceHeader {...base} weekly={week(20)} safeToSpendPages={pages} />);
        expect(ui.getAllByText('£160.00').length).toBeGreaterThan(0);
        expect(ui.getAllByText('Left this week', hidden).length).toBeGreaterThan(0);
        // Each account: its old day rate over the 4 days left this week (£1,240 ÷ 30 × 4, £525 ÷ 30 × 4).
        expect(ui.getAllByText('£165.33').length).toBeGreaterThan(0);
        expect(ui.getAllByText('£70.00').length).toBeGreaterThan(0);
        expect(ui.queryByText('£41.33')).toBeNull();
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('About £40.00 a day until Sunday');
        // The daily "÷ days" footnote does not caption the weekly figure.
        expect(ui.queryByText(/Budget left after bills/)).toBeNull();
    });

    it('swiping to an account: the same title, its week, and its own "about £X a day" line', () => {
        const onExplain = jest.fn();
        const pages = [total, account('acc1', 'Revolut', 41.33), account('acc2', 'Monzo', 17.5, 525)];
        const ui = render(<BalanceHeader {...base} weekly={week(20)} safeToSpendPages={pages} onExplainAllowance={onExplain} />);
        fireEvent.press(ui.getByLabelText('Show Revolut'));
        expect(ui.getByText('Weekly Safe to Spend')).toBeTruthy();
        expect(ui.queryByText('Daily Safe to Spend')).toBeNull();
        expect(ui.getByLabelText('Revolut, £165.33 of £165.33 left this week, page 2 of 3')).toBeTruthy();
        expect(ui.getAllByText(iso('of £165.33/week'), hidden).length).toBeGreaterThan(0);
        const pill = ui.getByTestId('weekly-daily-average');
        expect(pill.props.accessibilityLabel).toBe('About £41.33 a day until Sunday');
        // "Why this number" explains the budget's week, so the account's line is not a button.
        expect(pill.props.accessibilityRole).not.toBe('button');
        fireEvent.press(pill);
        expect(onExplain).not.toHaveBeenCalled();
        expect(ui.queryByText(/Balance ÷/)).toBeNull();
    });

    it('an account that has spent this week: a fixed allowance, left, a draining ring and the daily average', () => {
        // (£1,240 now + £20 today + £60 earlier this week) ÷ (30 + 3 days) = £40 a day → £280 for the week.
        const spent = { ...account('acc1', 'Revolut', 41.33), weekSpentBefore: 60, weekSpentToday: 20, weekElapsed: 3 };
        const ui = render(<BalanceHeader {...base} weekly={week(20)} safeToSpendPages={[total, spent, account('acc2', 'Monzo', 17.5, 525)]} />);
        fireEvent.press(ui.getByLabelText('Show Revolut'));
        expect(ui.getAllByText('£200.00').length).toBeGreaterThan(0);
        expect(ui.getAllByText(iso('of £280.00/week'), hidden).length).toBeGreaterThan(0);
        expect(ui.getByLabelText('Revolut, £200.00 of £280.00 left this week, page 2 of 3')).toBeTruthy();
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toBe('About £50.00 a day until Sunday');
    });

    it('an account over its week: a signed red figure, spoken as over, and where next week starts', () => {
        const over = { ...account('acc1', 'Revolut', 6.67, 200), weekSpentBefore: 900, weekElapsed: 3 };
        const ui = render(<BalanceHeader {...base} weekly={week(20)} safeToSpendPages={[total, over, account('acc2', 'Monzo', 17.5, 525)]} />);
        fireEvent.press(ui.getByLabelText('Show Revolut'));
        expect(ui.getByLabelText(/^Revolut, over this week by £[\d,.]+, page 2 of 3$/)).toBeTruthy();
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toMatch(/^Next week starts at £\d/);
    });

    it('an account page in another currency says its week in that currency', () => {
        const eur = { ...account('acc1', 'N26', 10), currency: 'EUR', balanceMajor: 300 };
        const ui = render(<BalanceHeader {...base} weekly={week(20)} safeToSpendPages={[total, eur, account('acc2', 'Monzo', 17.5, 525)]} />);
        fireEvent.press(ui.getByLabelText('Show N26'));
        expect(ui.getAllByText(/^40,00\s€$/).length).toBeGreaterThan(0);
        expect(ui.getByTestId('weekly-daily-average').props.accessibilityLabel).toMatch(/^About 10,00\s€ a day until Sunday$/);
    });

    it('cards, savings and an overdrawn account keep their own figures', () => {
        const card = { ...account('c1', 'Amex', 900), accountType: 'CREDIT_CARD' as const, balanceMajor: 900, spreadDays: undefined };
        const savings = { ...account('s1', 'ISA', 5000), accountType: 'SAVINGS' as const, balanceMajor: 5000, spreadDays: undefined };
        const overdrawn = { ...account('o1', 'Barclays', 0), balanceMajor: -42, isNegativeBalance: true };
        const ui = render(<BalanceHeader {...base} weekly={week(20)} safeToSpendPages={[total, card, savings, overdrawn]} />);
        expect(ui.getAllByText('£900.00').length).toBeGreaterThan(0);
        expect(ui.getAllByText('£5,000.00').length).toBeGreaterThan(0);
        expect(ui.getAllByText(/^[-−]£42\.00$/).length).toBeGreaterThan(0);
        fireEvent.press(ui.getByLabelText('Show Amex'));
        expect(ui.getByText('Available Credit')).toBeTruthy();
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
        fireEvent.press(ui.getByLabelText('Show ISA'));
        expect(ui.getByText('Balance')).toBeTruthy();
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
        fireEvent.press(ui.getByLabelText('Show Barclays'));
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
    });

    it('an empty account shows £0.00 and no "until Monday" promise', () => {
        const ui = render(<BalanceHeader {...base} weekly={week(20)} safeToSpendPages={[total, account('acc1', 'Revolut', 0, 0), account('acc2', 'Monzo', 17.5, 525)]} />);
        fireEvent.press(ui.getByLabelText('Show Revolut'));
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
    });

    it('without a weekly figure the account pages are the daily ones they always were', () => {
        const ui = render(<BalanceHeader {...base} safeToSpendPages={[total, account('acc1', 'Revolut', 41.33), account('acc2', 'Monzo', 17.5, 525)]} />);
        expect(ui.getAllByText('£41.33').length).toBeGreaterThan(0);
        fireEvent.press(ui.getByLabelText('Show Revolut'));
        expect(ui.getByText('Daily Safe to Spend')).toBeTruthy();
        expect(ui.getByText('Balance ÷ 30 days remaining')).toBeTruthy();
    });

    it('one account: its per-day spread no longer takes the ring, the week does', () => {
        const ui = render(<BalanceHeader {...base} weekly={week(20)} safeToSpendPages={[account('acc1', 'Revolut', 41.33)]} />);
        expect(ui.getByText('Weekly Safe to Spend')).toBeTruthy();
        expect(ui.getAllByText('£160.00').length).toBeGreaterThan(0);
        expect(ui.queryByText('£41.33')).toBeNull();
        expect(ui.getByTestId('weekly-daily-average')).toBeTruthy();
        // …while without a weekly figure the lone account still stands in, as it always did.
        const daily = render(<BalanceHeader {...base} safeToSpendPages={[account('acc1', 'Revolut', 41.33)]} />);
        expect(daily.getAllByText('£41.33').length).toBeGreaterThan(0);
    });
});

describe('without a weekly figure the hero is the daily one it always was', () => {
    it('no weekly prop (runway, weekly plan, an old cached snapshot)', () => {
        const ui = render(<BalanceHeader {...base} />);
        expect(ui.getByText('Daily Safe to Spend')).toBeTruthy();
        expect(ui.getByText(iso('of £30.00/day'), hidden)).toBeTruthy();
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
        expect(ui.queryByText('Weekly Safe to Spend')).toBeNull();
    });

    it('an unavailable allowance beats the weekly figure', () => {
        const ui = render(<BalanceHeader {...base} allowanceUnavailable weekly={week(20)} />);
        expect(ui.getByText('Allowance unavailable')).toBeTruthy();
        expect(ui.queryByTestId('weekly-daily-average')).toBeNull();
    });

    it('stretch mode headlines the week too (and no longer says "Left today")', () => {
        const ui = render(<BalanceHeader {...base} isStretchMode weekly={week(20, 0, { rolling: true, poolNow: 300, spreadDays: 30, elapsed: 3,
            window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: null } })} />);
        expect(ui.getByText('Weekly Safe to Spend')).toBeTruthy();
        expect(ui.queryByText('Left today', hidden)).toBeNull();
        expect(ui.queryByText(/Spend this much today/)).toBeNull();
    });
});

describe('"why this number" under the weekly hero', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { SafeToSpendWhySheet } = require('../components/SafeToSpendWhySheet');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { buildSafeToSpendBreakdown } = require('../lib/safeToSpendBreakdown');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { deriveSafeToSpend } = require('../lib/safeToSpend');

    const result = deriveSafeToSpend({
        profile: { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false },
        transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: new Date(2026, 8, 10, 12),
    });
    const breakdown = buildSafeToSpendBreakdown(result);

    it('leads with the week: allowance, spent, left and the daily average, then how today adds up', () => {
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={breakdown} currencyCode="GBP" weekly={week(20)} />);
        expect(ui.getByTestId('sts-why-week')).toBeTruthy();
        expect(ui.getByText('Allowance this week')).toBeTruthy();
        expect(ui.getByText(iso('£210.00'))).toBeTruthy();
        expect(ui.getByText('Spent so far')).toBeTruthy();
        expect(ui.getByText(iso('-£50.00'))).toBeTruthy();
        expect(ui.getByText('Left this week')).toBeTruthy();
        expect(ui.getByText(iso('£160.00'))).toBeTruthy();
        expect(ui.getByText(iso('About £40.00 a day until Sunday'))).toBeTruthy();
        expect(ui.getByText("How today's amount adds up")).toBeTruthy();
        // The daily reconciliation is still there, unchanged, underneath.
        expect(ui.getByText('Your daily amount')).toBeTruthy();
    });

    it('without a weekly figure the sheet is exactly the daily one', () => {
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={breakdown} currencyCode="GBP" />);
        expect(ui.queryByTestId('sts-why-week')).toBeNull();
        expect(ui.queryByText("How today's amount adds up")).toBeNull();
        expect(ui.getByText('Your daily amount')).toBeTruthy();
    });
});
