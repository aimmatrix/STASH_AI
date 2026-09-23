import React from 'react';
import { Keyboard, Platform } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { KeyboardDone } from '../components/onboarding/plan/ui/KeyboardDone';
import { DateToReachScreen } from '../components/onboarding/plan/screens/DateToReachScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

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

const dateProps = (over: Partial<React.ComponentProps<typeof DateToReachScreen>> = {}) => ({
    picked: false, dateBig: '5 October 2026', dateSub: 'Monday · in 12 days',
    onPickDate: jest.fn(), onNotSure: jest.fn(), onBack: jest.fn(), onContinue: jest.fn(), ...over,
});

// D18: one question with one answer. The weeks slider and its weekly preview
// are gone; until a date is picked, both the panel and the footer open the
// calendar, and "I'm not sure" moves straight on with a four-week target.
test('Pick the date opens the sheet', () => {
    const props = dateProps();
    const ui = render(<DateToReachScreen {...props} />);
    expect(ui.getByText('When does your next student loan land?')).toBeTruthy();
    expect(ui.queryByText('Each week before bills')).toBeNull();

    // The panel and the footer button both read "Pick the date".
    const picks = ui.getAllByLabelText('Pick the date');
    expect(picks).toHaveLength(2);
    for (const pick of picks) fireEvent.press(pick);
    expect(props.onPickDate).toHaveBeenCalledTimes(2);
    expect(props.onContinue).not.toHaveBeenCalled();
});

test("I'm not sure advances", () => {
    const props = dateProps();
    const ui = render(<DateToReachScreen {...props} />);
    fireEvent.press(ui.getByText("I'm not sure"));
    expect(props.onNotSure).toHaveBeenCalledTimes(1);
});

test('a picked date shows it and Continue moves on', () => {
    const props = dateProps({ picked: true });
    const ui = render(<DateToReachScreen {...props} />);
    expect(ui.getByText('5 October 2026')).toBeTruthy();
    expect(ui.getByText('Monday · in 12 days')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Continue'));
    expect(props.onContinue).toHaveBeenCalledTimes(1);
    fireEvent.press(ui.getByLabelText('Change the date'));
    expect(props.onPickDate).toHaveBeenCalledTimes(1);
});
