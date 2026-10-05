/**
 * Activity screen: the WHOLE transaction row edits.
 *
 * Only the emoji + description used to be tappable, so tapping the pen or the
 * amount did nothing and people had to go through "…" -> Edit. The description,
 * amount and pen are now one edit Pressable; "…" is its own SIBLING button for
 * the overflow menu (not nested, so VoiceOver can still reach it).
 *
 * The presses here are on the pen and the amount, never the description, so
 * this fails against the old layout.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import { ActivityModal } from '../components/ActivityModal';
import type { ActivityItem } from '../hooks/useActivityFeed';

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
}));
// A host element that keeps its props (testID) so the pen can be pressed.
jest.mock('lucide-react-native', () => {
    const ReactLocal = require('react');
    return new Proxy(
        {},
        {
            get: (_target, name) =>
                name === '__esModule'
                    ? true
                    : (props: object) => ReactLocal.createElement(String(name), props),
        },
    );
});
// Stable references: ActivityModal keys an effect on getUncategorizedClusters,
// so a fresh jest.fn() per render would re-run it forever.
const mockRules = {
    categories: [],
    createRule: jest.fn(),
    applyRuleToHistory: jest.fn(),
    getUncategorizedClusters: jest.fn().mockResolvedValue([]),
};
jest.mock('../hooks/useTransactionRules', () => ({
    useTransactionRules: () => mockRules,
}));
// Feature gates read expo-constants, which cannot load under jest.
jest.mock('../lib/featureGates', () => ({ isFeatureInNav: () => true }));
jest.mock('../components/TidyUpSheet', () => ({ TidyUpSheet: () => null }));
jest.mock('../components/EditTransactionSheet', () => {
    const ReactLocal = require('react');
    const { Text: RNText } = require('react-native');
    return {
        EditTransactionSheet: ({
            visible,
            transaction,
        }: {
            visible: boolean;
            transaction: { description: string } | null;
        }) =>
            visible && transaction
                ? ReactLocal.createElement(RNText, { testID: 'edit-sheet' }, transaction.description)
                : null,
    };
});

const coffee: ActivityItem = {
    id: 'tx1',
    type: 'transaction',
    emoji: '☕',
    description: 'Blue Bottle',
    amount: -4.5,
    category: 'Food & Drink',
    created_at: '2026-09-20T10:00:00.000Z',
};

const goal: ActivityItem = {
    id: 'goal1',
    type: 'goal',
    emoji: '🎯',
    description: 'Holiday fund',
    amount: 25,
    category: null,
    created_at: '2026-09-21T10:00:00.000Z',
};

async function renderActivity(activities: ActivityItem[]) {
    const utils = render(
        <ActivityModal
            visible
            onClose={jest.fn()}
            activities={activities}
            categorySpending={[]}
            currencySymbol="£"
            currencyCode="GBP"
            loading={false}
            error={null}
            onRetry={jest.fn()}
        />,
    );
    // Let the tidy-up cluster lookup settle so its state update lands inside act.
    await act(async () => {});
    return utils;
}

describe('ActivityModal row edit', () => {
    let alertSpy: jest.SpyInstance;

    beforeEach(() => {
        alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    });

    afterEach(() => {
        alertSpy.mockRestore();
    });

    it('opens the edit sheet when the pen is tapped', async () => {
        const { getByTestId, queryByTestId } = await renderActivity([coffee]);
        expect(queryByTestId('edit-sheet')).toBeNull();

        fireEvent.press(getByTestId('activity-row-edit-tx1'));

        expect(getByTestId('edit-sheet').props.children).toBe('Blue Bottle');
    });

    it('opens the edit sheet when the amount is tapped', async () => {
        const { getByText, getByTestId } = await renderActivity([coffee]);

        fireEvent.press(getByText(/4\.50/));

        expect(getByTestId('edit-sheet').props.children).toBe('Blue Bottle');
    });

    it('opens the edit sheet when anywhere on the row is tapped', async () => {
        const { getByTestId } = await renderActivity([coffee]);

        fireEvent.press(getByTestId('activity-row-tx1'));

        expect(getByTestId('edit-sheet').props.children).toBe('Blue Bottle');
    });

    it('opens the overflow menu, not the edit sheet, when "…" is tapped', async () => {
        const { getByTestId, queryByTestId } = await renderActivity([coffee]);

        fireEvent.press(getByTestId('activity-row-more-tx1'));

        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy.mock.calls[0][0]).toBe('Blue Bottle');
        expect(queryByTestId('edit-sheet')).toBeNull();
    });

    it('keeps "…" out of the edit target, so VoiceOver can reach both', async () => {
        const { getByTestId } = await renderActivity([coffee]);
        const row = getByTestId('activity-row-tx1');

        expect(getByTestId('activity-row-more-tx1')).toBeTruthy();
        expect(within(row).queryByTestId('activity-row-more-tx1')).toBeNull();
        // The pen is inside the edit target.
        expect(within(row).getByTestId('activity-row-edit-tx1')).toBeTruthy();
    });

    it('reads the description and the signed amount from the edit target', async () => {
        const { getByTestId } = await renderActivity([coffee]);
        const row = getByTestId('activity-row-tx1');

        expect(row.props.accessible).toBe(true);
        expect(row.props.accessibilityRole).toBe('button');
        expect(row.props.accessibilityLabel).toMatch(/^Edit Blue Bottle, -.*4\.50$/);
    });

    it('still offers Edit in the "…" menu', async () => {
        const { getByTestId } = await renderActivity([coffee]);

        fireEvent.press(getByTestId('activity-row-more-tx1'));
        const actions = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
        const edit = actions.find((a) => a.text === 'Edit');
        expect(edit).toBeDefined();

        act(() => edit!.onPress!());

        expect(getByTestId('edit-sheet').props.children).toBe('Blue Bottle');
    });

    it('does nothing when a goal or pot row is tapped', async () => {
        const { getByTestId, queryByTestId } = await renderActivity([goal]);

        expect(queryByTestId('activity-row-edit-goal1')).toBeNull();
        fireEvent.press(getByTestId('activity-row-goal1'));

        expect(queryByTestId('edit-sheet')).toBeNull();
        expect(alertSpy).not.toHaveBeenCalled();
    });

    it('leaves a goal or pot row as plain text so its description and amount are read', async () => {
        const { getByTestId, getByText } = await renderActivity([goal]);
        const row = getByTestId('activity-row-goal1');

        expect(row.props.accessible).toBe(false);
        expect(row.props.accessibilityRole).toBeUndefined();
        expect(row.props.accessibilityLabel).toBeUndefined();
        expect(getByText('Holiday fund')).toBeTruthy();
        expect(getByText(/25/)).toBeTruthy();
    });
});
