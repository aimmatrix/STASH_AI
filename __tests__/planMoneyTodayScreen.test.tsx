import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { MoneyTodayScreen } from '../components/onboarding/plan/screens/MoneyTodayScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const props = (over: Partial<React.ComponentProps<typeof MoneyTodayScreen>> = {}) => ({
    currencySymbol: '£', currencyCode: 'GBP', onOpenLocale: jest.fn(),
    goal: 'last' as const,
    balanceText: '', onChangeBalance: jest.fn(), balance: null, refused: false,
    onOpenAddUp: jest.fn(), onBack: jest.fn(), onContinue: jest.fn(), ...over,
});

// D18: step 1 asks one question. D1 = A: it is what is in the bank NOW, loan
// included, so the spend step can show today's spending without taking it off
// a second time.
test('asks one question: what is in the bank right now, loan included', () => {
    const ui = render(<MoneyTodayScreen {...props({ balanceText: '640', balance: 640 })} />);
    expect(ui.getByText("How much is in your bank right now? Include what's left of your loan.")).toBeTruthy();
    expect(ui.getByLabelText('Money you have now')).toBeTruthy();
    // The budget question is gone, even once the balance parses.
    expect(ui.queryByText('Do you already have a budget?')).toBeNull();
    expect(ui.queryByText(/stays outside your plan/)).toBeNull();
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

// Nothing in the flow keeps money aside any more (D18 deleted the budget
// question), so the "Keep some money aside" goal is not answered with a
// promise no later step keeps.
test('the aside goal gets the same promise as making money last', () => {
    const ui = render(<MoneyTodayScreen {...props({ goal: 'aside' })} />);
    expect(ui.getByText('Let’s make your money last.')).toBeTruthy();
    expect(ui.queryByText(/leave some money for you/)).toBeNull();
});
