import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { BuildBudgetScreen } from '../components/onboarding/plan/screens/BuildBudgetScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const props = () => ({ currencySymbol: '£', balance: 1000, budget: 1000, bills: 30, beforeBills: false, days: 14, endShort: '26 September', onBack: jest.fn(), onEditBills: jest.fn(), onAccept: jest.fn() });

test('creates a full budget from money and bills without asking for a spending total', () => {
    const input = props();
    const ui = render(<BuildBudgetScreen {...input} />);
    fireEvent.changeText(ui.getByLabelText('Money to keep aside'), '600');
    fireEvent.press(ui.getByText('Use this budget'));
    expect(input.onAccept).toHaveBeenCalledWith({ Food: 166.5, Transport: 74, Entertainment: 74, Other: 55.5 });
});
test('edits remain unapproved until Use this budget is pressed and overspending is blocked', () => {
    const input = props();
    const ui = render(<BuildBudgetScreen {...input} />);
    fireEvent.changeText(ui.getByLabelText('Food & groceries'), '2000');
    fireEvent.press(ui.getByText('Use this budget'));
    expect(input.onAccept).not.toHaveBeenCalled();
    fireEvent.changeText(ui.getByLabelText('Food & groceries'), '100');
    expect(input.onAccept).not.toHaveBeenCalled();
    fireEvent.press(ui.getByText('Use this budget'));
    expect(input.onAccept).toHaveBeenCalledWith(expect.objectContaining({ Food: 100 }));
});
test('unanswered bills remain explicitly unknown', () => {
    const ui = render(<BuildBudgetScreen {...props()} bills={0} beforeBills />);
    expect(ui.getByText('Bills still to add')).toBeTruthy();
    expect(ui.getByText(/each week before rent and bills/)).toBeTruthy();
});
test('blank category is incomplete, but explicit zero can be accepted', () => {
    const input = props();
    const ui = render(<BuildBudgetScreen {...input} />);
    fireEvent.changeText(ui.getByLabelText('Getting around'), '');
    fireEvent.press(ui.getByText('Use this budget'));
    expect(input.onAccept).not.toHaveBeenCalled();
    fireEvent.changeText(ui.getByLabelText('Getting around'), '0');
    fireEvent.press(ui.getByText('Use this budget'));
    expect(input.onAccept).toHaveBeenCalledWith(expect.objectContaining({ Transport: 0 }));
});


test('changing a reserve preserves manually edited category amounts', () => {
    const input = props();
    const ui = render(<BuildBudgetScreen {...input} />);
    fireEvent.changeText(ui.getByLabelText('Food & groceries'), '100');
    fireEvent.changeText(ui.getByLabelText('Money to keep aside'), '50');
    expect(ui.getByLabelText('Food & groceries').props.value).toBe('100');
    fireEvent.press(ui.getByText('Use this budget'));
    expect(input.onAccept).toHaveBeenCalledWith(expect.objectContaining({ Food: 100 }));
});

test('a reserve that conflicts with custom amounts blocks acceptance without erasing the draft', () => {
    const input = props();
    const ui = render(<BuildBudgetScreen {...input} />);
    fireEvent.changeText(ui.getByLabelText('Food & groceries'), '100');
    fireEvent.changeText(ui.getByLabelText('Money to keep aside'), '900');
    fireEvent.press(ui.getByText('Use this budget'));
    expect(input.onAccept).not.toHaveBeenCalled();
    expect(ui.getByLabelText('Food & groceries').props.value).toBe('100');
});

test('short-period preview labels the remaining days instead of a fictitious full week', () => {
    const ui = render(<BuildBudgetScreen {...props()} balance={100} budget={100} bills={0} days={2} />);
    expect(ui.getByText(/for the remaining days after the bills above/)).toBeTruthy();
    expect(ui.queryByText(/each week after/)).toBeNull();
});
