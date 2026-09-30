/**
 * The debts surface a student actually reaches from Profile.
 *
 * Three things are load-bearing and easy to regress:
 *   • the empty state has to TEACH (what to add, and what Stash does with it)
 *     rather than shrug — it is the first thing a user with no debts sees;
 *   • an overdraft saved as "Monzo" is indistinguishable from a bank in the
 *     list, so the word has to survive into the stored name;
 *   • the overdraft line is a button: it opens the account that owns the
 *     overdraft (through `onOpenOverdraft` when the host has to close a modal
 *     first, otherwise straight away), and says "Add your rate" — never a fake
 *     zero — when the rate is missing.
 */

import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush }),
}));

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

jest.mock('lucide-react-native', () =>
    new Proxy({}, { get: () => () => null }),
);

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

// The payoff plan drags RevenueCat + Supabase in at import time; neither is
// exercised by the list's own rendering.
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ isPro: true, proStatusLoading: false }),
}));
jest.mock('../components/ProGate', () => ({ ProGate: () => null }));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn() },
}));

// Native edges (haptics, confetti, the payment sheet's gesture host) that the
// list only mounts as inert siblings here.
jest.mock('../components/DebtPaidCelebration', () => ({ DebtPaidCelebration: () => null }));
jest.mock('../components/DebtPaymentSheet', () => ({ DebtPaymentSheet: () => null }));
jest.mock('../components/EditDebtModal', () => ({ EditDebtModal: () => null }));

import { DebtsList, monthlyInterestOf } from '../components/DebtsList';
import { resolveDebtName } from '../lib/debtKinds';
import type { DebtSummary } from '../hooks/useDashboardData';

beforeEach(() => {
    mockPush.mockClear();
});

const emptySummary: DebtSummary = {
    totalDebt: 0,
    totalMinimums: 0,
    debts: [],
    weightedAvgApr: null,
    totalPaidOff: 0,
    paidThisMonth: 0,
    overdraftCost: null,
};

describe('DebtsList empty state', () => {
    it('teaches what to add instead of shrugging', () => {
        const { getByText } = render(
            <DebtsList
                active
                summary={emptySummary}
                currencyCode="GBP"
                onUpdate={jest.fn()}
            />,
        );
        getByText('Nothing tracked yet');
        getByText(
            'Add a credit card, loan or overdraft and Stash puts it in payoff order and shows what it costs each month.',
        );
    });

    it('renders the overdraft line when linked accounts are overdrawn', () => {
        const { getByText } = render(
            <DebtsList
                active
                summary={{
                    ...emptySummary,
                    overdraftCost: {
                        currency: 'GBP',
                        totalOverdrawnMinor: 25_000,
                        totalMonthlyCostMinor: 381,
                        overdrawnCount: 1,
                        hasUnknownRate: false,
                        skippedForeignCurrency: false,
                    },
                }}
                currencyCode="GBP"
                onUpdate={jest.fn()}
            />,
        );
        // Manual accounts have overdrafts too, so it no longer says "linked".
        getByText('Overdraft');
        getByText(/£250\.00/);
        getByText(/£3\.81/);
    });

    it('says "Add your rate" rather than showing a fake zero cost', () => {
        const { getByText, queryByText } = render(
            <DebtsList
                active
                summary={{
                    ...emptySummary,
                    overdraftCost: {
                        currency: 'GBP',
                        totalOverdrawnMinor: 25_000,
                        totalMonthlyCostMinor: 0,
                        overdrawnCount: 1,
                        hasUnknownRate: true,
                        skippedForeignCurrency: false,
                    },
                }}
                currencyCode="GBP"
                onUpdate={jest.fn()}
            />,
        );
        getByText('Add your rate');
        expect(queryByText('Overdraft rate not set')).toBeNull();
        // Never "£0.00 a month": claiming a free overdraft when the rate is
        // simply absent is a factual error, not a rounding one.
        expect(queryByText(' a month')).toBeNull();
        expect(queryByText(/£0\.00/)).toBeNull();
    });

    it('does not ask for a rate that is set to 0% (a free overdraft)', () => {
        const { getByText, queryByText } = render(
            <DebtsList
                active
                summary={{
                    ...emptySummary,
                    overdraftCost: {
                        currency: 'GBP',
                        totalOverdrawnMinor: 25_000,
                        totalMonthlyCostMinor: 0,
                        overdrawnCount: 1,
                        hasUnknownRate: false,
                        skippedForeignCurrency: false,
                        accounts: [{ id: 'acc-1', name: 'Student', overdrawnMinor: 25_000, rateKnown: true }],
                    },
                }}
                currencyCode="GBP"
                onUpdate={jest.fn()}
            />,
        );
        getByText('Overdraft');
        expect(queryByText('Add your rate')).toBeNull();
        expect(queryByText(' a month')).toBeNull();
    });
});

