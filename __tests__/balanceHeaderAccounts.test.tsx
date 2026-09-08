import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { BalanceHeader, type SafeToSpendPage } from '../components/BalanceHeader';

jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: jest.fn() }));
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
});

const account: SafeToSpendPage = {
    id: 'bank-1', kind: 'account', label: 'My bank', amount: 20,
    currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: 200, spreadDays: 10,
};
const total: SafeToSpendPage = {
    id: 'total', kind: 'total', label: 'All accounts', amount: 15, currency: 'GBP',
};
const props = { safeToSpend: 15, walletBalance: 200, currencyCode: 'GBP', currencySymbol: '£', onEditWallet: jest.fn() };

it('shows only the named account, including when the cache contains an old total page', async () => {
    const screen = render(<BalanceHeader {...props} safeToSpendPages={[total, account]} />);
    await waitFor(() => expect(screen.getByText('My bank')).toBeTruthy());
    expect(screen.queryByText('All accounts')).toBeNull();
    expect(screen.UNSAFE_getByType(ScrollView).props.scrollEnabled).toBe(false);
});

it('adds the combined view only after another account is added and removes it again on deletion', () => {
    const screen = render(<BalanceHeader {...props} safeToSpendPages={[account]} />);
    expect(screen.getByText('My bank')).toBeTruthy();
    const second = { ...account, id: 'bank-2', label: 'Second bank' };
    screen.rerender(<BalanceHeader {...props} safeToSpendPages={[total, account, second]} />);
    expect(screen.getByText('All accounts')).toBeTruthy();
    expect(screen.getByText('Second bank')).toBeTruthy();
    expect(screen.UNSAFE_getByType(ScrollView).props.scrollEnabled).toBe(true);
    screen.rerender(<BalanceHeader {...props} safeToSpendPages={[second]} />);
    expect(screen.queryByText('All accounts')).toBeNull();
    expect(screen.queryByText('My bank')).toBeNull();
    expect(screen.getByText('Second bank')).toBeTruthy();
});
