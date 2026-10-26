/**
 * Goals tab on a wide screen (an unfolded foldable, an iPad).
 *
 * From Home's wide width the goal at the top of the Active list moves into a
 * fixed left column (components/GoalHeroPane) with its one "Add money to …"
 * button, the rest list on the right, and the floating + becomes a quiet
 * "New goal" row. Phones keep the one list and the floating button.
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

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
jest.mock('react-native-svg', () => {
    const { View } = require('react-native');
    return { __esModule: true, default: View, Circle: View };
});
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
const mockNavigate = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush, navigate: (...a: unknown[]) => mockNavigate(...a), setParams: jest.fn() }),
    useLocalSearchParams: () => ({}),
}));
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

// ── The screen's neighbours: data, auth and the sheets it owns ──
let mockWide = false;
jest.mock('../hooks/useWideLayout', () => ({ HOME_WIDE_MIN_WIDTH: 900, useWideLayout: () => mockWide }));
let mockGoals: unknown[] = [];
const mockSetTopGoal = jest.fn();
jest.mock('../hooks/useGoals', () => ({
    useGoals: () => ({
        goals: mockGoals, loading: false, refreshing: false, currencySymbol: '£', currencyCode: 'GBP',
        refetch: jest.fn(), addSavings: jest.fn(), setTopGoal: mockSetTopGoal,
    }),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
// The name lookup never answers here: the title is not under test.
jest.mock('../lib/supabase', () => ({
    supabase: { from: () => ({ select: () => ({ eq: () => ({ single: () => new Promise(() => undefined) }) }) }) },
}));
jest.mock('../lib/goals', () => ({ GOALS_CHANGED_EVENT: 'goals-changed' }));
jest.mock('../lib/goalPlans', () => ({ fetchGoalPlans: () => Promise.resolve(new Map()) }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: () => Promise.resolve(0) }));
jest.mock('../lib/subscription', () => ({ canCreateGoal: () => Promise.resolve(true), FREE_LIMITS: { goals: 3 } }));
jest.mock('../lib/goalSharing', () => ({ promptConvertToShared: jest.fn() }));
jest.mock('../hooks/useFeatureNudge', () => ({ useFeatureNudge: () => ({ visible: false, markActed: jest.fn(), dismiss: jest.fn() }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));
jest.mock('@gorhom/bottom-sheet', () => ({ BottomSheetModalProvider: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../app/join-goal/[code]', () => ({ PENDING_INVITE_KEY: 'pending-invite' }));
jest.mock('../components/AddSavingsBottomSheet', () => {
    const { forwardRef, useImperativeHandle } = jest.requireActual('react');
    return { AddSavingsBottomSheet: forwardRef((_: unknown, ref: unknown) => { useImperativeHandle(ref, () => ({ open: mockOpenAddSavings })); return null; }) };
});
const mockOpenAddSavings = jest.fn();
jest.mock('../components/JoinGoalSheet', () => {
    const { forwardRef } = jest.requireActual('react');
    return { JoinGoalSheet: forwardRef(() => null) };
});
jest.mock('../components/ProPaywallModal', () => ({ ProPaywallModal: () => null }));
jest.mock('../components/GoalNewDateSheet', () => ({ GoalNewDateSheet: () => null }));
jest.mock('../components/EventRecapCard', () => ({ EventRecapCard: () => null }));
jest.mock('../components/GoalPaceRiskCard', () => ({ GoalPaceRiskCard: () => null }));
jest.mock('../components/FeatureNudgeCard', () => ({ FeatureNudgeCard: () => null }));
jest.mock('../components/skeletons/GoalsListSkeleton', () => () => null);

import GoalsScreen from '../app/(tabs)/goals/index';
import { GoalHeroPane } from '../components/GoalHeroPane';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { WIDE_GOALS_TRANSLATIONS, WIDE_GOALS_UI_STRINGS } from '../constants/i18n/wideGoalsStrings';
import type { Goal } from '../hooks/useGoals';

const goal = (over: Partial<Goal>) => ({
    user_id: 'u1', emoji: '🎯', currency_code: 'GBP', is_shared: false, is_top_goal: false,
    priority: 'medium', created_at: '2026-05-01T10:00:00Z', target_date: null, completed_at: null,
    ...over,
}) as unknown as Goal;

const interrail = goal({ id: 'g1', name: 'Interrail', emoji: '🎒', target_amount: 600, current_amount: 340, percentage: 57, priority: 'high', is_top_goal: true, target_date: '2999-12-31' });
const laptop = goal({ id: 'g2', name: 'Laptop fund', target_amount: 450, current_amount: 120, percentage: 27 });
const headphones = goal({ id: 'g3', name: 'New headphones', target_amount: 150, current_amount: 85, percentage: 57 });

beforeEach(() => {
    jest.clearAllMocks();
    mockWide = false;
    mockGoals = [laptop, interrail, headphones];
});

describe('GoalHeroPane', () => {
    it('shows what is saved, what is left and the date, and adds money to this goal', () => {
        const onAdd = jest.fn();
        render(<GoalHeroPane goal={interrail} currencyCode="GBP" onPress={jest.fn()} onAdd={onAdd} onSetTopGoal={jest.fn()} />);
        expect(screen.getByText('Interrail')).toBeTruthy();
        expect(screen.getByLabelText('£340.00 of £600.00')).toBeTruthy();
        expect(screen.getByText('57%')).toBeTruthy();
        expect(screen.getByText(/£260\.00 to go/)).toBeTruthy();
        expect(screen.getByText(/days · /)).toBeTruthy();
        fireEvent.press(screen.getByLabelText('Add money to Interrail'));
        expect(onAdd).toHaveBeenCalledTimes(1);
    });

    it('opens the goal from its name and Atlas from its plan row', () => {
        const onPress = jest.fn();
        render(<GoalHeroPane goal={interrail} currencyCode="GBP" onPress={onPress} onAdd={jest.fn()} onSetTopGoal={jest.fn()} />);
        fireEvent.press(screen.getByLabelText('Interrail. Tap to view goal details'));
        expect(onPress).toHaveBeenCalledTimes(1);
        fireEvent.press(screen.getByLabelText('Ask Atlas about Interrail'));
        expect(mockNavigate).toHaveBeenCalledTimes(1);
    });

    it('offers the star to make it the top goal when it is not, and only to its owner', () => {
        const onSetTopGoal = jest.fn();
        const { rerender } = render(<GoalHeroPane goal={laptop} currencyCode="GBP" onPress={jest.fn()} onAdd={jest.fn()} onSetTopGoal={onSetTopGoal} />);
        fireEvent.press(screen.getByLabelText('Set Laptop fund as top goal'), { stopPropagation: () => undefined });
        expect(onSetTopGoal).toHaveBeenCalledTimes(1);
        rerender(<GoalHeroPane goal={laptop} currencyCode="GBP" isOwner={false} onPress={jest.fn()} onAdd={jest.fn()} onSetTopGoal={onSetTopGoal} />);
        expect(screen.queryByLabelText('Set Laptop fund as top goal')).toBeNull();
    });
});

describe('Goals screen', () => {
    it('on a phone keeps one list with every goal and the floating create button', () => {
        render(<GoalsScreen />);
        expect(screen.queryByTestId('goals-wide-left')).toBeNull();
        expect(screen.getAllByText('Interrail')).toHaveLength(1);
        expect(screen.getByText('Laptop fund')).toBeTruthy();
        expect(screen.getByLabelText('Create a goal')).toBeTruthy();
        expect(screen.queryByText('New goal')).toBeNull();
    });

    it('on a wide screen holds the top goal on the left and lists the rest on the right', () => {
        mockWide = true;
        render(<GoalsScreen />);
        const left = screen.getByTestId('goals-wide-left');
        // The high-priority, dated goal is the top of the list, so it is the one on the left …
        expect(within(left).getByText('Interrail')).toBeTruthy();
        // … and it is not listed again on the right.
        expect(screen.getAllByText('Interrail')).toHaveLength(1);
        expect(within(left).queryByText('Laptop fund')).toBeNull();
        expect(screen.getByText('Laptop fund')).toBeTruthy();
        expect(screen.getByText('New headphones')).toBeTruthy();
        // Add money sits at the foot of the left column; creating a goal is the quiet row, not a floating button.
        expect(within(left).getByLabelText('Add money to Interrail')).toBeTruthy();
        expect(screen.getByText('New goal')).toBeTruthy();
        expect(screen.getAllByLabelText('Create a goal')).toHaveLength(1);
        fireEvent.press(within(left).getByLabelText('Add money to Interrail'));
        expect(mockOpenAddSavings).toHaveBeenCalledWith(interrail);
    });

    it('on a wide screen with one goal says how to add another', () => {
        mockWide = true;
        mockGoals = [interrail];
        render(<GoalsScreen />);
        expect(within(screen.getByTestId('goals-wide-left')).getByText('Interrail')).toBeTruthy();
        expect(screen.getByText('No other goals yet. Tap New goal to start one.')).toBeTruthy();
        expect(screen.getByText('New goal')).toBeTruthy();
    });

    it('on a wide screen with no goals puts Create a goal on the left', () => {
        mockWide = true;
        mockGoals = [];
        render(<GoalsScreen />);
        const left = screen.getByTestId('goals-wide-left');
        expect(within(left).getByText('No goals yet')).toBeTruthy();
        expect(within(left).getByLabelText('Create a goal')).toBeTruthy();
        expect(screen.getByText('Saving with friends? Tap Join to add a shared goal.')).toBeTruthy();
        expect(screen.queryByText('New goal')).toBeNull();
    });
});

describe('wide goals strings', () => {
    it.each(SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en'))('are all translated (%s), keeping {amount}', (code) => {
        const dict = WIDE_GOALS_TRANSLATIONS[code] ?? {};
        for (const src of WIDE_GOALS_UI_STRINGS) expect({ src, ok: !!dict[src] }).toEqual({ src, ok: true });
        expect(dict['{amount} to go']).toContain('{amount}');
    });
});
