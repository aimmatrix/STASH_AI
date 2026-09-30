/**
 * The overdraft-cost row on the debt tile.
 *
 * Three states have to stay distinct, because two of them are easy to collapse
 * into each other by accident:
 *   • a known cost      → "≈ £X.XX" + "/mo"
 *   • overdrawn, no EAR → a green "Add your rate" (the tap opens that account's
 *                         overdraft editor)
 *   • not overdrawn     → no row at all
 *
 * The middle case must NEVER render as "≈ £0.00/mo": telling a user their
 * overdraft is free when we simply don't know the rate is a factual error.
 *
 * The overdraft is tappable. The compact overdraft-only tile is one button; in
 * the full debts card the overdraft row is its own button that goes to the
 * account instead of opening the payoff-plan modal. Where the tap goes comes
 * from `overdraftTargetHref` (never a dead tap, even on a stale cached
 * snapshot with no `accounts`).
 */

import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush }),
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

// The full-screen list is irrelevant here and drags in the whole payment stack,
// but its props are how a test sees whether a press opened it.
const mockModalProps = jest.fn();
jest.mock('../components/DebtsAllModal', () => ({
    DebtsAllModal: (props: unknown) => {
        mockModalProps(props);
        return null;
    },
}));
const modalVisible = () => {
    const calls = mockModalProps.mock.calls;
    return (calls[calls.length - 1][0] as { visible: boolean }).visible;
};

// The Pro payoff plan (reached through DebtPayoffPlan, whose defaultStrategyFor
// this card calls) pulls RevenueCat and Supabase in at import time. Neither is
// exercised by the overdraft row, so stub only those native edges.
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ isPro: true, proStatusLoading: false }),
}));
jest.mock('../components/ProGate', () => ({ ProGate: () => null }));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn() },
}));

import { DebtSummaryCard } from '../components/DebtSummaryCard';
import type { DebtSummary } from '../hooks/useDashboardData';

type Overdraft = NonNullable<DebtSummary['overdraftCost']>;

const DEBT = {
    id: 'd1',
    name: 'Credit card',
    balance: 1200,
    interestRate: 22.9,
    minimumPayment: 45,
    strategy: 'avalanche' as const,
};

function summary(overdraftCost: Overdraft | null): DebtSummary {
    return {
        totalDebt: 1200,
        totalMinimums: 45,
        debts: [DEBT],
        weightedAvgApr: 22.9,
        totalPaidOff: 0,
        paidThisMonth: 0,
        overdraftCost,
    };
}

const overdraft = (over: Partial<Overdraft>): Overdraft => ({
    currency: 'GBP',
    totalOverdrawnMinor: 25_000,
    totalMonthlyCostMinor: 381,
    overdrawnCount: 1,
    hasUnknownRate: false,
    skippedForeignCurrency: false,
    ...over,
});

const ref = (id: string, rateKnown: boolean, overdrawnMinor = 25_000) => ({
    id,
    name: null,
    overdrawnMinor,
    rateKnown,
});

const noDebts = (overdraftCost: Overdraft | null): DebtSummary => ({
    ...summary(overdraftCost),
    totalDebt: 0,
    debts: [],
});

beforeEach(() => {
    mockPush.mockClear();
    mockModalProps.mockClear();
});

const renderCard = (debtSummary: DebtSummary, currencyCode = 'GBP') =>
    render(
        <DebtSummaryCard
            debtSummary={debtSummary}
            currencyCode={currencyCode}
            onUpdate={jest.fn()}
        />,
    );

