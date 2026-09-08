import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import FaqScreen from '../app/profile/faq';
import { FAQ_SECTIONS } from '../constants/faqContent';

jest.mock('../lib/analytics', () => ({
    track: jest.fn(),
    Analytics: {
        debtAdded: jest.fn(),
        debtPaymentLogged: jest.fn(),
        debtStrategyChanged: jest.fn(),
        debtAdviceOpened: jest.fn(),
        faqOpened: jest.fn(),
        faqQuestionOpened: jest.fn(),
    },
}));
jest.mock('expo-router', () => ({
    Stack: { Screen: () => null },
}));

jest.mock('lucide-react-native', () => ({
    ArrowLeft: () => null,
    ChevronDown: () => null,
    ChevronUp: () => null,
}));

jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});

describe('FaqScreen', () => {
    it('renders every section title', () => {
        const { getByText } = render(<FaqScreen />);
        for (const section of FAQ_SECTIONS) {
            expect(getByText(section.title)).toBeTruthy();
        }
    });

    it('hides answers before tap and reveals the first answer on tap', () => {
        const firstEntry = FAQ_SECTIONS[0].entries[0];
        const { getByText, queryByText } = render(<FaqScreen />);

        expect(queryByText(firstEntry.a)).toBeNull();

        fireEvent.press(getByText(firstEntry.q));

        expect(getByText(firstEntry.a)).toBeTruthy();
    });
});
