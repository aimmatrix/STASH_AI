import React, { useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { KeyboardDone } from '../components/onboarding/plan/ui/KeyboardDone';
import { DateToReachScreen } from '../components/onboarding/plan/screens/DateToReachScreen';
import { addDaysIso, formatDayMonth } from '../lib/plan/planMath';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-native-community/slider', () => {
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    return (props: object) => <View {...props} testID="duration-slider" />;
});

test('Done is available while a keypad is open and dismisses without submitting', () => {
    const events: Record<string, () => void> = {};
    const addListener = Keyboard.addListener.bind(Keyboard);
    const listener = jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
        events[name] = callback as () => void;
        return addListener(name, callback);
    });
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    const ui = render(<KeyboardDone />);
    act(() => events[Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow']());
    fireEvent.press(ui.getByRole('button', { name: 'Done' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
    act(() => events[Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide']());
    expect(ui.queryByRole('button', { name: 'Done' })).toBeNull();
    ui.unmount();
    listener.mockRestore();
    dismiss.mockRestore();
});

test('sliding to two weeks changes both the date and the £400 weekly preview', () => {
    function Preview() {
        const [days, setDays] = useState(28);
        const endShort = formatDayMonth(addDaysIso('2026-09-12', days));
        return <DateToReachScreen currencySymbol="£" balance={400} days={days}
            onChangeWeeks={(weeks) => setDays(weeks * 7)} dateKicker="Planning period"
            dateBig={`${days / 7} weeks`} dateSub={`Ends ${endShort}`} endShort={endShort}
            onOpenDateSheet={jest.fn()} onNotSure={jest.fn()} onBack={jest.fn()} onContinue={jest.fn()} />;
    }
    const ui = render(<Preview />);
    fireEvent(ui.getByTestId('duration-slider'), 'valueChange', 2);
    expect(ui.getByText('26 September')).toBeTruthy();
    // The figure sits beside its label now, not inside a sentence.
    expect(ui.getByText('Each week before bills')).toBeTruthy();
    expect(ui.getByText(/£.*200/)).toBeTruthy();
});