describe('DebtSummaryCard overdraft cost row', () => {
    it('renders the compact overdraft-only tile when there are no debt pots', () => {
        const { getByText, queryByText } = renderCard({
            ...summary(overdraft({})),
            totalDebt: 0,
            debts: [],
        });
        // Header flips from "Debts" to "Overdraft"; both money rows render.
        getByText('Overdraft');
        getByText('Overdrawn');
        getByText(/£250\.00/); // 25_000 minor
        getByText('Overdraft cost');
        expect(getByText(/£3\.81/).props.children).toContain('≈');
        expect(queryByText('No debts tracked yet.')).toBeNull();
    });

    it('keeps the quiet empty state when no debts AND nothing overdrawn', () => {
        const { getByText } = renderCard({
            ...summary(null),
            totalDebt: 0,
            debts: [],
        });
        getByText('No debts tracked yet.');
    });

    it('shows the monthly cost when a rate is known', () => {
        const { getByText, queryByText } = renderCard(summary(overdraft({})));
        getByText('Overdraft cost');
        getByText('/mo');
        // 381 minor units in GBP -> £3.81, prefixed with the approximation mark.
        expect(getByText(/£3\.81/).props.children).toContain('≈');
        expect(queryByText('Overdraft rate not set')).toBeNull();
    });

    it('says "Add your rate" instead of a fake £0.00 when the EAR is missing', () => {
        const { getByText, queryByText } = renderCard(
            summary(overdraft({ totalMonthlyCostMinor: 0, hasUnknownRate: true })),
        );
        getByText('Add your rate');
        expect(queryByText('Overdraft rate not set')).toBeNull();
        expect(queryByText('/mo')).toBeNull();
        expect(queryByText(/£0\.00/)).toBeNull();
    });

    it('renders no overdraft row when nothing is overdrawn', () => {
        const { queryByText } = renderCard(summary(null));
        expect(queryByText('Overdraft cost')).toBeNull();
        expect(queryByText('Add your rate')).toBeNull();
    });

    it('survives a cached snapshot written before overdraftCost existed', () => {
        const legacy: Partial<DebtSummary> = { ...summary(null) };
        delete legacy.overdraftCost;
        const { queryByText } = renderCard(legacy as DebtSummary);
        expect(queryByText('Overdraft cost')).toBeNull();
    });

    it('converts minor units with the currency factor (OMR is 3-decimal)', () => {
        const { getByText } = renderCard(
            summary(overdraft({ currency: 'OMR', totalMonthlyCostMinor: 3810 })),
            'OMR',
        );
        // 3810 baisa = 3.810 rial, NOT 38.10.
        expect(getByText(/3\.810/)).toBeTruthy();
    });

    it('names the overdraft cost in the card accessibility label', () => {
        const { getByRole } = renderCard(summary(overdraft({})));
        const card = getByRole('button', { name: /^Debts\./ });
        expect(card.props.accessibilityLabel).toContain('Overdraft cost about');
        expect(card.props.accessibilityLabel).toContain('Tap to view your payoff plan.');
    });
});

describe('compact overdraft tile is a button', () => {
    it('is one button, not a summary, with the overdraft in its label', () => {
        const { getByRole, queryByRole } = renderCard(noDebts(overdraft({ accounts: [ref('acc-1', true)] })));
        const tile = getByRole('button');
        expect(tile.props.accessibilityLabel).toContain('Overdraft. £250.00 overdrawn.');
        expect(tile.props.accessibilityLabel).toContain('Costing about £3.81 a month.');
        expect(queryByRole('summary')).toBeNull();
    });

    it('opens the account\'s rate editor when the rate is unknown', () => {
        const { getByRole, getByText } = renderCard(
            noDebts(
                overdraft({
                    totalMonthlyCostMinor: 0,
                    hasUnknownRate: true,
                    accounts: [ref('acc-1', false)],
                }),
            ),
        );
        getByText('Add your rate');
        const tile = getByRole('button');
        expect(tile.props.accessibilityLabel.endsWith('Tap to add your overdraft rate.')).toBe(true);
        fireEvent.press(tile);
        expect(mockPush).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith('/bank-account/acc-1?edit=overdraft');
    });

    it('opens the one account when its rate is known', () => {
        const { getByRole } = renderCard(noDebts(overdraft({ accounts: [ref('acc-1', true)] })));
        const tile = getByRole('button');
        expect(tile.props.accessibilityLabel.endsWith('Tap to view your account.')).toBe(true);
        fireEvent.press(tile);
        expect(mockPush).toHaveBeenCalledWith('/bank-account/acc-1');
    });

    it('opens the account list when several accounts are overdrawn', () => {
        const { getByRole } = renderCard(
            noDebts(overdraft({ overdrawnCount: 2, accounts: [ref('a', true), ref('b', true)] })),
        );
        const tile = getByRole('button');
        expect(tile.props.accessibilityLabel.endsWith('Tap to view your accounts.')).toBe(true);
        fireEvent.press(tile);
        expect(mockPush).toHaveBeenCalledWith('/connected-accounts');
    });

    it('is never a dead tap on a cached snapshot written before `accounts` existed', () => {
        const stale = overdraft({ totalMonthlyCostMinor: 0, hasUnknownRate: true });
        expect(stale.accounts).toBeUndefined();
        const { getByRole, getByText, queryByText } = renderCard(noDebts(stale));
        // Still never a fake £0.00, even on the fallback route.
        getByText('Add your rate');
        expect(queryByText(/£0\.00/)).toBeNull();
        fireEvent.press(getByRole('button'));
        expect(mockPush).toHaveBeenCalledWith('/connected-accounts');
    });

    it('does not open the debts modal', () => {
        const { getByRole } = renderCard(noDebts(overdraft({ accounts: [ref('acc-1', true)] })));
        fireEvent.press(getByRole('button'));
        expect(mockModalProps).not.toHaveBeenCalled();
    });
});

