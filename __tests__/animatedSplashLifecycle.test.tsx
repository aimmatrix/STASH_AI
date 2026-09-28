import React from 'react';
import { AnimatedSplashScreen, SPLASH_QUICK_MS, SPLASH_TOTAL_MS } from '../components/AnimatedSplashScreen';
import { act, render } from '@testing-library/react-native';

let mockReducedMotion = false;
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('react-native-reanimated', () => {
    const React = jest.requireActual('react');
    const RN = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: { View: RN.View, Image: RN.Image },
        cancelAnimation: jest.fn(),
        Easing: { linear: jest.fn() },
        Extrapolation: { CLAMP: 'clamp' },
        ReduceMotion: { Never: 'never' },
        interpolate: () => 1,
        runOnJS: (callback: unknown) => callback,
        useReducedMotion: () => mockReducedMotion,
        useSharedValue: (value: number) => React.useRef({ value }).current,
        useAnimatedStyle: (callback: () => unknown) => callback(),
        // Intentionally drop completion, as can happen during native startup.
        withTiming: () => 1,
    };
});

beforeEach(() => { jest.useFakeTimers(); mockReducedMotion = false; });
afterEach(() => jest.useRealTimers());

it('exits through the fallback with the latest callback without restarting on rerender', () => {
    const original = jest.fn();
    const latest = jest.fn();
    const screen = render(<AnimatedSplashScreen onFinish={original} />);
    act(() => { jest.advanceTimersByTime(1000); });
    screen.rerender(<AnimatedSplashScreen onFinish={latest} />);
    act(() => { jest.advanceTimersByTime(SPLASH_TOTAL_MS + 250 - 1000); });
    expect(original).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
    screen.unmount();
});

it('uses a short static presentation for reduced motion and cancels on unmount', () => {
    mockReducedMotion = true;
    const finish = jest.fn();
    const screen = render(<AnimatedSplashScreen onFinish={finish} />);
    act(() => { jest.advanceTimersByTime(700); });
    expect(finish).toHaveBeenCalledTimes(1);
    screen.unmount();
    const abandoned = jest.fn();
    render(<AnimatedSplashScreen onFinish={abandoned} />).unmount();
    act(() => { jest.runOnlyPendingTimers(); });
    expect(abandoned).not.toHaveBeenCalled();
});

it("mode 'quick' finishes on the short static presentation", () => {
    const finish = jest.fn();
    const screen = render(<AnimatedSplashScreen onFinish={finish} mode="quick" />);
    act(() => { jest.advanceTimersByTime(SPLASH_QUICK_MS + 250); });
    expect(finish).toHaveBeenCalledTimes(1);
    screen.unmount();
});

it("mode 'pending' never finishes on its own, then runs the full animation once switched to 'full'", () => {
    const finish = jest.fn();
    const screen = render(<AnimatedSplashScreen onFinish={finish} mode="pending" />);
    act(() => { jest.advanceTimersByTime(10000); });
    expect(finish).not.toHaveBeenCalled();

    screen.rerender(<AnimatedSplashScreen onFinish={finish} mode="full" />);
    act(() => { jest.advanceTimersByTime(SPLASH_TOTAL_MS + 250); });
    expect(finish).toHaveBeenCalledTimes(1);
    screen.unmount();
});

it("mode 'pending' switched to 'quick' finishes on the short static presentation", () => {
    const finish = jest.fn();
    const screen = render(<AnimatedSplashScreen onFinish={finish} mode="pending" />);
    act(() => { jest.advanceTimersByTime(5000); });
    expect(finish).not.toHaveBeenCalled();

    screen.rerender(<AnimatedSplashScreen onFinish={finish} mode="quick" />);
    act(() => { jest.advanceTimersByTime(700); });
    expect(finish).toHaveBeenCalledTimes(1);
    screen.unmount();
});
