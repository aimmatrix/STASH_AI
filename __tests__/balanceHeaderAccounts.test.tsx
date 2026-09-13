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

// Regression: the ticked swatch is the colour on the ring. With one account
// this page IS the hero, and its ring used to fall back to the account-type
// colour (sky for TRANSACTION) whenever no swatch was picked — so the picker
// showed green ticked while the ring stayed blue and tapping green did nothing.
it('draws the single account ring in the default emerald, not the account-type colour', () => {
    const screen = render(<BalanceHeader {...props} safeToSpendPages={[account]} />);
    const strokes = screen.UNSAFE_root.findAll((n: { props: { stroke?: unknown } }) => typeof n.props.stroke === 'string').map((n: { props: { stroke?: unknown } }) => n.props.stroke as string);
    expect(strokes).toContain('#10B981');
    expect(strokes).not.toContain('#38BDF8');
});


it('does not invent a second total when the only balance is Chase and there are no savings or debts', () => {
    const ui = render(<BalanceHeader {...props} walletName="Chase" walletBalance={3139.84} lockedInPots={0} totalDebt={0} />);
    expect(ui.getByText('Chase')).toBeTruthy();
    expect(ui.queryByText('Total, incl. savings & debt')).toBeNull();
    expect(ui.queryByText('Other accounts & cards')).toBeNull();
});
it('does not add another account or debit card to the named wallet card subtotal', () => {
    const otherAccount = { ...account, id: 'card-2', label: 'Other bank', balanceMajor: 3150 };
    const ui = render(<BalanceHeader {...props} walletName="Chase" walletBalance={3139.84} lockedInPots={0} totalDebt={0} safeToSpendPages={[account, otherAccount]} />);
    expect(ui.queryByText('Total, incl. savings & debt')).toBeNull();
    expect(ui.queryByText('£6,289.84')).toBeNull();
});
it('adds real pots and subtracts tracked debts from the named wallet subtotal', () => {
    const ui = render(<BalanceHeader {...props} walletName="Chase" walletBalance={3139.84} lockedInPots={100} totalDebt={50} />);
    expect(ui.getByText('Total, incl. savings & debt')).toBeTruthy();
    expect(ui.getByText('£3,189.84')).toBeTruthy();
});
