import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ShoppingCompletionModal } from '../components/shopping/ShoppingCompletionModal';

jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (tpl: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), tpl),
    getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {},
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));

const plan = { name: 'Weekly shop', store: 'Tesco', currency_code: 'GBP', budget: 30, buffer_percent: 0,
    items: [
        { id: 'milk', name: 'Milk', category: 'Other', quantity: 2, estimated_unit_price: 2, priority: 'important' as const, purchased: true, actual_total: null },
        { id: 'bread', name: 'Bread', category: 'Other', quantity: 1, estimated_unit_price: 1, priority: 'important' as const, purchased: false, actual_total: null },
    ] };

it('requires a paid total for every bought item and returns loyalty and consent choices', () => {
    const onComplete = jest.fn();
    const ui = render(<ShoppingCompletionModal visible plan={plan} busy={false} onCancel={jest.fn()} onComplete={onComplete} />);
    fireEvent.press(ui.getByLabelText('Finish list'));
    expect(ui.getByText('Enter what you paid for Milk.')).toBeTruthy();
    fireEvent.changeText(ui.getByLabelText('Paid for Milk (GBP)'), '4.50');
    fireEvent.press(ui.getByLabelText('Used a loyalty or membership card'));
    fireEvent.changeText(ui.getByLabelText('Card name'), 'Tesco Clubcard');
    fireEvent.press(ui.getByLabelText('Share anonymous prices with Atlas'));
    fireEvent.press(ui.getByLabelText('Finish list'));
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ loyaltyUsed: true, loyaltyProgram: 'Tesco Clubcard', sharePrices: true,
        plan: expect.objectContaining({ items: [expect.objectContaining({ id: 'milk', purchased: true, actual_total: 4.5 }), expect.objectContaining({ id: 'bread', purchased: false, actual_total: null })] }) }));
});

it('lets the user mark another item bought during the final review', () => {
    const onComplete = jest.fn();
    const ui = render(<ShoppingCompletionModal visible plan={plan} busy={false} onCancel={jest.fn()} onComplete={onComplete} />);
    fireEvent.changeText(ui.getByLabelText('Paid for Milk (GBP)'), '4');
    fireEvent.press(ui.getByLabelText('Mark Bread bought'));
    fireEvent.changeText(ui.getByLabelText('Paid for Bread (GBP)'), '1.20');
    fireEvent.press(ui.getByLabelText('Finish list'));
    expect(onComplete.mock.calls[0][0].plan.items[1]).toMatchObject({ purchased: true, actual_total: 1.2 });
});

it('shows submission failures inside the review while keeping the paid amounts for retry', () => {
    const onComplete = jest.fn();
    const props = { visible: true, plan, busy: false, onCancel: jest.fn(), onComplete };
    const ui = render(<ShoppingCompletionModal {...props} />);
    fireEvent.changeText(ui.getByLabelText('Paid for Milk (GBP)'), '4.50');
    ui.rerender(<ShoppingCompletionModal {...props} submissionError="Your list was not saved. Try again." />);
    expect(ui.getByRole('alert').props.children).toBe('Your list was not saved. Try again.');
    expect(ui.getByLabelText('Paid for Milk (GBP)').props.value).toBe('4.50');
    fireEvent.press(ui.getByLabelText('Finish list'));
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ plan: expect.objectContaining({ items: expect.arrayContaining([expect.objectContaining({ actual_total: 4.5 })]) }) }));
});

it('locks the submitted prices, consent and modal dismissal while saving', () => {
    const onCancel = jest.fn();
    const onComplete = jest.fn();
    const ui = render(<ShoppingCompletionModal visible plan={plan} busy onCancel={onCancel} onComplete={onComplete} />);
    expect(ui.getByLabelText('Paid for Milk (GBP)').props.editable).toBe(false);
    fireEvent.press(ui.getByLabelText('Mark Bread bought'));
    fireEvent.press(ui.getByLabelText('Used a loyalty or membership card'));
    fireEvent.press(ui.getByLabelText('Share anonymous prices with Atlas'));
    expect(ui.getByLabelText('Mark Bread bought').props.accessibilityState.checked).toBe(false);
    expect(ui.queryByLabelText('Card name')).toBeNull();
    expect(ui.getByLabelText('Share anonymous prices with Atlas').props.accessibilityState.checked).toBe(false);
    fireEvent(ui.UNSAFE_getByType(require('react-native').Modal), 'requestClose');
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.press(ui.getByLabelText('Finishing…'));
    expect(onComplete).not.toHaveBeenCalled();
});

it('preserves review amounts and choices when returning to shopping and reopening', () => {
    const props = { plan, busy: false, onCancel: jest.fn(), onComplete: jest.fn() };
    const ui = render(<ShoppingCompletionModal {...props} visible />);
    fireEvent.changeText(ui.getByLabelText('Paid for Milk (GBP)'), '4.50');
    fireEvent.press(ui.getByLabelText('Used a loyalty or membership card'));
    fireEvent.changeText(ui.getByLabelText('Card name'), 'Clubcard');
    fireEvent.press(ui.getByLabelText('Share anonymous prices with Atlas'));
    ui.rerender(<ShoppingCompletionModal {...props} visible={false} />);
    ui.rerender(<ShoppingCompletionModal {...props} visible />);
    expect(ui.getByLabelText('Paid for Milk (GBP)').props.value).toBe('4.50');
    expect(ui.getByLabelText('Card name').props.value).toBe('Clubcard');
    expect(ui.getByLabelText('Share anonymous prices with Atlas').props.accessibilityState.checked).toBe(true);
    fireEvent.press(ui.getByLabelText('Used a loyalty or membership card'));
    fireEvent.press(ui.getByLabelText('Used a loyalty or membership card'));
    expect(ui.getByLabelText('Card name').props.value).toBe('Clubcard');
    ui.rerender(<ShoppingCompletionModal {...props} visible={false} plan={{ ...plan, name: 'Another list' }} />);
    ui.rerender(<ShoppingCompletionModal {...props} visible plan={{ ...plan, name: 'Another list' }} />);
    expect(ui.getByLabelText('Paid for Milk (GBP)').props.value).toBe('');
    expect(ui.getByLabelText('Share anonymous prices with Atlas').props.accessibilityState.checked).toBe(false);
});
