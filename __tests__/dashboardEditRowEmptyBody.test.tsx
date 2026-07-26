/**
 * Edit mode must never show a nameless empty widget row (2026-07-24).
 *
 * `renderDashboardWidget` returns a mounted ELEMENT, which is truthy even when
 * the component's own render returns null — so a visible widget that self-hides
 * on no data (FirstWinsCard once every win is done, ReviewTransactionsBtn at
 * zero) produced a dashed box with a drag handle, a remove button, and nothing
 * inside it to say what it was.
 *
 * DashboardEditRow now measures its body and swaps in the registry placeholder
 * at height 0. These tests drive that measurement directly via onLayout.
 */
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { View } from 'react-native';
import { Text } from '../components/Text';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(async () => {}) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-gesture-handler', () => ({
    Gesture: { Pan: () => ({
        activateAfterLongPress: () => ({ onStart: () => ({ onUpdate: () => ({ onFinalize: () => ({}) }) }) }),
    }) },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
}));

import { DashboardEditRow } from '../components/DashboardEditRow';

const noop = () => {};
const sharedValue = <T,>(value: T) => ({ value }) as never;

function renderRow(opts: { content: React.ReactNode; fallback?: React.ReactNode; isGhost?: boolean }) {
    return render(
        <DashboardEditRow
            id="firstWins"
            content={opts.content}
            fallback={opts.fallback}
            isGhost={opts.isGhost ?? false}
            ghostLocked={false}
            widgetName="Getting started"
            animate={false}
            isActive={false}
            draggingId={sharedValue<string | null>(null)}
            dragY={sharedValue(0)}
            onMeasure={noop}
            onDragBegin={noop}
            onDragMove={noop}
            onDragEnd={noop}
            onSettleDone={noop}
            onToggleHidden={noop}
            onLockedPress={noop}
        />,
    );
}

/** The row's body wrapper is the only View carrying an onLayout under the header. */
function layoutBody(utils: ReturnType<typeof render>, height: number) {
    const target = utils.UNSAFE_getAllByType(View).find((n) => typeof n.props.onLayout === 'function'
        && n.props.children !== undefined
        && n.props.style === undefined);
    fireEvent(target!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } });
}

const Placeholder = <Text>Getting started</Text>;

describe('dashboard edit row', () => {
    it('shows the registry placeholder when the widget body paints nothing', () => {
        const utils = renderRow({ content: <View />, fallback: Placeholder });
        expect(utils.queryByText('Getting started')).toBeNull();

        layoutBody(utils, 0);

        expect(utils.queryByText('Getting started')).not.toBeNull();
    });

    it('leaves a widget that paints normally alone', () => {
        const utils = renderRow({
            content: <Text>Live card</Text>,
            fallback: Placeholder,
        });

        layoutBody(utils, 120);

        expect(utils.queryByText('Live card')).not.toBeNull();
        expect(utils.queryByText('Getting started')).toBeNull();
    });

    it('drops the placeholder again once the widget has something to show', () => {
        const utils = renderRow({ content: <View />, fallback: Placeholder });
        layoutBody(utils, 0);
        expect(utils.queryByText('Getting started')).not.toBeNull();

        // The body stays mounted under the placeholder, so a later non-zero
        // measurement is what un-does the swap — no remount required.
        layoutBody(utils, 96);

        expect(utils.queryByText('Getting started')).toBeNull();
    });
});