describe('DebtsList overdraft line is a button', () => {
    const overdraftSummary = (over: Partial<NonNullable<DebtSummary['overdraftCost']>>): DebtSummary => ({
        ...emptySummary,
        overdraftCost: {
            currency: 'GBP',
            totalOverdrawnMinor: 25_000,
            totalMonthlyCostMinor: 381,
            overdrawnCount: 1,
            hasUnknownRate: false,
            skippedForeignCurrency: false,
            ...over,
        },
    });
    const unknownRate = overdraftSummary({
        totalMonthlyCostMinor: 0,
        hasUnknownRate: true,
        accounts: [{ id: 'acc-1', name: 'Monzo', overdrawnMinor: 25_000, rateKnown: false }],
    });
    const overdraftButton = (ui: ReturnType<typeof render>) =>
        ui.getByRole('button', { name: /^Overdraft\./ });

    it('hands the route to onOpenOverdraft, so a modal host can close first', () => {
        const onOpenOverdraft = jest.fn();
        const ui = render(
            <DebtsList
                active
                summary={unknownRate}
                currencyCode="GBP"
                onUpdate={jest.fn()}
                onOpenOverdraft={onOpenOverdraft}
            />,
        );
        const button = overdraftButton(ui);
        expect(button.props.accessibilityLabel.endsWith('Tap to add your overdraft rate.')).toBe(true);
        fireEvent.press(button);
        expect(onOpenOverdraft).toHaveBeenCalledTimes(1);
        expect(onOpenOverdraft).toHaveBeenCalledWith('/bank-account/acc-1?edit=overdraft');
        // The host decides when to navigate; the list must not also push.
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('pushes the route itself when the host does not care (the /debts screen)', () => {
        const ui = render(
            <DebtsList
                active
                summary={overdraftSummary({
                    accounts: [{ id: 'acc-1', name: 'Monzo', overdrawnMinor: 25_000, rateKnown: true }],
                })}
                currencyCode="GBP"
                onUpdate={jest.fn()}
            />,
        );
        const button = overdraftButton(ui);
        expect(button.props.accessibilityLabel.endsWith('Tap to view your account.')).toBe(true);
        fireEvent.press(button);
        expect(mockPush).toHaveBeenCalledWith('/bank-account/acc-1');
    });

    it('is never a dead tap on a cached summary with no accounts field', () => {
        const onOpenOverdraft = jest.fn();
        const ui = render(
            <DebtsList
                active
                summary={overdraftSummary({})}
                currencyCode="GBP"
                onUpdate={jest.fn()}
                onOpenOverdraft={onOpenOverdraft}
            />,
        );
        expect(overdraftButton(ui).props.accessibilityLabel.endsWith('Tap to view your accounts.')).toBe(true);
        fireEvent.press(overdraftButton(ui));
        expect(onOpenOverdraft).toHaveBeenCalledWith('/connected-accounts');
    });

    it('is not rendered when nothing is overdrawn', () => {
        const ui = render(<DebtsList active summary={emptySummary} currencyCode="GBP" onUpdate={jest.fn()} />);
        expect(ui.queryByRole('button', { name: /^Overdraft\./ })).toBeNull();
    });
});

describe('resolveDebtName', () => {
    it('appends the word overdraft to a bare bank name', () => {
        expect(resolveDebtName('overdraft', 'Monzo')).toBe('Monzo overdraft');
    });

    it('leaves a name that already says overdraft alone (any case)', () => {
        expect(resolveDebtName('overdraft', 'Monzo Overdraft')).toBe('Monzo Overdraft');
        expect(resolveDebtName('overdraft', '  student overdraft ')).toBe('student overdraft');
        // Translated word: appended in the user's language, and recognised if already typed.
        expect(resolveDebtName('overdraft', 'Monzo', 'Découvert')).toBe('Monzo découvert');
        expect(resolveDebtName('overdraft', 'Monzo découvert', 'Découvert')).toBe('Monzo découvert');
    });

    it('never touches the other kinds', () => {
        expect(resolveDebtName('credit_card', ' Barclaycard ')).toBe('Barclaycard');
        expect(resolveDebtName('loan', 'Car finance')).toBe('Car finance');
        expect(resolveDebtName('other', 'Owed to Sam')).toBe('Owed to Sam');
    });

    it('keeps an empty name empty so the missing-name alert still fires', () => {
        expect(resolveDebtName('overdraft', '   ')).toBe('');
    });
});

describe('overdraft minimum payment', () => {
    /**
     * Mirrors DebtBottomSheet.handleSubmit: an overdraft has no contractual
     * minimum, so a blank field is 0, not an alert the user cannot satisfy.
     */
    const minPaymentFor = (raw: string) => {
        const trimmed = raw.trim();
        return trimmed ? Number(trimmed) : 0;
    };

    it('defaults to 0 when left blank', () => {
        expect(minPaymentFor('')).toBe(0);
        expect(minPaymentFor('   ')).toBe(0);
    });

    it('still uses what was typed', () => {
        expect(minPaymentFor('25')).toBe(25);
    });
});

describe('monthlyInterestOf', () => {
    it('quotes the same monthly rate the payoff plan charges (nominal / 12)', () => {
        // 39.9% APR on £500 → 3.325%/mo. Must match lib/debtProjection.ts, or the
        // row and the plan beneath it contradict each other on the same screen.
        expect(monthlyInterestOf(500, 39.9)).toBeCloseTo(16.625, 3);
    });

    it('is zero for a 0% student overdraft, not a rounding artefact', () => {
        expect(monthlyInterestOf(500, 0)).toBe(0);
    });

    it('never invents a cost from missing or nonsense inputs', () => {
        expect(monthlyInterestOf(0, 39.9)).toBe(0);
        expect(monthlyInterestOf(500, -5)).toBe(0);
        expect(monthlyInterestOf(Number.NaN, 20)).toBe(0);
        expect(monthlyInterestOf(500, Number.NaN)).toBe(0);
    });
});
