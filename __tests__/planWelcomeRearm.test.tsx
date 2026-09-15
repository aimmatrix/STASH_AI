// The welcome screen latches the goal you picked so the row can light up for a
// beat before the next screen takes over. If the flow then fails to move on,
// that latch used to swallow every further tap in silence — the user hammers
// the button and concludes the app is broken. It re-arms now.

import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { WelcomeScreen } from '../components/onboarding/plan/screens/WelcomeScreen';

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// Animations on: the re-arm only exists on the animated path. (Reduce-motion
// calls onStart straight from the press, so it was never affected.)
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({ useReducedMotion: () => false }));

const noop = () => {};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('a tap that fails to move the flow on does not deafen the screen', () => {
    // onStart that never advances — the trap this guards against.
    const onStart = jest.fn();
    const ui = render(
        <WelcomeScreen localeLabel="EN · £" onOpenLocale={noop} onStart={onStart} onLogIn={noop} />,
    );

    fireEvent.press(ui.getByRole('button', { name: 'Make my money last' }));
    act(() => { jest.advanceTimersByTime(200); });
    expect(onStart).toHaveBeenCalledTimes(1);

    // Still on the welcome screen, so the next press must count.
    act(() => { jest.advanceTimersByTime(1500); });
    fireEvent.press(ui.getByRole('button', { name: 'Keep some money aside' }));
    act(() => { jest.advanceTimersByTime(200); });

    expect(onStart).toHaveBeenCalledTimes(2);
    expect(onStart).toHaveBeenLastCalledWith('aside');
});

test('the lit row still swallows a double-tap inside the acknowledgement beat', () => {
    const onStart = jest.fn();
    const ui = render(
        <WelcomeScreen localeLabel="EN · £" onOpenLocale={noop} onStart={onStart} onLogIn={noop} />,
    );

    fireEvent.press(ui.getByRole('button', { name: 'Feel in control' }));
    fireEvent.press(ui.getByRole('button', { name: 'Feel in control' }));
    act(() => { jest.advanceTimersByTime(200); });

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledWith('control');
});

test('leaving the screen cancels the pending work', () => {
    const onStart = jest.fn();
    const ui = render(
        <WelcomeScreen localeLabel="EN · £" onOpenLocale={noop} onStart={onStart} onLogIn={noop} />,
    );

    fireEvent.press(ui.getByRole('button', { name: 'Make my money last' }));
    ui.unmount();
    act(() => { jest.advanceTimersByTime(2000); });

    expect(onStart).not.toHaveBeenCalled();
});
