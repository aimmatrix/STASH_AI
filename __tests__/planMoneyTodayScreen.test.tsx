import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { MoneyTodayScreen } from '../components/onboarding/plan/screens/MoneyTodayScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const props = (over: Partial<React.ComponentProps<typeof MoneyTodayScreen>> = {}) => ({
    currencySymbol: '£', goal: 'last' as const, budgetText: undefined, budget: null,
    buildBudget: false, onChooseBuilder: jest.fn(), onChangeBudget: jest.fn(),
    balanceText: '', onChangeBalance: jest.fn(), balance: null, showError: false,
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
