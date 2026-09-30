/**
 * The "why this number" sheet, 2026-09-29: the no-logging assumption line, the
 * over-budget line, rows that add up to the printed total, and closing itself
 * when its data vanishes (so it cannot re-pop later).
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import { SafeToSpendWhySheet } from '../components/SafeToSpendWhySheet';
import { buildSafeToSpendBreakdown, type SafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import { deriveSafeToSpend, type SafeToSpendInputs } from '../lib/safeToSpend';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

const iso = (text: string) => text.replace(/(-?£[\d,]+(?:\.\d+)?)/g, '⁦$1⁩');

const profile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false };
const derive = (over: Partial<SafeToSpendInputs> = {}) => deriveSafeToSpend({
    profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: new Date(2026, 8, 10, 12), ...over,
});

describe('SafeToSpendWhySheet — no-logging pace', () => {
    it('says it is assuming the usual pace, counts the quiet days as one row, and reconciles', () => {
        const r = derive();
        const b = buildSafeToSpendBreakdown(r);
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" />);
        expect(ui.getByText("You haven't logged spending this cycle, so we're assuming your usual pace")).toBeTruthy();
        // £900 budget, nothing logged, 9 days gone at £30/day = £270 assumed → £630 over 21 days.
        expect(ui.getByText(iso('£900.00'))).toBeTruthy();
        expect(ui.getAllByText("Days you didn't log are counted at your usual pace")).toHaveLength(1);
        expect(ui.getByText(iso('-£270.00'))).toBeTruthy();
        expect(ui.getByText(iso('£630.00'))).toBeTruthy();
        expect(ui.getByText('÷ 21 days')).toBeTruthy();
        expect(ui.getAllByText(iso('£30.00/day')).length).toBeGreaterThan(0);
    });

    it('stays quiet once spending is logged every day', () => {
        const r = derive({
            transactions: Array.from({ length: 9 }, (_, i) => ({ amount: -10, category: 'Food', created_at: new Date(2026, 8, 1 + i, 12) })),
        });
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={buildSafeToSpendBreakdown(r)} currencyCode="GBP" />);
        expect(ui.queryByTestId('sts-why-pacing')).toBeNull();
        expect(ui.queryByText("Days you didn't log are counted at your usual pace")).toBeNull();
        expect(ui.getByText('÷ 21 days')).toBeTruthy();
    });
});

describe('SafeToSpendWhySheet — overspent cycle', () => {
    it('explains a negative "Budget left" with one line, and the total stays £0.00', () => {
        const r = derive({ transactions: [{ amount: -1000, category: 'Food', created_at: new Date(2026, 8, 4, 12) }] });
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={buildSafeToSpendBreakdown(r)} currencyCode="GBP" />);
        expect(ui.getByText(iso("You're £100.00 over budget this cycle"))).toBeTruthy();
        expect(ui.getByText(iso('-£100.00'))).toBeTruthy();
        expect(ui.getAllByText(iso('£0.00')).length).toBeGreaterThan(0);
    });
});

describe('SafeToSpendWhySheet — printed rows add up', () => {
    it('rounds rows and derives the total from the rounded rows (no 1p gap)', () => {
        const b: SafeToSpendBreakdown = {
            ...buildSafeToSpendBreakdown(derive()),
            rows: [
                { key: 'budgetLeft', label: 'Budget left this cycle', amount: 10.004 },
                { key: 'bills', label: 'Upcoming bills', amount: 2.004 },
            ],
            pool: 12.008, pacing: 'normal', days: 10,
        };
        const ui = render(<SafeToSpendWhySheet visible onClose={jest.fn()} breakdown={b} currencyCode="GBP" />);
        // 10.00 + 2.00 = 12.00 — never 12.01 beside them.
        expect(ui.getByText(iso('£12.00'))).toBeTruthy();
        expect(ui.queryByText(iso('£12.01'))).toBeNull();
    });
});

describe('SafeToSpendWhySheet — vanished data', () => {
    it('asks its parent to close when the breakdown disappears while open', () => {
        const onClose = jest.fn();
        const b = buildSafeToSpendBreakdown(derive());
        const ui = render(<SafeToSpendWhySheet visible onClose={onClose} breakdown={b} currencyCode="GBP" />);
        expect(onClose).not.toHaveBeenCalled();
        ui.rerender(<SafeToSpendWhySheet visible onClose={onClose} breakdown={null} currencyCode="GBP" />);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not fire when it was never open', () => {
        const onClose = jest.fn();
        render(<SafeToSpendWhySheet visible={false} onClose={onClose} breakdown={null} currencyCode="GBP" />);
        expect(onClose).not.toHaveBeenCalled();
    });
});
