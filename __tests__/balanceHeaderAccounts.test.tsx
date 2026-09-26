import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { BalanceHeader, type SafeToSpendPage } from '../components/BalanceHeader';
import { disambiguateAccountLabels, MAIN_ACCOUNT_PAGE_ID, withMainAccountPage } from '../lib/accountPagerPages';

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

// Regression (user report 2026-09-25): a main account (Chase) plus one bank
// account (Tide) showed only the Tide page, and Chase could not be reached.
it('shows the main account as its own page beside one bank account', () => {
    const main: SafeToSpendPage = {
        id: MAIN_ACCOUNT_PAGE_ID, kind: 'account', label: 'Wallet', amount: 30,
        currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: 300, spreadDays: 10,
    };
    const tide = { ...account, id: 'tide', label: 'Tide' };
    const pages = [total, ...withMainAccountPage([tide], 300, () => main)];
    const screen = render(<BalanceHeader {...props} walletName="Chase" safeToSpendPages={pages} />);
    expect(screen.getByText('All accounts')).toBeTruthy();
    // The Chase pager page plus the main-account row under the ring.
    expect(screen.getAllByText('Chase')).toHaveLength(2);
    expect(screen.queryByText('Wallet')).toBeNull();
    expect(screen.getByText('Tide')).toBeTruthy();
    expect(screen.UNSAFE_getByType(ScrollView).props.scrollEnabled).toBe(true);
});

describe('withMainAccountPage', () => {
    const main = { id: MAIN_ACCOUNT_PAGE_ID };
    const bank = { id: 'bank-1' };
    it('puts the main account first when a bank account exists', () => {
        expect(withMainAccountPage([bank], 12.5, () => main)).toEqual([main, bank]);
        expect(withMainAccountPage([bank], -4, () => main)).toEqual([main, bank]);
    });
    it('keeps the plain hero for a main account on its own', () => {
        expect(withMainAccountPage([], 300, () => main)).toEqual([]);
    });
    it('adds no page for an unused (zero) main account', () => {
        expect(withMainAccountPage([bank], 0, () => main)).toEqual([bank]);
    });
});

// Edge case: a bank row named exactly like the main account used to show two
// identical "Chase" pages, because the ordinal ran before the main page existed
// and before the live main-account name was applied.
it('numbers a bank page that shares the main account name', () => {
    const main: SafeToSpendPage = {
        id: MAIN_ACCOUNT_PAGE_ID, kind: 'account', label: 'Wallet', amount: 30,
        currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: 300, spreadDays: 10,
    };
    const chaseBank = { ...account, id: 'chase-bank', label: 'Chase' };
    const pages = [total, ...withMainAccountPage([chaseBank], 300, () => main)];
    const screen = render(<BalanceHeader {...props} walletName="Chase" safeToSpendPages={pages} />);
    expect(screen.getByText('Chase 1')).toBeTruthy();
    expect(screen.getByText('Chase 2')).toBeTruthy();
    // A rename of the main account drops the ordinals without a refetch.
    screen.rerender(<BalanceHeader {...props} walletName="Cash" safeToSpendPages={pages} />);
    expect(screen.queryByText('Chase 1')).toBeNull();
    expect(screen.queryByText('Chase 2')).toBeNull();
    expect(screen.getAllByText('Cash').length).toBeGreaterThan(0);
});

describe('disambiguateAccountLabels', () => {
    const page = (id: string, label: string, extra: Record<string, string> = {}) =>
        ({ id, kind: 'account', label, accountType: 'TRANSACTION', currency: 'EUR', ...extra });
    it('numbers only full name + type + currency collisions', () => {
        const out = disambiguateAccountLabels([
            { id: 'total', kind: 'total', label: 'All accounts' },
            page('a', 'Customer A'), page('b', 'Customer A'), page('c', 'Customer A'),
            page('d', 'Customer A', { currency: 'GBP' }), page('e', 'Customer A', { accountType: 'CARD' }),
        ]);
        expect(out.map(p => p.label)).toEqual([
            'All accounts', 'Customer A 1', 'Customer A 2', 'Customer A 3', 'Customer A', 'Customer A',
        ]);
    });
    it('leaves the input untouched and passes undefined through', () => {
        const input = [page('a', 'Chase'), page('b', 'Chase')];
        disambiguateAccountLabels(input);
        expect(input.map(p => p.label)).toEqual(['Chase', 'Chase']);
        expect(disambiguateAccountLabels(undefined)).toBeUndefined();
    });
});
