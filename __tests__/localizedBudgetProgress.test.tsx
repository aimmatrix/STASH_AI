import React from 'react';
import { act, render } from '@testing-library/react-native';
import { CategoryBudgetProgress } from '../components/CategoryBudgetProgress';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import type { CategoryBudgetStatus, WeeklyBudgetSummary } from '../hooks/useDashboardData';
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
const budgets: CategoryBudgetStatus[] = [{ category: 'Food', emoji: '🍽️', limit: 25, spent: 12.5, monthlyLimit: 100 }];
const summary: WeeklyBudgetSummary = { limit: 25, spent: 12.5, totalSpent: 12.5, weekStartISO: '2026-10-12T12:00:00Z', weekEndISO: '2026-10-19T12:00:00Z', daysLeft: 4, dayFraction: 0.5 };
afterEach(() => setActiveTranslationLanguage('en'));
it.each(['GBP', 'EUR'])('refreshes mounted week dates, amounts and captions without changing %s inputs', currency => {
    setActiveTranslationLanguage('en');
    const before = JSON.stringify({ budgets, summary });
    const ui = render(<CategoryBudgetProgress budgets={budgets} summary={summary} currencyCode={currency} currencySymbol={currency === 'GBP' ? '£' : '€'} />);
    expect(ui.getByText(/12\.50 left this week/)).toBeTruthy();
    expect(ui.getByText(/Mon 12/)).toBeTruthy();
    act(() => setActiveTranslationLanguage('nl'));
    expect(ui.getByText(/12,50 over deze week/)).toBeTruthy();
    expect(ui.getByText(/ma 12/)).toBeTruthy();
    expect(ui.queryByText(/left this week/)).toBeNull();
    expect(JSON.stringify({ budgets, summary })).toBe(before);
    ui.unmount();
});

describe('weekly safe-to-spend note', () => {
    const render1 = (safeWeek?: { left: number; noAllowance: boolean } | null) =>
        render(<CategoryBudgetProgress budgets={budgets} summary={summary} safeWeek={safeWeek} currencyCode="GBP" currencySymbol="£" />);

    it('says so when the hero allows less than the category bars show', () => {
        const ui = render1({ left: 0, noAllowance: false });
        expect(ui.getByText(/12\.50 left this week/)).toBeTruthy();
        expect(ui.getByText('Weekly Safe to Spend: £0.00')).toBeTruthy();
        ui.unmount();
    });

    it('treats an unfunded pool and an overspent week as £0, never negative', () => {
        const unfunded = render1({ left: 0, noAllowance: true });
        expect(unfunded.getByText('Weekly Safe to Spend: £0.00')).toBeTruthy();
        unfunded.unmount();
        const over = render1({ left: -14.6, noAllowance: false });
        expect(over.getByText('Weekly Safe to Spend: £0.00')).toBeTruthy();
        over.unmount();
    });

    it('stays quiet when the hero agrees with, or exceeds, the category room', () => {
        for (const safe of [{ left: 12.5, noAllowance: false }, { left: 80, noAllowance: false }, null, undefined]) {
            const ui = render1(safe);
            expect(ui.queryByText(/Weekly Safe to Spend/)).toBeNull();
            ui.unmount();
        }
    });
});
