/**
 * The bills line under the daily safe-to-spend ring ("£700 for bills ›") and the bill
 * list it opens (docs/design/bills-reserve-buffer/BUILD-PLAN.md, step 1).
 * - The engine's bill list adds up to the reserve it already took, so the line and the
 *   sheet can never disagree with the ring.
 * - New accounts only: off, no start day or an older account all mean "not shown".
 * - The hero shows it only with the bills sheet to open. It stands aside for a plan line
 *   and a zero reason, and takes the weekly daily-average pill's place.
 * - The bills sheet leads with the bills; "Why this number" stays unchanged.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { BalanceHeader } from '../components/BalanceHeader';
import { BillsSheet } from '../components/BillsSheet';
import { SafeToSpendWhySheet } from '../components/SafeToSpendWhySheet';
import { BILLS_LINE_TRANSLATIONS, BILLS_LINE_UI_STRINGS } from '../constants/i18n/billsLineStrings';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';
import { inBillsLineCohort } from '../lib/featureFlags';
import { deriveSafeToSpend, type SafeToSpendSubscription } from '../lib/safeToSpend';
import { buildSafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import { buildWeeklyFigure } from '../lib/weeklySafeToSpend';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { featureFlags: {} } } } }));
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

const profile = { monthly_budget: 1500, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 23, next_payday: '2026-11-23', working_days_only: false };
const now = new Date(2026, 9, 26, 12);
const subscriptions: SafeToSpendSubscription[] = [
    { merchant: 'Rent', amount: 600, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-11-01', is_active: true },
    { merchant: 'Phone', amount: '20', cycle: 'monthly', billing_day: 18, next_billing_date: '2026-11-18', is_active: true },
    { merchant: 'Utilities', amount: 80, cycle: 'monthly', billing_day: 12, next_billing_date: '2026-11-12', is_active: true },
    // Weekly: every occurrence before payday is reserved, each listed.
    { merchant: 'Gym', amount: 5, cycle: 'weekly', next_billing_date: '2026-10-28', is_active: true },
    // Never reserved, so never listed.
    { merchant: 'Store app', amount: 9.99, cycle: 'monthly', next_billing_date: '2026-11-02', is_active: true, currency_code: 'USD' },
    { merchant: 'Sample', amount: 50, cycle: 'monthly', next_billing_date: '2026-11-03', is_active: true, is_sample: true },
    { merchant: 'Cancelled', amount: 15, cycle: 'monthly', next_billing_date: '2026-11-04', is_active: false },
];

function result() {
    return deriveSafeToSpend({ profile, transactions: [], totalLocked: 0, walletBalance: 1200, homeCurrency: 'GBP', subscriptions, now });
}

describe('engine: the bill list behind the reserve', () => {
    it('adds up to upcomingBillsReserve, occurrence by occurrence', () => {
        const r = result();
        const items = r.upcomingBills ?? [];
        expect(items.map(b => b.name).sort()).toEqual(['Gym', 'Gym', 'Gym', 'Gym', 'Phone', 'Rent', 'Utilities']);
        expect(items.reduce((sum, b) => sum + b.amount, 0)).toBeCloseTo(r.upcomingBillsReserve, 10);
        expect(r.upcomingBillsReserve).toBe(720);
    });

    it('the breakdown carries the list soonest first, matching its bills row', () => {
        const b = buildSafeToSpendBreakdown(result());
        const row = b.rows.find(x => x.key === 'bills');
        expect(row?.amount).toBe(-720);
        expect(b.bills?.map(x => x.due)).toEqual(
            ['2026-10-28', '2026-11-01', '2026-11-04', '2026-11-11', '2026-11-12', '2026-11-18', '2026-11-18']);
        expect((b.bills ?? []).reduce((sum, x) => sum + x.amount, 0)).toBe(720);
    });

    it('no bills: no list and no bills row', () => {
        const r = deriveSafeToSpend({ profile, transactions: [], totalLocked: 0, walletBalance: 1200, homeCurrency: 'GBP', subscriptions: [], now });
        expect(r.upcomingBills).toEqual([]);
        const b = buildSafeToSpendBreakdown(r);
        expect(b.bills).toBeUndefined();
        expect(b.rows.find(x => x.key === 'bills')).toBeUndefined();
    });
});

describe('cohort: new accounts only', () => {
    it.each([
        ['flag off', '2026-11-05T09:00:00Z', false, '2026-11-02', false],
        ['no start day', '2026-11-05T09:00:00Z', true, null, false],
        ['malformed start day', '2026-11-05T09:00:00Z', true, '2 Nov', false],
        ['no creation time', null, true, '2026-11-02', false],
        ['bad creation time', 'yesterday', true, '2026-11-02', false],
        ['created before the start day', '2026-11-01T23:59:59Z', true, '2026-11-02', false],
        ['created at the start', '2026-11-02T00:00:00Z', true, '2026-11-02', true],
        ['created after', '2027-01-10T08:00:00.123456+00:00', true, '2026-11-02', true],
    ] as const)('%s', (_name, createdAt, enabled, from, expected) => {
        expect(inBillsLineCohort(createdAt, enabled, from)).toBe(expected);
    });
});

const base = { safeToSpend: 15, walletBalance: 1200, walletName: 'Main wallet', currencyCode: 'GBP', dailyBudget: 15, onEditWallet: jest.fn() };

describe('hero: the bills line', () => {
    it('classic: shows under the ring and opens the bills sheet', () => {
        const onOpenBills = jest.fn();
        const onExplain = jest.fn();
        const ui = render(<BalanceHeader {...base} billsLine={700} onOpenBills={onOpenBills} onExplainAllowance={onExplain} />);
        const line = ui.getByTestId('hero-bills-line');
        expect(line.props.accessibilityLabel).toBe('£700.00 for bills');
        fireEvent.press(line);
        expect(onOpenBills).toHaveBeenCalledTimes(1);
        expect(onExplain).not.toHaveBeenCalled();
    });

    it('focused: takes the one line when nothing else needs it', () => {
        const ui = render(<BalanceHeader {...base} focused billsLine={700} onOpenBills={jest.fn()} />);
        expect(ui.getByTestId('hero-bills-line')).toBeTruthy();
    });

    it('weekly: takes the daily-average pill\'s place, in both heroes', () => {
        const weekly = buildWeeklyFigure({
            poolNow: 500, spreadDays: 28, elapsed: 0, todaySpending: 0, spentBeforeToday: 0,
            window: { daysLeft: 7, endsAtPayday: false, cycleDaysAfter: 21 },
        });
        for (const focused of [false, true]) {
            const ui = render(<BalanceHeader {...base} weekly={weekly} focused={focused} billsLine={700} onOpenBills={jest.fn()} onExplainAllowance={jest.fn()} />);
            expect(ui.getByTestId('hero-bills-line')).toBeTruthy();
            expect(ui.queryByTestId('weekly-daily-average', hidden)).toBeNull();
            ui.unmount();
            // Not in the cohort: the pill exactly as before.
            const before = render(<BalanceHeader {...base} weekly={weekly} focused={focused} onExplainAllowance={jest.fn()} />);
            expect(before.getByTestId('weekly-daily-average')).toBeTruthy();
            before.unmount();
        }
    });

    it('never hides the weekly warning once the week is spent or over, in both heroes', () => {
        const over = buildWeeklyFigure({
            poolNow: 100, spreadDays: 28, elapsed: 3, todaySpending: 10, spentBeforeToday: 90,
            window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 21 },
        });
        expect(over.left).toBeLessThanOrEqual(0);
        for (const focused of [false, true]) {
            const ui = render(<BalanceHeader {...base} weekly={over} focused={focused} billsLine={700} onOpenBills={jest.fn()} onExplainAllowance={jest.fn()} />);
            expect(ui.getByTestId('weekly-daily-average')).toBeTruthy();
            expect(ui.queryByTestId('hero-bills-line', hidden)).toBeNull();
            ui.unmount();
        }
    });

    it.each([
        ['not in the cohort', { billsLine: null }],
        ['no bills', { billsLine: 0 }],
        ['a fraction of a penny', { billsLine: 0.001 }],
        ['no bills sheet to open (runway, plan, unavailable)', { onOpenBills: undefined }],
    ])('hidden: %s', (_name, override) => {
        const ui = render(<BalanceHeader {...base} billsLine={700} onOpenBills={jest.fn()} {...override} />);
        expect(ui.queryByTestId('hero-bills-line', hidden)).toBeNull();
    });

    it('stands aside for a zero reason, in both heroes', () => {
        for (const focused of [false, true]) {
            const ui = render(
                <BalanceHeader {...base} safeToSpend={0} dailyBudget={0} focused={focused} billsLine={700} onOpenBills={jest.fn()}
                    zeroState={{ kind: 'covering_bills', shortfall: 40 }} />,
            );
            expect(ui.getByTestId('sts-zero-reason')).toBeTruthy();
            expect(ui.queryByTestId('hero-bills-line', hidden)).toBeNull();
            ui.unmount();
        }
    });
});

describe('bills sheet', () => {
    const breakdown = buildSafeToSpendBreakdown(result());
    const props = { visible: true, onClose: jest.fn(), breakdown, currencyCode: 'GBP' };
    const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
    beforeEach(() => router.push.mockClear());

    it('leads with the bills: total, period, each bill with its day, the note', () => {
        const ui = render(<BillsSheet {...props} />);
        expect(ui.getByText('Reserved for bills')).toBeTruthy();
        expect(ui.getByTestId('bills-sheet-total').props.children).toBe('⁦£720.00⁩');
        expect(ui.getByTestId('bills-sheet-period').props.children).toBe(`Bills due in the next ${breakdown.days} days`);
        expect(ui.getByText('⁨Rent⁩')).toBeTruthy();
        expect(ui.getByText('1 November')).toBeTruthy();
        expect(ui.getAllByText('⁨Gym⁩')).toHaveLength(4);
        expect(ui.getByText('Counted in your plan. The money stays in your account.')).toBeTruthy();
        // Not the explainer: no daily figure, no "Why this number" title.
        expect(ui.queryByTestId('sts-why-hero')).toBeNull();
    });

    it('Review bills closes the sheet and opens the bills screen', () => {
        const onClose = jest.fn();
        const ui = render(<BillsSheet {...props} onClose={onClose} />);
        fireEvent.press(ui.getByTestId('bills-sheet-review'));
        expect(onClose).toHaveBeenCalled();
        expect(router.push).toHaveBeenCalledWith('/billing');
    });

    it('keeps "Why this number" one tap away when given', () => {
        const onClose = jest.fn();
        const onExplain = jest.fn();
        const ui = render(<BillsSheet {...props} onClose={onClose} onExplainAllowance={onExplain} />);
        fireEvent.press(ui.getByTestId('bills-sheet-why'));
        expect(onClose).toHaveBeenCalled();
        expect(onExplain).toHaveBeenCalledTimes(1);
        expect(render(<BillsSheet {...props} />).queryByTestId('bills-sheet-why')).toBeNull();
    });

    it('a bill with no name reads "A bill"; one day left reads "Bills due today"', () => {
        const oneDay = { ...breakdown, days: 1, bills: [{ name: '', amount: 20, due: '2026-10-26' }] };
        const ui = render(<BillsSheet {...props} breakdown={oneDay} />);
        expect(ui.getByText('A bill')).toBeTruthy();
        expect(ui.getByTestId('bills-sheet-period').props.children).toBe('Bills due today');
    });

    it('an old snapshot without the list still shows the total, with no empty card', () => {
        const ui = render(<BillsSheet {...props} breakdown={{ ...breakdown, bills: undefined }} />);
        expect(ui.getByTestId('bills-sheet-total')).toBeTruthy();
        expect(ui.queryByTestId('bills-sheet-list')).toBeNull();
    });

    it('renders nothing without bills', () => {
        const none = buildSafeToSpendBreakdown(deriveSafeToSpend({ profile, transactions: [], totalLocked: 0, walletBalance: 1200, homeCurrency: 'GBP', subscriptions: [], now }));
        expect(render(<BillsSheet {...props} breakdown={none} />).queryByText('Reserved for bills')).toBeNull();
        expect(render(<BillsSheet {...props} breakdown={null} />).queryByText('Reserved for bills')).toBeNull();
    });

    it('the explainer is untouched: no bill list in it', () => {
        const ui = render(<SafeToSpendWhySheet {...props} />);
        expect(ui.getByText('Why this number')).toBeTruthy();
        expect(ui.queryByText('⁨Rent⁩')).toBeNull();
    });
});

describe('strings', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en') as LanguageCode[];

    it.each(NON_ENGLISH)('%s: every source is translated, merged and keeps its tokens', (code) => {
        const merged = getAutoTranslations(code);
        for (const src of BILLS_LINE_UI_STRINGS) {
            const translated = BILLS_LINE_TRANSLATIONS[code]?.[src];
            expect({ src, translated }).toEqual({ src, translated: expect.any(String) });
            expect(merged[src]).toBe(translated);
            for (const token of src.match(/\{\w+\}/g) ?? []) expect(translated).toContain(token);
        }
    });
});
