/**
 * Regression: the debt payment sheet and the edit-debt modal must re-seed their
 * form state from the CURRENT `debt` prop (2026-07-26).
 *
 * Both components live permanently mounted inside DebtsAllModal and are pointed
 * at whichever debt the user tapped. Their seeding effects previously depended
 * on `debt?.potId` / `debt?.id` alone, so any change to the SAME debt's figures
 * — a partial payment landing, an edit saved and refetched — left the form
 * showing the old amount/name/balance. (Switching to a *different* debt already
 * worked, because the id changed.)
 *
 * The fix depends on the debt's primitive fields instead of the whole object:
 * the object identity churns on every parent render (DebtsAllModal builds the
 * payment sheet's prop as an inline literal), and re-seeding on that would wipe
 * whatever the user was mid-way through typing.
 */

import React from 'react';
import { act, render } from '@testing-library/react-native';

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => {
    const { View } = jest.requireActual('react-native');
    return {
        SafeAreaView: View,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: { id: 'user-1' } }),
}));
jest.mock('../lib/debtPayments', () => ({ payDebt: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({
    invalidate: jest.fn().mockResolvedValue(undefined),
    buildKey: (userId: string, key: string) => `${userId}:${key}`,
}));
jest.mock('../lib/supabase', () => {
    // The payment sheet loads funding accounts through a long builder chain that
    // is awaited via .then(); resolve it to an empty list.
    const chain: Record<string, unknown> = {};
    for (const method of ['from', 'select', 'eq', 'in', 'order', 'update', 'delete']) {
        chain[method] = jest.fn(() => chain);
    }
    chain.then = (resolve: (r: { data: unknown[]; error: null }) => unknown) =>
        Promise.resolve({ data: [], error: null }).then(resolve);
    return { supabase: chain };
});

import { DebtPaymentSheet, type DebtPaymentSheetRef } from '../components/DebtPaymentSheet';
import { EditDebtModal } from '../components/EditDebtModal';
import type { DebtRow } from '../hooks/useDashboardData';

type PaySheetDebt = React.ComponentProps<typeof DebtPaymentSheet>['debt'];

const noop = () => {};

async function renderPaySheet(debt: PaySheetDebt) {
    const ref = React.createRef<DebtPaymentSheetRef>();
    const utils = render(
        <DebtPaymentSheet
            ref={ref}
            debt={debt}
            currencyCode="GBP"
            onClose={noop}
            onPaid={noop}
        />,
    );
    act(() => ref.current?.expand());
    // Flush the funding-accounts query so its setState lands inside act().
    await act(async () => {});
    return {
        ...utils,
        setDebt: (next: PaySheetDebt) =>
            utils.rerender(
                <DebtPaymentSheet
                    ref={ref}
                    debt={next}
                    currencyCode="GBP"
                    onClose={noop}
                    onPaid={noop}
                />,
            ),
        amount: () => utils.getByPlaceholderText('0.00').props.value as string,
    };
}

const debtA = { potId: 'debt-a', name: 'Barclaycard', balance: 500, minimumPayment: 25 };

describe('DebtPaymentSheet re-seeds the amount', () => {
    it('updates when pointed at a different debt', async () => {
        const sheet = await renderPaySheet(debtA);
        expect(sheet.amount()).toBe('25');

        sheet.setDebt({ potId: 'debt-b', name: 'Car loan', balance: 8000, minimumPayment: 180 });
        expect(sheet.amount()).toBe('180');
        expect(sheet.getByText('Pay Car loan')).toBeTruthy();
    });

    it('updates when the SAME debt’s figures change underneath it', async () => {
        // A partial payment landed and the dashboard refetched: same pot id,
        // smaller balance and a lower minimum.
        const sheet = await renderPaySheet(debtA);
        expect(sheet.amount()).toBe('25');

        sheet.setDebt({ ...debtA, balance: 300, minimumPayment: 15 });
        expect(sheet.amount()).toBe('15');
    });

    it('clamps the seeded amount to the remaining balance', async () => {
        const sheet = await renderPaySheet(debtA);
        sheet.setDebt({ ...debtA, balance: 10 });
        expect(sheet.amount()).toBe('10');
    });
});

const rowA: DebtRow = {
    id: 'debt-a',
    name: 'Barclaycard',
    balance: 500,
    interestRate: 23.49,
    minimumPayment: 25,
    strategy: 'avalanche',
};

function renderEditModal(debt: DebtRow) {
    const utils = render(
        <EditDebtModal visible debt={debt} onClose={noop} onSaved={noop} onDeleted={noop} />,
    );
    return {
        ...utils,
        setDebt: (next: DebtRow) =>
            utils.rerender(
                <EditDebtModal visible debt={next} onClose={noop} onSaved={noop} onDeleted={noop} />,
            ),
        fields: () => ({
            name: utils.getByPlaceholderText('e.g. Barclaycard').props.value as string,
            balance: utils.getAllByPlaceholderText('0.00')[0].props.value as string,
            rate: utils.getByPlaceholderText('0.0').props.value as string,
            minimum: utils.getAllByPlaceholderText('0.00')[1].props.value as string,
        }),
    };
}

describe('EditDebtModal re-seeds the form', () => {
    it('updates when pointed at a different debt', () => {
        const modal = renderEditModal(rowA);
        expect(modal.fields()).toEqual({
            name: 'Barclaycard',
            balance: '500',
            rate: '23.49',
            minimum: '25',
        });

        modal.setDebt({
            id: 'debt-b',
            name: 'Car loan',
            balance: 8000,
            interestRate: 6.9,
            minimumPayment: 180,
            strategy: 'snowball',
        });
        expect(modal.fields()).toEqual({
            name: 'Car loan',
            balance: '8000',
            rate: '6.9',
            minimum: '180',
        });
    });

    it('updates when the SAME debt’s stored values change underneath it', () => {
        const modal = renderEditModal(rowA);
        expect(modal.fields().balance).toBe('500');

        modal.setDebt({ ...rowA, name: 'Barclaycard Platinum', balance: 420, minimumPayment: 20 });
        expect(modal.fields()).toEqual({
            name: 'Barclaycard Platinum',
            balance: '420',
            rate: '23.49',
            minimum: '20',
        });
    });
});
