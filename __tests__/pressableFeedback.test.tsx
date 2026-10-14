/**
 * The app-wide Pressable must paint its pressed dim WHILE the finger is down.
 *
 * It used to carry `unstable_pressDelay={65}`, which maps to Pressability's
 * `delayPressIn`. That defers _activate() (and so onPressIn, and so the dim)
 * behind a timer, so any tap shorter than the delay released while still in
 * RESPONDER_INACTIVE_PRESS_IN — RN then ran _activate() and _deactivate()
 * back-to-back at RELEASE, and _deactivate defers onPressOut by
 * minPressDuration (130ms). onPress still fired, but the only feedback landed
 * after the finger was already up, so a fast tap read as a dead button.
 *
 * Timers are faked and never advanced: anything asserted here has to happen in
 * the same tick as the touch, which is exactly what a delay would break.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from '../components/Pressable';

jest.mock('../lib/i18n/translationStore', () => ({
    ...jest.requireActual('../lib/i18n/translationStore'), translateUiString: (s: string) => s }));

// Pressability calls event.persist(), reads nativeEvent for the touch point, and
// keeps event.currentTarget as its responder id — it drops RESPONDER_RELEASE
// outright when that id is null, and measures the press rect through its
// .measure(). A no-op measure leaves the rect unset, which is fine here: nothing
// below moves the touch.
const touch = () => ({
    persist: () => {},
    currentTarget: { measure: () => {} },
    nativeEvent: { pageX: 10, pageY: 10, touches: [], changedTouches: [] },
});

const flatten = (style: unknown): ViewStyle =>
    (StyleSheet.flatten(style as StyleProp<ViewStyle>) ?? {}) as ViewStyle;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('Pressable press feedback', () => {
    it('dims in the same tick as the touch, with no timer advanced', () => {
        const onPressIn = jest.fn();
        const { getByTestId } = render(
            <Pressable testID="btn" style={{ backgroundColor: 'red' }} onPressIn={onPressIn}>
                <View />
            </Pressable>,
        );

        expect(flatten(getByTestId('btn').props.style).opacity).toBeUndefined();

        fireEvent(getByTestId('btn'), 'responderGrant', touch());

        // A press delay would leave both of these unsatisfied until a timer ran.
        expect(onPressIn).toHaveBeenCalledTimes(1);
        expect(flatten(getByTestId('btn').props.style).opacity).toBe(0.7);
    });

    it('still fires onPress for a tap too fast to outlast a delay', () => {
        const onPress = jest.fn();
        const { getByTestId } = render(
            <Pressable testID="btn" style={{ backgroundColor: 'red' }} onPress={onPress}>
                <View />
            </Pressable>,
        );

        fireEvent(getByTestId('btn'), 'responderGrant', touch());
        fireEvent(getByTestId('btn'), 'responderRelease', touch());

        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('does not fire onPress when a scroll steals the responder, and clears the dim', () => {
        const onPress = jest.fn();
        const { getByTestId } = render(
            <Pressable testID="btn" style={{ backgroundColor: 'red' }} onPress={onPress}>
                <View />
            </Pressable>,
        );

        fireEvent(getByTestId('btn'), 'responderGrant', touch());
        expect(flatten(getByTestId('btn').props.style).opacity).toBe(0.7);

        // What a scroll drag actually does: RESPONDER_TERMINATED. This, not a
        // press delay, is what keeps a scroll from firing the button.
        fireEvent(getByTestId('btn'), 'responderTerminate', touch());
        // onPressOut is deferred by minPressDuration (130ms), so the dim only
        // clears once that lands.
        act(() => jest.advanceTimersByTime(200));

        expect(onPress).not.toHaveBeenCalled();
        expect(flatten(getByTestId('btn').props.style).opacity).toBeUndefined();
    });

    it('leaves function-style callers to own their pressed state (no default dim)', () => {
        const { getByTestId } = render(
            <Pressable testID="btn" style={({ pressed }) => ({ opacity: pressed ? 0.2 : 1 })}>
                <View />
            </Pressable>,
        );

        fireEvent(getByTestId('btn'), 'responderGrant', touch());

        expect(flatten(getByTestId('btn').props.style).opacity).toBe(0.2);
    });
});
