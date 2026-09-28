/**
 * components/plan/PlanWeekCard.tsx after the balance check-in
 * (docs/audits/logging-deep-dive-2026-09-27): "Update balance" is the card's
 * one main action, "Add a spend" is a quiet link, and "Balance updated today"
 * shows once the student has checked in.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/onboarding/plan/ui/Timeline', () => ({ Timeline: () => null }));
jest.mock('../components/onboarding/plan/sheets/DateSheet', () => ({ DateSheet: () => null }));
const mockOpenCheckIn = jest.fn();
jest.mock('../lib/balanceCheckInEvents', () => ({ requestBalanceCheckInOpen: (source: string) => mockOpenCheckIn(source) }));

import { PlanWeekCard } from '../components/plan/PlanWeekCard';
import type { UsePlanWeek } from '../hooks/usePlanWeek';

function plan(overrides: Partial<UsePlanWeek> = {}): UsePlanWeek {
    return {
        status: 'ready',
        weekly: 87,
        daily: 12.5,
        endDate: '2027-01-06',
        periodLabel: '4 weeks',
        nextPayment: null,
        supportLine: { template: '', vars: {} },
        kind: 'estimate',
        shortBy: 0,
        ticks: [],
        currencySymbol: '£',
        checkedInToday: false,
        checkInDaysThisWeek: 0,
        refresh: jest.fn(async () => {}),
        setEndDate: jest.fn(async () => {}),
        ...overrides,
    };
}

describe('PlanWeekCard: the balance check-in is the daily action', () => {
    beforeEach(() => mockOpenCheckIn.mockClear());

    it('opens the check-in from its main button', () => {
        render(<PlanWeekCard plan={plan()} onAddSpend={jest.fn()} />);
        fireEvent.press(screen.getByTestId('plan-week-update-balance'));
        expect(mockOpenCheckIn).toHaveBeenCalledWith('plan_card');
        expect(screen.getByText('Update balance')).toBeTruthy();
    });

    it('keeps "Add a spend" as a quiet link to the transaction sheet', () => {
        const onAddSpend = jest.fn();
        render(<PlanWeekCard plan={plan()} onAddSpend={onAddSpend} />);
        fireEvent.press(screen.getByTestId('plan-week-add-spend'));
        expect(onAddSpend).toHaveBeenCalled();
        expect(mockOpenCheckIn).not.toHaveBeenCalled();
    });

    it('drops the link when there is no transaction sheet to open', () => {
        render(<PlanWeekCard plan={plan()} />);
        expect(screen.queryByTestId('plan-week-add-spend')).toBeNull();
        expect(screen.getByTestId('plan-week-update-balance')).toBeTruthy();
    });

    it('says the balance was updated today only after a check-in today', () => {
        const view = render(<PlanWeekCard plan={plan()} onAddSpend={jest.fn()} />);
        expect(screen.queryByTestId('plan-week-updated-today')).toBeNull();
        view.rerender(<PlanWeekCard plan={plan({ checkedInToday: true, checkInDaysThisWeek: 1 })} onAddSpend={jest.fn()} />);
        expect(screen.getByText('Balance updated today')).toBeTruthy();
    });

    it('counts the week once the habit has held for two days (launch review 5.3)', () => {
        render(<PlanWeekCard plan={plan({ checkedInToday: true, checkInDaysThisWeek: 3 })} onAddSpend={jest.fn()} />);
        expect(screen.getByText('Balance updated today · 3 days this week')).toBeTruthy();
        expect(screen.queryByText('Balance updated today')).toBeNull();
    });
});
