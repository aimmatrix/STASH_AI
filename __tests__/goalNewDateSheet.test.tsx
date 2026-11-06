/**
 * GoalNewDateSheet: the suggested new date for an overdue goal.
 *
 * With a plan or a documented recent pace the sheet preselects a date, says in
 * one line where it comes from, and offers one primary "Use {date}" with a quiet
 * "Pick another date". With no evidence it keeps the calendar and adds one line
 * pointing at saving plans. The sheet loads its own data (the goal screen passes
 * only an id), and the date it saves is exactly the one it showed.
 */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_t, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@react-native-community/datetimepicker', () => {
    const { View } = require('react-native');
    return { __esModule: true, default: () => <View testID="mock-date-picker" />, DateTimePickerAndroid: { open: jest.fn() } };
});
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../lib/i18n/translationStore', () => ({
    ...jest.requireActual('../lib/i18n/translationStore'),
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

let mockGoalRow: Record<string, unknown> | null = null;
let mockContributions: Record<string, unknown>[] = [];
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            const builder: Record<string, unknown> = {};
            for (const m of ['select', 'eq', 'gte']) builder[m] = () => builder;
            builder.maybeSingle = () => Promise.resolve({ data: table === 'goals' ? mockGoalRow : null, error: null });
            builder.then = (resolve: (v: unknown) => unknown) => resolve({ data: mockContributions, error: null });
            return builder;
        },
    },
}));
let mockPlan: Record<string, unknown> | null = null;
jest.mock('../lib/goalPlans', () => ({
    fetchGoalPlan: () => Promise.resolve({ status: 'ok', plan: mockPlan }),
}));
const mockReschedule = jest.fn(() => Promise.resolve(true));
jest.mock('../lib/goals', () => ({ rescheduleGoal: (...a: unknown[]) => mockReschedule(...(a as [])) }));

