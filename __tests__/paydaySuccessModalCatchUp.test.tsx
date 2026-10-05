/**
 * components/PaydaySuccessModal.tsx: the line under the amount.
 * Same-day pay keeps "£800 added to your Safe-to-Spend"; a catch-up replaces it
 * with the line the vault builds (lib/paydayCatchUp.ts), so the modal never calls
 * pay from 25 Sep "added to your Safe-to-Spend" as if it had just arrived.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: any) => (visible ? children : null),
}));
jest.mock('../components/animations/PaydayReveal', () => ({ PaydayReveal: () => null }));
jest.mock('../lib/reviewPrompt', () => ({ maybeRequestReview: jest.fn().mockResolvedValue(undefined) }));

import { PaydaySuccessModal } from '../components/PaydaySuccessModal';

const modal = (extra: Record<string, unknown> = {}) => (
    <PaydaySuccessModal visible amount={800} currencySymbol="£" aiMessage="" onDismiss={() => {}} {...extra} />
);

it('same-day pay keeps the Safe-to-Spend line', () => {
    const ui = render(modal());
    expect(ui.getByText('£800 added to your Safe-to-Spend')).toBeTruthy();
});

it('a null catch-up line is the same-day line', () => {
    const ui = render(modal({ catchUpLine: null }));
    expect(ui.getByText('£800 added to your Safe-to-Spend')).toBeTruthy();
});

it('a catch-up line replaces it, and the same-day wording is gone', () => {
    const ui = render(modal({ catchUpLine: 'Your £800 from 25 Sep has been added' }));
    expect(ui.getByText('Your £800 from 25 Sep has been added')).toBeTruthy();
    expect(ui.queryByText(/added to your Safe-to-Spend/)).toBeNull();
});
