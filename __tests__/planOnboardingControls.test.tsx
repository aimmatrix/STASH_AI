import React from 'react';
import { Keyboard, Platform } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { KeyboardDone } from '../components/onboarding/plan/ui/KeyboardDone';
import { DateToReachScreen } from '../components/onboarding/plan/screens/DateToReachScreen';
import { HowSheet } from '../components/onboarding/plan/sheets/HowSheet';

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
    picked: false, dateBig: 'Friday 30 October', dateSub: 'in 36 days',
    onPickDate: jest.fn(), onNotSure: jest.fn(), onBack: jest.fn(), onContinue: jest.fn(), ...over,
});

// D18: one question with one answer. The weeks slider and its weekly preview
// are gone; until a date is picked, both the date row and the footer open the
// calendar, and "Not sure?" moves straight on with a four-week target. The
// question is about any money landing, not only a student loan.
test('Pick the date opens the sheet', () => {
    const props = dateProps();
    const ui = render(<DateToReachScreen {...props} />);
    expect(ui.getByText('When does your money land?')).toBeTruthy();
    expect(ui.queryByText(/loan/)).toBeNull();
    expect(ui.queryByText('Each week before bills')).toBeNull();

    // The date row and the footer button both read "Pick the date".
    const picks = ui.getAllByLabelText('Pick the date');
    expect(picks).toHaveLength(2);
    for (const pick of picks) fireEvent.press(pick);
    expect(props.onPickDate).toHaveBeenCalledTimes(2);
    expect(props.onContinue).not.toHaveBeenCalled();
});

test('Not sure advances with a four-week plan', () => {
    const props = dateProps();
    const ui = render(<DateToReachScreen {...props} />);
    fireEvent.press(ui.getByText('Not sure? Plan for the next 4 weeks'));
    expect(props.onNotSure).toHaveBeenCalledTimes(1);
});

test('a picked date shows it and Continue moves on', () => {
    const props = dateProps({ picked: true });
    const ui = render(<DateToReachScreen {...props} />);
    expect(ui.getByText('Friday 30 October')).toBeTruthy();
    expect(ui.getByText('in 36 days')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Continue'));
    expect(props.onContinue).toHaveBeenCalledTimes(1);
    fireEvent.press(ui.getByLabelText('Change the date'));
    expect(props.onPickDate).toHaveBeenCalledTimes(1);
});

// The reveal shows one number (D18), so its explanation is one sum ending on
// it: what you have, less what is due, left, divided by the days, each day.
// A daily row under "Each week" read as week ÷ days, which is not the sum.
describe('HowSheet', () => {
    const howProps = (over: Partial<React.ComponentProps<typeof HowSheet>> = {}) => ({
        visible: true, onClose: jest.fn(), balanceLabel: '£400', dueLabel: '−£120', leftLabel: '£280',
        daysLabel: '28 days', dailyLabel: '£10', onEditMoney: jest.fn(), onEditPayments: jest.fn(),
        onEditDate: jest.fn(), ...over,
    });

    it('explains the daily number only, top to bottom', () => {
        const ui = render(<HowSheet {...howProps()} />);
        for (const row of ['Money you have now', 'Upcoming payments', 'Left', 'Divided by', 'Each day']) {
            expect(ui.getByText(row)).toBeTruthy();
        }
        expect(ui.getByText('28 days')).toBeTruthy();
        expect(ui.getByText('£10')).toBeTruthy();
        expect(ui.queryByText('Each week')).toBeNull();
        expect(ui.queryByText('Your budget')).toBeNull();
        // The daily figure is floored to the penny, not the pound.
        expect(ui.queryByText(/nearest pound/)).toBeNull();
        expect(ui.getByText(/^Rounded down, never up\./)).toBeTruthy();
    });

    it('names a legacy kept-aside budget for what it is', () => {
        const ui = render(<HowSheet {...howProps({ keptAside: true })} />);
        expect(ui.getByText('Your budget')).toBeTruthy();
        expect(ui.queryByText('Money you have now')).toBeNull();
    });

    it('lets each input be changed in one tap', () => {
        const props = howProps();
        const ui = render(<HowSheet {...props} />);
        fireEvent.press(ui.getByText('Money you have now'));
        fireEvent.press(ui.getByText('Upcoming payments'));
        fireEvent.press(ui.getByText('Divided by'));
        expect(props.onEditMoney).toHaveBeenCalledTimes(1);
        expect(props.onEditPayments).toHaveBeenCalledTimes(1);
        expect(props.onEditDate).toHaveBeenCalledTimes(1);
    });
});
