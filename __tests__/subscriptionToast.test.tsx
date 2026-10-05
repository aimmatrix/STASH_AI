/**
 * SubscriptionToast — the "looks like a subscription" banner. One tappable
 * card: merchant, amount and cycle in the wording of that cycle, a Review pill.
 */
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
    fillTokens: (value: string, tokens: Record<string, string>) =>
        Object.entries(tokens).reduce((out, [k, v]) => out.split(k).join(v), value),
}));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light' },
}));

import { SubscriptionToast } from '../components/SubscriptionToast';

function renderToast(over: Partial<React.ComponentProps<typeof SubscriptionToast>> = {}) {
    const props = {
        visible: true,
        merchantName: 'Netflix',
        amount: 10.99,
        cycle: 'monthly' as const,
        currencyCode: 'GBP',
        onTap: jest.fn(),
        onDismiss: jest.fn(),
        ...over,
    };
    return { ...render(<SubscriptionToast {...props} />), props };
}

describe('SubscriptionToast', () => {
    it('renders nothing while hidden', () => {
        const { queryByText } = renderToast({ visible: false });
        expect(queryByText('Review')).toBeNull();
    });

    it('says who, how much and how often, in one line', () => {
        const { getByText } = renderToast();
        expect(getByText('Netflix · £10.99 a month')).toBeTruthy();
        expect(getByText('Looks like a subscription')).toBeTruthy();
        expect(getByText('Review')).toBeTruthy();
    });

    it.each([
        ['weekly', 'Netflix · £10.99 a week'],
        ['biweekly', 'Netflix · £10.99 every 2 weeks'],
        ['monthly', 'Netflix · £10.99 a month'],
        ['yearly', 'Netflix · £10.99 a year'],
    ] as const)('%s wording', (cycle, line) => {
        const { getByText } = renderToast({ cycle });
        expect(getByText(line)).toBeTruthy();
    });

    it('the whole card is one button that opens the review', () => {
        const { getByRole, props } = renderToast();
        fireEvent.press(getByRole('button', { name: 'Review Netflix subscription' }));
        expect(props.onTap).toHaveBeenCalledTimes(1);
    });
});
