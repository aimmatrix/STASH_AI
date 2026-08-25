/**
 * The overdraft-cost row on the debt tile.
 *
 * Three states have to stay distinct, because two of them are easy to collapse
 * into each other by accident:
 *   • a known cost      → "≈ £X.XX" + "/mo"
 *   • overdrawn, no EAR → "Overdraft rate not set" (informational, no CTA)
 *   • not overdrawn     → no row at all
 *
 * The middle case must NEVER render as "≈ £0.00/mo": telling a user their
 * overdraft is free when we simply don't know the rate is a factual error.
 */

import React from 'react';
import { render } from '@testing-library/react-native';

jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

jest.mock('lucide-react-native', () =>
    new Proxy({}, { get: () => () => null }),
);

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

// The full-screen list is irrelevant here and drags in the whole payment stack.
jest.mock('../components/DebtsAllModal', () => ({ DebtsAllModal: () => null }));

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

    it('shows "rate not set" instead of a fake £0.00 when the EAR is missing', () => {
        const { getByText, queryByText } = renderCard(
            summary(overdraft({ totalMonthlyCostMinor: 0, hasUnknownRate: true })),
        );
        getByText('Overdraft rate not set');
        expect(queryByText('/mo')).toBeNull();
        expect(queryByText(/£0\.00/)).toBeNull();
    });

    it('renders no overdraft row when nothing is overdrawn', () => {
        const { queryByText } = renderCard(summary(null));
        expect(queryByText('Overdraft cost')).toBeNull();
        expect(queryByText('Overdraft rate not set')).toBeNull();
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
        expect(getByRole('button').props.accessibilityLabel).toContain(
            'Overdraft cost about',
        );
    });
});
