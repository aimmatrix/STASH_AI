/**
 * Component tests for Weekly Budgets card presentation.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

jest.mock('lucide-react-native', () => ({
    Pencil: () => null,
    Sparkles: () => null,
    ChevronRight: () => null,
}));

jest.mock('../lib/i18n/translationStore', () => {
    const STABLE_LANG = 'en';
    return {
        translateUiString: (s: string) => s,
        getActiveTranslationLanguage: () => STABLE_LANG,
        subscribeActiveLanguage: () => () => {},
    };
});

import { CategoryBudgetProgress } from '../components/CategoryBudgetProgress';

const budgets = [
    { category: 'Food', limit: 100, spent: 40, emoji: '🍔', monthlyLimit: 400 },
    { category: 'Bills', limit: 50, spent: 70, emoji: '📄', monthlyLimit: 200 },
];

const summary = {
    limit: 150,
    spent: 110,
    totalSpent: 130,
    weekStartISO: new Date(2026, 5, 8).toISOString(),
    weekEndISO: new Date(2026, 5, 15).toISOString(),
    daysLeft: 3,
    dayFraction: 4 / 7,
};

describe('CategoryBudgetProgress', () => {
    it('renders empty state with setup CTA', () => {
        const { getByText } = render(
            <CategoryBudgetProgress
                budgets={[]}
                currencySymbol="£"
                currencyCode="GBP"
                onEditPress={() => {}}
            />,
        );
        expect(getByText('No budgets yet')).toBeTruthy();
        expect(getByText('Set up budget')).toBeTruthy();
    });

    it('discloses unbudgeted spend when total exceeds budgeted', () => {
        const { getByText } = render(
            <CategoryBudgetProgress
                budgets={budgets}
                currencySymbol="£"
                currencyCode="GBP"
                summary={summary}
                onEditPress={() => {}}
            />,
        );
        expect(getByText('Budgeted spend')).toBeTruthy();
        expect(getByText('Total this week: £130.00')).toBeTruthy();
        expect(getByText('£20.00 outside your budgets')).toBeTruthy();
    });

    it('includes over-budget status in the overspent chip accessibility label', () => {
        const { getByLabelText } = render(
            <CategoryBudgetProgress
                budgets={budgets}
                currencySymbol="£"
                currencyCode="GBP"
                summary={summary}
                onEditPress={() => {}}
            />,
        );
        expect(getByLabelText('Bills: £70.00 of £50.00 per week. Over budget')).toBeTruthy();
    });

    it('shows swipe hint when multiple categories exist', () => {
        const { getByText } = render(
            <CategoryBudgetProgress
                budgets={budgets}
                currencySymbol="£"
                currencyCode="GBP"
                summary={summary}
                onEditPress={() => {}}
            />,
        );
        expect(getByText('Swipe for more categories')).toBeTruthy();
    });
});
