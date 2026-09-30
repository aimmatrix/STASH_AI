/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories can't reach the file's imports */
/**
 * The overdraft line inside the full-screen debts modal leaves the modal for an
 * account screen. A route push under a visible native Modal is lost on iOS, so
 * the modal must close FIRST and the navigation must wait for its slide-out
 * (ProPaywallModal does the same before it opens the student-verification
 * route). A second tap during the slide-out must not push twice.
 */

import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush }),
}));

jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native');
    return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});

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
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ isPro: true, proStatusLoading: false }),
}));
jest.mock('../components/ProGate', () => ({ ProGate: () => null }));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn() },
}));
jest.mock('../components/DebtPaidCelebration', () => ({ DebtPaidCelebration: () => null }));
jest.mock('../components/DebtPaymentSheet', () => ({ DebtPaymentSheet: () => null }));
jest.mock('../components/EditDebtModal', () => ({ EditDebtModal: () => null }));

import { DebtsAllModal } from '../components/DebtsAllModal';
import type { DebtSummary } from '../hooks/useDashboardData';

const summary: DebtSummary = {
    totalDebt: 0,
    totalMinimums: 0,
    debts: [],
    weightedAvgApr: null,
    totalPaidOff: 0,
    paidThisMonth: 0,
    overdraftCost: {
        currency: 'GBP',
        totalOverdrawnMinor: 25_000,
        totalMonthlyCostMinor: 0,
        overdrawnCount: 1,
        hasUnknownRate: true,
        skippedForeignCurrency: false,
        accounts: [{ id: 'acc-1', name: 'Monzo', overdrawnMinor: 25_000, rateKnown: false }],
    },
};

beforeEach(() => {
    jest.useFakeTimers();
    mockPush.mockClear();
});

afterEach(() => {
    jest.useRealTimers();
});

function renderModal(onClose = jest.fn()) {
    const ui = render(
        <DebtsAllModal visible summary={summary} currencyCode="GBP" onClose={onClose} onUpdate={jest.fn()} />,
    );
    return { ui, onClose };
}

const overdraftButton = (ui: ReturnType<typeof render>) =>
    ui.getByRole('button', { name: /^Overdraft\./ });

describe('DebtsAllModal overdraft line', () => {
    it('closes the modal first, then navigates once it has slid away', () => {
        const { ui, onClose } = renderModal();
        fireEvent.press(overdraftButton(ui));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockPush).not.toHaveBeenCalled();

        act(() => {
            jest.advanceTimersByTime(300);
        });
        expect(mockPush).not.toHaveBeenCalled();

        act(() => {
            jest.advanceTimersByTime(200);
        });
        expect(mockPush).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith('/bank-account/acc-1?edit=overdraft');
    });

    it('does not push twice when tapped again during the slide-out', () => {
        const { ui, onClose } = renderModal();
        fireEvent.press(overdraftButton(ui));
        fireEvent.press(overdraftButton(ui));
        act(() => {
            jest.advanceTimersByTime(1000);
        });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledTimes(1);
    });

    it('can navigate again on a later visit', () => {
        const { ui } = renderModal();
        fireEvent.press(overdraftButton(ui));
        act(() => {
            jest.advanceTimersByTime(1000);
        });
        fireEvent.press(overdraftButton(ui));
        act(() => {
            jest.advanceTimersByTime(1000);
        });
        expect(mockPush).toHaveBeenCalledTimes(2);
    });
});
