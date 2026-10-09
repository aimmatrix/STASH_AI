/**
 * Goals tab: Active / Date passed / Reached.
 *
 * Renders the pieces a user with a past-dated or reached goal sees (the paths
 * that crash for those users only, so nobody else would notice first), and pins
 * the one write: "New date" changes the date and nothing else.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), navigate: (...a: unknown[]) => mockNavigate(...a) }) }));
jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    return {
        __esModule: true,
        default: { View, createAnimatedComponent: (c: unknown) => c },
        useAnimatedStyle: () => ({}),
        useSharedValue: (v: number) => ({ value: v }),
        withTiming: (v: unknown) => v,
        Easing: { bezier: () => undefined },
    };
});

const mockUpdate = jest.fn();
const mockEq = jest.fn();
const mockSelect = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: { from: () => ({ update: (...a: unknown[]) => { mockUpdate(...a); return { eq: (...b: unknown[]) => { mockEq(...b); return { select: mockSelect }; } }; } }) },
}));
const mockInvalidate = jest.fn();
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: (...a: unknown[]) => mockInvalidate(...a) }));

import { GoalProgressCard } from '../components/GoalProgressCard';
import { GoalListTabs } from '../components/GoalListTabs';
import { ReachedGoalRow } from '../components/ReachedGoalRow';
import { rescheduleGoal } from '../lib/goals';
import type { Goal } from '../hooks/useGoals';

const baseGoal = {
    id: 'g1', user_id: 'u1', name: 'Glastonbury', emoji: '🎪',
    target_amount: 340, current_amount: 180, percentage: 53, currency_code: 'GBP',
    is_shared: false, is_top_goal: true, priority: 'high', created_at: '2026-05-01T10:00:00Z',
} as unknown as Goal;

describe('GoalProgressCard, date passed', () => {
    const passed = { ...baseGoal, target_date: '2026-06-28' } as Goal;

    it('shows the date it ended and one "New date" action, and no add button', () => {
        const onNewDate = jest.fn();
        render(<GoalProgressCard goal={passed} currencyCode="GBP" onNewDate={onNewDate} onAdd={jest.fn()} />);
        expect(screen.getByText(/28/)).toBeTruthy();
        fireEvent.press(screen.getByLabelText('New date: Glastonbury'), { stopPropagation: () => undefined });
        expect(onNewDate).toHaveBeenCalledTimes(1);
        expect(screen.queryByLabelText(/Add money to/)).toBeNull();
        expect(screen.queryByText('53%')).toBeNull();
    });

    it('does not offer "New date" to someone who does not own the goal', () => {
        render(<GoalProgressCard goal={passed} currencyCode="GBP" isOwner={false} onNewDate={jest.fn()} />);
        expect(screen.queryByLabelText(/New date/)).toBeNull();
    });

    it('a current goal keeps its percentage and add button, with no "New date"', () => {
        const current = { ...baseGoal, target_date: '2999-01-01' } as Goal;
        render(<GoalProgressCard goal={current} currencyCode="GBP" onNewDate={jest.fn()} onAdd={jest.fn()} />);
        expect(screen.getByText('53%')).toBeTruthy();
        expect(screen.getByLabelText('Add money to Glastonbury')).toBeTruthy();
        expect(screen.queryByLabelText(/New date/)).toBeNull();
    });

    it('a reached goal is never shown as passed, even with an old date', () => {
        const reached = { ...passed, current_amount: 340, percentage: 100 } as Goal;
        render(<GoalProgressCard goal={reached} currencyCode="GBP" onNewDate={jest.fn()} />);
        expect(screen.queryByLabelText(/New date/)).toBeNull();
    });
});

describe('ReachedGoalRow', () => {
    it('shows what was saved and opens the goal on tap', () => {
        const onPress = jest.fn();
        const goal = { ...baseGoal, name: 'AirPods', current_amount: 179, completed_at: '2026-08-14T09:00:00Z' } as Goal;
        render(<ReachedGoalRow goal={goal} currencyCode="GBP" first last onPress={onPress} />);
        expect(screen.getByText('AirPods')).toBeTruthy();
        expect(screen.getByText(/179/)).toBeTruthy();
        fireEvent.press(screen.getByRole('button'));
        expect(onPress).toHaveBeenCalledWith(goal);
    });

    it('still renders when the reached date is missing', () => {
        const goal = { ...baseGoal, completed_at: null } as unknown as Goal;
        render(<ReachedGoalRow goal={goal} currencyCode="GBP" first last onPress={jest.fn()} />);
        expect(screen.getByText('Glastonbury')).toBeTruthy();
    });
});

describe('GoalListTabs', () => {
    it('is hidden when there is nothing to switch to', () => {
        const { toJSON } = render(<GoalListTabs selected="active" passedCount={0} reachedCount={0} onSelect={jest.fn()} />);
        expect(toJSON()).toBeNull();
    });

    it('only lists tabs that have goals, with counts, and selects on tap', () => {
        const onSelect = jest.fn();
        render(<GoalListTabs selected="active" passedCount={2} reachedCount={0} onSelect={onSelect} />);
        expect(screen.getByText('Date passed')).toBeTruthy();
        expect(screen.getByText('2')).toBeTruthy();
        expect(screen.queryByText('Reached')).toBeNull();
        fireEvent.press(screen.getByText('Date passed'));
        expect(onSelect).toHaveBeenCalledWith('passed');
    });
});

describe('rescheduleGoal', () => {
    beforeEach(() => jest.clearAllMocks());

    it('writes only the date, then refreshes the dashboard', async () => {
        mockSelect.mockResolvedValue({ data: [{ id: 'g1' }], error: null });
        await expect(rescheduleGoal('g1', '2026-12-01')).resolves.toBe(true);
        expect(mockUpdate).toHaveBeenCalledWith({ target_date: '2026-12-01' });
        expect(mockEq).toHaveBeenCalledWith('id', 'g1');
        expect(mockInvalidate).toHaveBeenCalledWith('goal-rescheduled');
    });

    it('reports failure when the database rejects the write', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => undefined);
        mockSelect.mockResolvedValue({ data: null, error: { message: 'boom' } });
        await expect(rescheduleGoal('g1', '2026-12-01')).resolves.toBe(false);
        expect(mockInvalidate).not.toHaveBeenCalled();
    });

    it('reports failure when no row was changed (a write security rules skipped)', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => undefined);
        mockSelect.mockResolvedValue({ data: [], error: null });
        await expect(rescheduleGoal('someone-elses', '2026-12-01')).resolves.toBe(false);
        expect(mockInvalidate).not.toHaveBeenCalled();
    });
});

describe('GoalProgressCard, weekly figure', () => {
    it('shows the same weekly figure the goal screen coach does (rounded up, not to nearest)', () => {
        // £330 left, 265 days out: 38 weekly dates from today, £8.684… a week.
        // The coach says £8.69 (needs, so rounded up); the card must not say £8.68.
        const d = new Date();
        d.setDate(d.getDate() + 265);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const goal = { ...baseGoal, target_amount: 450, current_amount: 120, target_date: key } as Goal;
        render(<GoalProgressCard goal={goal} currencyCode="GBP" onAdd={jest.fn()} />);
        expect(screen.getByText(/£8\.69\/week/)).toBeTruthy();
        expect(screen.queryByText(/£8\.68/)).toBeNull();
    });
});

describe('GoalProgressCard, the one planning row', () => {
    beforeEach(() => mockNavigate.mockClear());
    const press = (label: RegExp) => fireEvent.press(screen.getByLabelText(label), { stopPropagation: () => undefined });

    it('a shared goal opens its group plan; tapping never routes to the chat', () => {
        const shared = { ...baseGoal, is_shared: true, target_date: '2999-01-01' } as Goal;
        render(<GoalProgressCard goal={shared} currencyCode="GBP" onAdd={jest.fn()} />);
        expect(screen.getByText('Group plan')).toBeTruthy();
        expect(screen.queryByText('Ask Atlas in group')).toBeNull();
        press(/Open the group plan for Glastonbury/);
        expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/(tabs)/goals/[id]', params: { id: 'g1', plan: '1' } });
        expect(JSON.stringify(mockNavigate.mock.calls)).not.toContain('goal-chat');
    });

    it('an undated shared goal still gets a planning row, with no invented weekly figure', () => {
        const undated = { ...baseGoal, is_shared: true, target_date: null } as unknown as Goal;
        render(<GoalProgressCard goal={undated} currencyCode="GBP" onAdd={jest.fn()} />);
        expect(screen.getByText('Choose your contribution and see the group plan')).toBeTruthy();
        expect(screen.queryByText(/\/week/)).toBeNull();
    });

    it('an undated personal goal offers a plan on its own screen', () => {
        const undated = { ...baseGoal, target_date: null } as unknown as Goal;
        render(<GoalProgressCard goal={undated} currencyCode="GBP" onAdd={jest.fn()} />);
        expect(screen.getByText('Pick an amount and see when you’d finish')).toBeTruthy();
        press(/Ask Atlas about Glastonbury/);
        expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/goals/g1');
    });

    it('a reached goal has no planning row', () => {
        const reached = { ...baseGoal, current_amount: 340, percentage: 100, is_shared: true, target_date: null } as unknown as Goal;
        render(<GoalProgressCard goal={reached} currencyCode="GBP" />);
        expect(screen.queryByText('Group plan')).toBeNull();
    });
});

