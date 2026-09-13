import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { KeyboardSafeScroll } from '../components/KeyboardSafeScroll';
import PaymentMethodsScreen from '../app/payment-methods';

jest.mock('expo-router', () => ({
    Stack: { Screen: () => null },
}));

jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    };
});

jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));
jest.mock('../components/ui/ActionButtons', () => ({ DeleteButton: () => null }));
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getUser: jest.fn().mockResolvedValue({ data: { user: null } }),
        },
    },
}));
jest.mock('../lib/paymentHandles', () => ({
    listPaymentHandles: jest.fn().mockResolvedValue([]),
    upsertPaymentHandle: jest.fn(),
    deletePaymentHandle: jest.fn(),
    setPreferredPaymentHandle: jest.fn(),
}));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (value: string) => value,
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => {},
}));

test('keeps every bank-detail input inside a keyboard-aware scroll viewport', async () => {
    const ui = render(<PaymentMethodsScreen />);

    await waitFor(() => expect(ui.getByRole('button', { name: 'Add bank transfer' })).toBeTruthy());
    fireEvent.press(ui.getByRole('button', { name: 'Add bank transfer' }));

    const scroller = ui.UNSAFE_getByType(KeyboardSafeScroll);
    const scrollView = scroller.findByType(ScrollView);

    expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scrollView.findByProps({ placeholder: '12-34-56' })).toBeTruthy();
    expect(scrollView.findByProps({ placeholder: '12345678' })).toBeTruthy();
});