describe('overdraft row inside the full debts card is its own button', () => {
    // Matched on its own label: RNTL's `name` filter also reads the card's text
    // content, and the overdraft row's words sit inside the card.
    const row = (getAllByRole: ReturnType<typeof render>['getAllByRole']) => {
        const found = getAllByRole('button').filter(b =>
            /^(Overdraft cost about|Overdraft rate not set)/.test(b.props.accessibilityLabel ?? ''),
        );
        expect(found).toHaveLength(1);
        return found[0];
    };

    it('goes to the account, not the payoff-plan modal', () => {
        const { getAllByRole } = renderCard(summary(overdraft({ accounts: [ref('acc-1', true)] })));
        expect(modalVisible()).toBe(false);
        fireEvent.press(row(getAllByRole));
        expect(mockPush).toHaveBeenCalledWith('/bank-account/acc-1');
        expect(modalVisible()).toBe(false);
    });

    it('still opens the payoff plan from the rest of the card', () => {
        const { getByRole } = renderCard(summary(overdraft({ accounts: [ref('acc-1', true)] })));
        fireEvent.press(getByRole('button', { name: /^Debts\./ }));
        expect(modalVisible()).toBe(true);
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('says "Add your rate" and opens the rate editor when the rate is unknown', () => {
        const { getAllByRole, getByText, queryByText } = renderCard(
            summary(
                overdraft({
                    totalMonthlyCostMinor: 0,
                    hasUnknownRate: true,
                    accounts: [ref('acc-1', false)],
                }),
            ),
        );
        getByText('Add your rate');
        expect(queryByText('Overdraft rate not set')).toBeNull();
        expect(queryByText(/£0\.00/)).toBeNull();
        const button = row(getAllByRole);
        expect(button.props.accessibilityLabel.endsWith('Tap to add your overdraft rate.')).toBe(true);
        fireEvent.press(button);
        expect(mockPush).toHaveBeenCalledWith('/bank-account/acc-1?edit=overdraft');
    });

    it('falls back to the account list on a stale snapshot', () => {
        const { getAllByRole } = renderCard(summary(overdraft({})));
        fireEvent.press(row(getAllByRole));
        expect(mockPush).toHaveBeenCalledWith('/connected-accounts');
    });

    it('offers the overdraft as a screen-reader action, since the card is one element on iOS', () => {
        const { getByRole } = renderCard(summary(overdraft({ accounts: [ref('acc-1', true)] })));
        const card = getByRole('button', { name: /^Debts\./ });
        expect(card.props.accessibilityActions).toEqual([
            expect.objectContaining({ name: 'openOverdraft' }),
        ]);
        card.props.onAccessibilityAction({ nativeEvent: { actionName: 'openOverdraft' } });
        expect(mockPush).toHaveBeenCalledWith('/bank-account/acc-1');
        expect(modalVisible()).toBe(false);
    });

    it('has no overdraft button, and no screen-reader action, when nothing is overdrawn', () => {
        const { getAllByRole, getByRole } = renderCard(summary(null));
        expect(getAllByRole('button')).toHaveLength(1);
        expect(getByRole('button').props.accessibilityActions).toBeUndefined();
    });
});
