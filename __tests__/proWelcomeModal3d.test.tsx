import React from 'react';
import { act, render } from '@testing-library/react-native';

import { ProWelcomeModal } from '../components/pro/ProWelcomeModal';

let mockReducedMotion = false;
const mockHaptic = jest.fn();
const mockRemove = jest.fn();
const mockAddListener = jest.fn((_cb: unknown) => ({ remove: mockRemove }));

jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/haptics', () => ({ hapticSuccess: () => mockHaptic() }));
const mockSetInterval = jest.fn();
// Stand-in for the shake detector's own rate (the real module pulls in native haptics).
jest.mock('../lib/shakeDetector', () => ({ SAMPLE_INTERVAL_MS: 50 }));
jest.mock('expo-sensors', () => ({
    Accelerometer: { setUpdateInterval: (ms: number) => mockSetInterval(ms), addListener: (cb: unknown) => mockAddListener(cb) },
}));
jest.mock('react-native-reanimated', () => {
    const React = jest.requireActual('react');
    const RN = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: { View: RN.View, Text: RN.Text, createAnimatedComponent: (c: unknown) => c },
        cancelAnimation: jest.fn(),
        Easing: { linear: jest.fn(), in: jest.fn(), out: jest.fn(), quad: jest.fn(), cubic: jest.fn() },
        runOnJS: (callback: unknown) => callback,
        useReducedMotion: () => mockReducedMotion,
        useSharedValue: (value: number) => React.useRef({ value }).current,
        useAnimatedStyle: (callback: () => unknown) => callback(),
        useAnimatedProps: (callback: () => unknown) => callback(),
        withTiming: (to: number) => to,
        withDelay: (_ms: number, v: unknown) => v,
        withRepeat: (v: unknown) => v,
    };
});

const props = {
    visible: true,
    firstName: 'Alex',
    avatarUrl: null,
    initial: 'A',
    onDismiss: jest.fn(),
};

beforeEach(() => {
    jest.useFakeTimers();
    mockReducedMotion = false;
    mockHaptic.mockClear();
    mockRemove.mockClear();
    mockAddListener.mockClear();
});
afterEach(() => jest.useRealTimers());

it('renders the welcome, buzzes once when the ring closes, and stops listening to tilt on close', () => {
    const screen = render(<ProWelcomeModal {...props} />);
    expect(screen.getByText('Explore Stash Pro')).toBeTruthy();
    expect(screen.getByText('Continue to dashboard')).toBeTruthy();
    // The coin is decorative (hidden from screen readers) but carries the initial.
    expect(screen.getAllByText('A', { includeHiddenElements: true }).length).toBeGreaterThan(0);

    expect(mockHaptic).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(1200); });
    expect(mockHaptic).toHaveBeenCalledTimes(1);

    expect(mockAddListener).toHaveBeenCalledTimes(1);
    // The sensor rate is global; it must stay at the shake detector's rate.
    expect(mockSetInterval).toHaveBeenCalledWith(50);
    screen.rerender(<ProWelcomeModal {...props} visible={false} />);
    expect(mockRemove).toHaveBeenCalledTimes(1);
});

it('reduced motion: settled frame, immediate haptic, no tilt sensor', () => {
    mockReducedMotion = true;
    const screen = render(<ProWelcomeModal {...props} plan="lifetime" />);
    expect(mockHaptic).toHaveBeenCalledTimes(1);
    expect(mockAddListener).not.toHaveBeenCalled();
    expect(screen.getByText('Stash Pro is yours for good. Nothing renews.')).toBeTruthy();
});

it('a closed modal schedules no haptic', () => {
    render(<ProWelcomeModal {...props} visible={false} />);
    act(() => { jest.runOnlyPendingTimers(); });
    expect(mockHaptic).not.toHaveBeenCalled();
});
