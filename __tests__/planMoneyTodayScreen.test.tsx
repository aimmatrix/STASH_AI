import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { MoneyTodayScreen } from '../components/onboarding/plan/screens/MoneyTodayScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const props = (over: Partial<React.ComponentProps<typeof MoneyTodayScreen>> = {}) => ({
    currencySymbol: '£', currencyCode: 'GBP', onOpenLocale: jest.fn(),
    goal: 'last' as const, budgetText: undefined, budget: null,
    buildBudget: false, onChooseBuilder: jest.fn(), onChangeBudget: jest.fn(),
    balanceText: '', onChangeBalance: jest.fn(), balance: null, refused: false,
    onOpenAddUp: jest.fn(), onBack: jest.fn(), onContinue: jest.fn(), ...over,
});

test('the budget question does not exist until the balance parses', () => {
    const ui = render(<MoneyTodayScreen {...props()} />);
    expect(ui.queryByText('Do you already have a budget?')).toBeNull();

    ui.rerender(<MoneyTodayScreen {...props({ balanceText: '640', balance: 640, budget: 640 })} />);
    expect(ui.getByText('Do you already have a budget?')).toBeTruthy();
});

test('adding it up is a link beside the field, not a button of its own', () => {
    const onOpenAddUp = jest.fn();
    const ui = render(<MoneyTodayScreen {...props({ onOpenAddUp })} />);
    fireEvent.press(ui.getByLabelText('Help me add it up'));
    expect(onOpenAddUp).toHaveBeenCalledTimes(1);
});

// The currency is guessed from the device region, so it is wrong for anyone
// whose phone region is not where their money is. The welcome chip offers the
// same sheet but is seen before the currency means anything, so the escape
// hatch has to exist here too, beside the first amount they ever type.
test('the currency beside the amount field opens the currency sheet', () => {
    const onOpenLocale = jest.fn();
    const ui = render(<MoneyTodayScreen {...props({ onOpenLocale, currencySymbol: '\u20a6', currencyCode: 'NGN' })} />);

    expect(ui.getByText(/NGN/)).toBeTruthy();

    fireEvent.press(ui.getByLabelText('Change currency'));
    expect(onOpenLocale).toHaveBeenCalledTimes(1);
});

/**
 * Continue is the only way forward (a decimal pad has no return key), and it
 * was `disabled` on exactly the condition its own onPress guarded — so the
 * `else` that was written to explain the refusal could never run, and a tap on
 * a dim button did nothing at all. It is now `off`: dim, but pressable, so the
 * press can say what is missing.
 */
test('Continue is pressable while the form is incomplete, so the tap can explain', () => {
    const onContinue = jest.fn();
    const ui = render(<MoneyTodayScreen {...props({ onContinue })} />);
    fireEvent.press(ui.getByLabelText('Continue'));
    expect(onContinue).toHaveBeenCalledTimes(1);
});

test('a refused Continue names the missing amount even when nothing was typed', () => {
    const ui = render(<MoneyTodayScreen {...props()} />);
    // Nothing typed and nothing refused yet: no nagging.
    expect(ui.queryByText(/Enter an amount to continue/)).toBeNull();

    ui.rerender(<MoneyTodayScreen {...props({ refused: true })} />);
    expect(ui.getByText(/Enter an amount to continue/)).toBeTruthy();
});

test('typing something unreadable explains itself without waiting for a refusal', () => {
    const ui = render(<MoneyTodayScreen {...props({ balanceText: '1.2.3', balance: null })} />);
    expect(ui.getByText(/Enter an amount to continue/)).toBeTruthy();
});

/**
 * The second dead end: choosing "Set my own amount" and leaving it empty also
 * parses to null, so Continue refused with the budget hint hidden behind its
 * own non-empty guard.
 */
test('a refused Continue names an empty custom budget too', () => {
    const empty = { balanceText: '640', balance: 640, budgetText: '', budget: null };
    const ui = render(<MoneyTodayScreen {...props(empty)} />);
    expect(ui.queryByText(/Choose an amount from zero/)).toBeNull();

    ui.rerender(<MoneyTodayScreen {...props({ ...empty, refused: true })} />);
    expect(ui.getByText(/Choose an amount from zero/)).toBeTruthy();
});

test('a budget over the balance still explains itself immediately', () => {
    const ui = render(<MoneyTodayScreen {...props({ balanceText: '640', balance: 640, budgetText: '900', budget: null })} />);
    expect(ui.getByText(/Choose an amount from zero/)).toBeTruthy();
});
