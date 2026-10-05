// The first screen can never be one you cannot leave. The old Welcome latched the
// goal you tapped so the row could light up for a beat; if the flow then failed to
// move on, that latch swallowed every further tap and users hammered a dead screen.
// It re-armed (0ca91616). The polished Welcome has no row latch, but it has the
// same class of risk: the primary button is disabled while the goal pager is being
// dragged, and a drag that never reports its end would leave it dead. It re-arms
// too, and a press that fails to move the flow on never deafens the screen.

import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { WelcomeScreen } from '../components/onboarding/plan/screens/WelcomeScreen';

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('../components/onboarding/plan/ui/GoalIllustration', () => ({ GoalIllustration: () => null }));
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({ useReducedMotion: () => false }));

const noop = () => {};
const welcome = (onStart: jest.Mock) => (
    <WelcomeScreen localeLabel="EN · £" onOpenLocale={noop} onStart={onStart} onLogIn={noop} />
);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('a press that fails to move the flow on does not deafen the screen', () => {
    // onStart that never advances: the trap this guards against.
    const onStart = jest.fn();
    const ui = render(welcome(onStart));

    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenLastCalledWith('last');

    // Still on the welcome screen, so the next press must count, with the goal now chosen.
    fireEvent.press(ui.getByRole('button', { name: 'Keep some money aside' }));
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(onStart).toHaveBeenCalledTimes(2);
    expect(onStart).toHaveBeenLastCalledWith('aside');
});

test('a drag that never reports its end does not leave Build my plan dead', () => {
    const onStart = jest.fn();
    const ui = render(welcome(onStart));
    const pager = ui.getByTestId('onboarding-goal-pager', { includeHiddenElements: true });

    // The drag starts and the system takes the touch: no end-drag, no momentum end.
    fireEvent(pager, 'scrollBeginDrag');
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(onStart).not.toHaveBeenCalled();

    act(() => { jest.advanceTimersByTime(2000); });
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(onStart).toHaveBeenCalledTimes(1);
});

test('a drag that ends normally re-arms at once, without waiting for the timeout', () => {
    const onStart = jest.fn();
    const ui = render(welcome(onStart));
    const pager = ui.getByTestId('onboarding-goal-pager', { includeHiddenElements: true });

    fireEvent(pager, 'scrollBeginDrag');
    fireEvent(pager, 'scrollEndDrag');
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(onStart).toHaveBeenCalledTimes(1);
});

test('leaving the screen cancels the pending re-arm', () => {
    const onStart = jest.fn();
    const ui = render(welcome(onStart));
    const pager = ui.getByTestId('onboarding-goal-pager', { includeHiddenElements: true });

    fireEvent(pager, 'scrollBeginDrag');
    ui.unmount();
    // The re-arm timer is cleared with the screen: nothing runs against an unmounted tree.
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    act(() => { jest.advanceTimersByTime(2000); });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(onStart).not.toHaveBeenCalled();
});
