import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { WelcomeScreen } from '../components/onboarding/plan/screens/WelcomeScreen';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/onboarding/plan/ui/GoalIllustration', () => ({ GoalIllustration: () => null }));
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({ useReducedMotion: () => true }));

const props = () => ({ localeLabel: 'EN · £', onOpenLocale: jest.fn(), onStart: jest.fn(), onLogIn: jest.fn() });

test('browsing goals does not start a plan; the primary action uses the visible goal', () => {
    const callbacks = props();
    const ui = render(<WelcomeScreen {...callbacks} />);
    fireEvent.press(ui.getByRole('button', { name: 'Next goal' }));
    expect(callbacks.onStart).not.toHaveBeenCalled();
    expect(ui.getByRole('header', { name: 'Keep some money aside' })).toBeTruthy();
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(callbacks.onStart).toHaveBeenCalledWith('aside');
});

test('every goal is reachable without swiping, and login and locale stay available', () => {
    const callbacks = props();
    const ui = render(<WelcomeScreen {...callbacks} />);
    fireEvent.press(ui.getByRole('button', { name: 'Feel in control' }));
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(callbacks.onStart).toHaveBeenLastCalledWith('control');
    fireEvent.press(ui.getByRole('button', { name: 'Make my money last' }));
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(callbacks.onStart).toHaveBeenLastCalledWith('last');
    fireEvent.press(ui.getByRole('link', { name: 'Log in' }));
    fireEvent.press(ui.getByRole('button', { name: 'Language and currency' }));
    expect(callbacks.onLogIn).toHaveBeenCalledTimes(1);
    expect(callbacks.onOpenLocale).toHaveBeenCalledTimes(1);
});


test('a completed swipe commits the goal at the snapped page', () => {
    const callbacks = props();
    const ui = render(<WelcomeScreen {...callbacks} />);
    const pager = ui.getByTestId('onboarding-goal-pager', { includeHiddenElements: true });
    fireEvent(pager, 'scrollBeginDrag');
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(callbacks.onStart).not.toHaveBeenCalled();
    const width = 390;
    fireEvent(pager, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: width * 2 } } });
    fireEvent.press(ui.getByRole('button', { name: 'Build my plan' }));
    expect(callbacks.onStart).toHaveBeenCalledWith('control');
});