import { GoalNewDateSheet } from '../components/GoalNewDateSheet';
import { dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';
import { localDayKey } from '../lib/goalCoach/schedule';
import type { Goal } from '../hooks/useGoals';

const goal = { id: 'g1', name: 'Glastonbury', emoji: '🎪' } as unknown as Goal;
const todayNum = () => localDayNumber(new Date());
const daysAgoIso = (n: number) => `${dayKeyFromNumber(todayNum() - n)}T10:00:00+00:00`;
const row = (over: Record<string, unknown> = {}) => ({
    target_amount: 300, current_amount: 0, currency_code: 'GBP', is_shared: false, ...over,
});

beforeEach(() => {
    mockGoalRow = row();
    mockContributions = [];
    mockPlan = null;
    mockReschedule.mockClear();
});

describe('GoalNewDateSheet suggestion', () => {
    it('plan: preselects the plan date, names its basis, and saves exactly that date', async () => {
        const firstDue = dayKeyFromNumber(todayNum() + 1);
        mockPlan = { amount: 50, cadence: 'weekly', firstDueDate: firstDue, currency: 'GBP' };
        render(<GoalNewDateSheet goal={goal} onClose={jest.fn()} />);
        await screen.findByTestId('goal-new-date-suggestion');

        // £300 at £50 a week from tomorrow: six payments, the last 35 days later.
        const finish = dayKeyFromNumber(todayNum() + 1 + 35);
        expect(screen.getByText(/^At your plan of £50\.00 a week: /)).toBeTruthy();
        expect(screen.queryByText(/fell behind|behind/i)).toBeNull();
        expect(screen.queryByTestId('mock-date-picker')).toBeNull();
        expect(screen.queryByText('Save new date')).toBeNull();
        expect(screen.getByText('Pick another date')).toBeTruthy();

        fireEvent.press(screen.getByText(/^Use /));
        await waitFor(() => expect(mockReschedule).toHaveBeenCalledWith('g1', finish));
    });

    it('"Pick another date" opens the calendar and the primary still says Use {date}', async () => {
        mockPlan = { amount: 50, cadence: 'weekly', firstDueDate: dayKeyFromNumber(todayNum() + 1), currency: 'GBP' };
        render(<GoalNewDateSheet goal={goal} onClose={jest.fn()} />);
        await screen.findByTestId('goal-new-date-suggestion');
        fireEvent.press(screen.getByText('Pick another date'));
        expect(screen.getByTestId('mock-date-picker')).toBeTruthy();
        expect(screen.queryByText('Pick another date')).toBeNull();
        expect(screen.getByText(/^Use /)).toBeTruthy();
    });

    it('recent pace: only with a documented window, and says so', async () => {
        mockGoalRow = row({ current_amount: 150 });
        mockContributions = [
            { amount: 50, withdrawn_amount: 0, fully_withdrawn_at: null, created_at: daysAgoIso(60) },
            { amount: 50, withdrawn_amount: 0, fully_withdrawn_at: null, created_at: daysAgoIso(40) },
            { amount: 50, withdrawn_amount: 0, fully_withdrawn_at: null, created_at: daysAgoIso(20) },
        ];
        render(<GoalNewDateSheet goal={goal} onClose={jest.fn()} />);
        await screen.findByTestId('goal-new-date-suggestion');
        expect(screen.getByText(/^At your recent pace: /)).toBeTruthy();
        expect(screen.getByText(/^Use /)).toBeTruthy();
        // £150 over 61 days; £150 left => 61 days from today.
        fireEvent.press(screen.getByText(/^Use /));
        await waitFor(() => expect(mockReschedule).toHaveBeenCalledWith('g1', dayKeyFromNumber(todayNum() + 61)));
    });

    it('two contributions are not a pace: no suggestion, one line about plans, calendar kept', async () => {
        mockGoalRow = row({ current_amount: 100 });
        mockContributions = [
            { amount: 50, withdrawn_amount: 0, fully_withdrawn_at: null, created_at: daysAgoIso(60) },
            { amount: 50, withdrawn_amount: 0, fully_withdrawn_at: null, created_at: daysAgoIso(20) },
        ];
        render(<GoalNewDateSheet goal={goal} onClose={jest.fn()} />);
        await screen.findByText('Choose a date you can keep. You can set up a saving plan on the goal.');
        expect(screen.getByTestId('mock-date-picker')).toBeTruthy();
        expect(screen.queryByText(/At your/)).toBeNull();
        expect(screen.queryByText(/^Use /)).toBeNull();
        expect(screen.queryByText('Pick another date')).toBeNull();

        // The existing confirm still saves a day a month out (the old default).
        fireEvent.press(screen.getByText('Save new date'));
        await waitFor(() => expect(mockReschedule).toHaveBeenCalledTimes(1));
        const now = new Date();
        const monthOut = localDayKey(new Date(now.getFullYear(), now.getMonth() + 1, now.getDate()));
        expect(mockReschedule).toHaveBeenCalledWith('g1', monthOut);
    });

    it('a shared goal gets no suggestion (a plan and a pace are one person\'s)', async () => {
        mockGoalRow = row({ is_shared: true });
        mockPlan = { amount: 50, cadence: 'weekly', firstDueDate: dayKeyFromNumber(todayNum() + 1), currency: 'GBP' };
        render(<GoalNewDateSheet goal={goal} onClose={jest.fn()} />);
        await screen.findByText('Choose a date you can keep. You can set up a saving plan on the goal.');
        expect(screen.queryByText(/At your/)).toBeNull();
    });

    it('a failed save keeps the sheet open and the suggestion in place', async () => {
        mockReschedule.mockResolvedValueOnce(false);
        const onClose = jest.fn();
        mockPlan = { amount: 50, cadence: 'weekly', firstDueDate: dayKeyFromNumber(todayNum() + 1), currency: 'GBP' };
        render(<GoalNewDateSheet goal={goal} onClose={onClose} />);
        await screen.findByTestId('goal-new-date-suggestion');
        fireEvent.press(screen.getByText(/^Use /));
        await waitFor(() => expect(mockReschedule).toHaveBeenCalled());
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByTestId('goal-new-date-suggestion')).toBeTruthy();
    });

    it('renders nothing while closed', () => {
        render(<GoalNewDateSheet goal={null} onClose={jest.fn()} />);
        expect(screen.queryByTestId('goal-new-date-overlay')).toBeNull();
    });
});
