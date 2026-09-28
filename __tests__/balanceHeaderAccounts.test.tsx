import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { BalanceHeader, pagerFootnote, stretchLineFits, type SafeToSpendPage } from '../components/BalanceHeader';
import { accountPageFigure, accountPageHref, accountPagerPages, accountPageStandsAlone, disambiguateAccountLabels, widgetAccountPages, MAIN_ACCOUNT_PAGE_ID, totalPageNaming, withMainAccountPage } from '../lib/accountPagerPages';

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
    // Its pager page plus its row under the wallet.
    await waitFor(() => expect(screen.getAllByText('My bank')).toHaveLength(2));
    expect(screen.queryByText('All accounts')).toBeNull();
    expect(screen.UNSAFE_getByType(ScrollView).props.scrollEnabled).toBe(false);
});

it('adds the combined view only after another account is added and removes it again on deletion', () => {
    const screen = render(<BalanceHeader {...props} safeToSpendPages={[account]} />);
    expect(screen.getAllByText('My bank')).toHaveLength(2);
    const second = { ...account, id: 'bank-2', label: 'Second bank' };
    screen.rerender(<BalanceHeader {...props} safeToSpendPages={[total, account, second]} />);
    expect(screen.getByText('All accounts')).toBeTruthy();
    expect(screen.getAllByText('Second bank')).toHaveLength(2);
    expect(screen.UNSAFE_getByType(ScrollView).props.scrollEnabled).toBe(true);
    screen.rerender(<BalanceHeader {...props} safeToSpendPages={[second]} />);
    expect(screen.queryByText('All accounts')).toBeNull();
    expect(screen.queryByText('My bank')).toBeNull();
    expect(screen.getAllByText('Second bank')).toHaveLength(2);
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
    // The Tide pager page plus its own row under the main account.
    expect(screen.getAllByText('Tide')).toHaveLength(2);
    expect(screen.UNSAFE_getByType(ScrollView).props.scrollEnabled).toBe(true);
});

// Safe-to-spend leaves savings out of spendable cash, so a savings page
// saying "£X a day" contradicted the Total page (audit 2026-09-28).
describe('accountPageFigure', () => {
    it('spreads a current account over the days left', () => {
        expect(accountPageFigure('TRANSACTION', 290, 29)).toEqual({ amount: 10, spreadDays: 29 });
    });

    it('shows savings and a card as they are, never per day', () => {
        expect(accountPageFigure('SAVINGS', 1200, 29)).toEqual({ amount: 1200 });
        expect(accountPageFigure('CREDIT_CARD', 1500, 29)).toEqual({ amount: 1500 });
        expect(accountPageFigure('SAVINGS', -20, 29)).toEqual({ amount: 0 });
    });
});

it('titles a savings page with its balance, not a daily allowance', () => {
    const savings: SafeToSpendPage = {
        id: 'isa', kind: 'account', label: 'ISA', amount: 1200,
        currency: 'GBP', accountType: 'SAVINGS', balanceMajor: 1200,
    };
    const ui = render(<BalanceHeader {...props} safeToSpendPages={[savings]} />);
    expect(ui.getByText('Balance')).toBeTruthy();
    expect(ui.queryByText('Daily Safe to Spend')).toBeNull();
    expect(ui.queryByText(/remaining/)).toBeNull();
    expect(ui.getByLabelText(/ISA, savings balance £1,200\.00/)).toBeTruthy();
});

describe('a savings account on its own', () => {
    const savings: SafeToSpendPage = {
        id: 'isa', kind: 'account', label: 'ISA', amount: 1200,
        currency: 'GBP', accountType: 'SAVINGS', balanceMajor: 1200,
    };

    it('keeps the combined page, so Home still has a daily figure', () => {
        expect(accountPageStandsAlone(savings)).toBe(false);
        expect(accountPageStandsAlone(account)).toBe(true);
        expect(accountPagerPages([total, savings])).toEqual([total, savings]);
        // A current account on its own still replaces the combined page.
        expect(accountPagerPages([total, account])).toEqual([account]);
    });

    it('stays off the widget, whose gauge reads "Safe to spend"', () => {
        expect(widgetAccountPages([total, account, savings])).toEqual([total, account]);
    });

    it('shows the balance from a page cached before savings stopped being per day', () => {
        const cached = { ...savings, amount: 41.38, spreadDays: 29 };
        const ui = render(<BalanceHeader {...props} safeToSpendPages={[total, cached]} />);
        fireEvent.press(ui.getByLabelText('Show ISA'));
        expect(ui.getAllByText('£1,200.00').length).toBeGreaterThan(0);
        expect(ui.queryByText('£41.38')).toBeNull();
        expect(pagerFootnote(cached, false)).toBeNull();
    });
});

describe('accountPageHref', () => {
    it('opens a card on its card screen and a current or savings account on the account screen', () => {
        expect(accountPageHref({ id: 'amex', kind: 'account', accountType: 'CREDIT_CARD' })).toBe('/credit-card/amex');
        expect(accountPageHref({ id: 'tide', kind: 'account', accountType: 'TRANSACTION' })).toBe('/bank-account/tide');
        expect(accountPageHref({ id: 'isa', kind: 'account', accountType: 'SAVINGS' })).toBe('/bank-account/isa');
    });

    it('has no screen for the main account or the combined page', () => {
        expect(accountPageHref({ id: MAIN_ACCOUNT_PAGE_ID, kind: 'account', accountType: 'TRANSACTION' })).toBeNull();
        expect(accountPageHref({ id: 'total', kind: 'total' })).toBeNull();
    });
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
    // The pager page and the main account's own row both say "Chase 1".
    expect(screen.getAllByText('Chase 1')).toHaveLength(2);
    // The bank's pager page plus its row under the main account.
    expect(screen.getAllByText('Chase 2')).toHaveLength(2);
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

// User report 2026-09-26: "All accounts" showed £8.85/day beside a £37.54
// main account page and a £27.40 Tide page. The figure is the budget pace
// (the stricter limit), so it is named for what it is.
describe('totalPageNaming', () => {
    it('calls a budget-limited total "Your budget", spread over the cycle days', () => {
        expect(totalPageNaming('budget', 29, true)).toEqual({ label: 'Your budget', basis: 'budget', spreadDays: 29 });
        // Unknown cash position: the budget pace stands, so it is still the budget.
        expect(totalPageNaming(null, 29, true)).toEqual({ label: 'Your budget', basis: 'budget', spreadDays: 29 });
    });
    it('keeps "All accounts" when the cash is the limit', () => {
        expect(totalPageNaming('cash', 29, true)).toEqual({ label: 'All accounts', basis: 'cash', spreadDays: 29 });
    });
    it('never calls it "Your budget" when no budget is set', () => {
        expect(totalPageNaming(null, 29, false)).toEqual({ label: 'All accounts' });
    });
});

describe('pagerFootnote', () => {
    it('explains an account page as its balance over the days left', () => {
        expect(pagerFootnote({ ...account, spreadDays: 29 }, false)).toBe('Balance ÷ 29 days remaining');
        expect(pagerFootnote({ ...account, spreadDays: 1 }, false)).toBe('Balance ÷ 1 day remaining');
    });
    it('explains a budget total as the budget left after bills', () => {
        const budget = { ...total, label: 'Your budget', basis: 'budget' as const, spreadDays: 29 };
        expect(pagerFootnote(budget, false)).toBe('Budget left after bills ÷ 29 days');
    });
    it('explains a cash total as the cash left after bills', () => {
        expect(pagerFootnote({ ...total, basis: 'cash', spreadDays: 29 }, false)).toBe('Cash after bills ÷ 29 days');
    });
    it('says nothing for a card, an old cached total, an overdrawn account, or hidden balances', () => {
        expect(pagerFootnote({ ...account, accountType: 'CREDIT_CARD', spreadDays: undefined }, false)).toBeNull();
        expect(pagerFootnote(total, false)).toBeNull();
        expect(pagerFootnote({ ...account, isNegativeBalance: true }, false)).toBeNull();
        expect(pagerFootnote({ ...account, spreadDays: 29 }, true)).toBeNull();
        expect(pagerFootnote(null, false)).toBeNull();
    });
});

describe('stretchLineFits', () => {
    it('keeps "Spend this much today" on pages that spread money over days', () => {
        expect(stretchLineFits(null)).toBe(true);
        expect(stretchLineFits({ ...account, spreadDays: 29 })).toBe(true);
        expect(stretchLineFits({ ...total, basis: 'cash', spreadDays: 29 })).toBe(true);
        // The combined page without spreadDays (no budget, or an old cache).
        expect(stretchLineFits(total)).toBe(true);
    });
    it('drops it on a savings balance, a card, and an overdrawn account', () => {
        expect(stretchLineFits({ ...account, accountType: 'SAVINGS', spreadDays: undefined })).toBe(false);
        // A savings page cached while savings were still spread per day.
        expect(stretchLineFits({ ...account, accountType: 'SAVINGS', spreadDays: 29 })).toBe(false);
        expect(stretchLineFits({ ...account, accountType: 'CREDIT_CARD', spreadDays: undefined })).toBe(false);
        expect(stretchLineFits({ ...account, isNegativeBalance: true, spreadDays: 29 })).toBe(false);
    });
    it('follows the page on screen as you move through the pager', () => {
        const isa: SafeToSpendPage = {
            id: 'isa', kind: 'account', label: 'ISA', amount: 1200,
            currency: 'GBP', accountType: 'SAVINGS', balanceMajor: 1200,
        };
        const line = /Spend this much today so the rest lasts 30 days/;
        const ui = render(<BalanceHeader {...props} isStretchMode stretchHorizonDays={30} safeToSpendPages={[total, account, isa]} />);
        expect(ui.getByText(line)).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Show ISA'));
        expect(ui.queryByText(line)).toBeNull();
        fireEvent.press(ui.getByLabelText('Show My bank'));
        expect(ui.getByText(line)).toBeTruthy();
    });
});

describe('other accounts under the main account', () => {
    const main: SafeToSpendPage = {
        id: MAIN_ACCOUNT_PAGE_ID, kind: 'account', label: 'Wallet', amount: 37.54,
        currency: 'GBP', accountType: 'TRANSACTION', balanceMajor: 1088.7, spreadDays: 29,
    };
    const tide = { ...account, id: 'tide', label: 'Tide', amount: 27.4, balanceMajor: 794.53, spreadDays: 29 };
    const budgetTotal = { ...total, label: 'Your budget', basis: 'budget' as const, spreadDays: 29 };

    it('lists each other account with its own balance, never the main account twice', () => {
        const ui = render(<BalanceHeader {...props} walletName="Chase" walletBalance={1088.7}
            safeToSpendPages={[budgetTotal, main, tide]} />);
        expect(ui.getByText('£794.53')).toBeTruthy();
        expect(ui.getByText('£1,088.70')).toBeTruthy();
        // The budget page opens first and says where its number comes from.
        expect(ui.getByText('Your budget')).toBeTruthy();
        expect(ui.getByText('Budget left after bills ÷ 29 days')).toBeTruthy();
        expect(ui.queryByText('All accounts')).toBeNull();
        // They sit in their own card, under their own heading.
        expect(ui.getByText('Other accounts')).toBeTruthy();
    });

    it('shows no "Other accounts" card when the main account is the only one', () => {
        const ui = render(<BalanceHeader {...props} walletName="Chase" walletBalance={1088.7} />);
        expect(ui.queryByText('Other accounts')).toBeNull();
    });

    it('shows a card as the credit available, not as money held', () => {
        const card = { ...account, id: 'amex', label: 'Amex', accountType: 'CREDIT_CARD' as const, balanceMajor: 1500 };
        const ui = render(<BalanceHeader {...props} walletName="Chase" safeToSpendPages={[total, main, card]} />);
        expect(ui.getByText(/£1,500\.00.*available/)).toBeTruthy();
    });

    it('folds a long list behind one "Show N more" row that opens it', () => {
        const banks = ['A', 'B', 'C', 'D', 'E'].map(n => ({ ...account, id: `bank-${n}`, label: `Bank ${n}`, balanceMajor: 10 }));
        const ui = render(<BalanceHeader {...props} walletName="Chase" safeToSpendPages={[total, main, ...banks]} />);
        // Each bank also has a pager page, so count the rows by their extra copy.
        expect(ui.getAllByText('Bank A')).toHaveLength(2);
        expect(ui.getAllByText('Bank C')).toHaveLength(1);
        fireEvent.press(ui.getByText('Show 3 more'));
        expect(ui.getAllByText('Bank E')).toHaveLength(2);
        expect(ui.queryByText('Show 3 more')).toBeNull();
    });

    // User report 2026-09-28: a manual account's balance "could not be
    // changed". Home's only pencil updates the main account, so the balance
    // edit landed there; each other account's row now opens its own screen.
    it('opens the tapped account, not the main account', () => {
        const onOpenAccount = jest.fn();
        const onEditWallet = jest.fn();
        const ui = render(<BalanceHeader {...props} onEditWallet={onEditWallet} onOpenAccount={onOpenAccount}
            walletName="Chase" safeToSpendPages={[budgetTotal, main, tide]} />);
        fireEvent.press(ui.getByRole('button', { name: 'Tide, £794.53' }));
        expect(onOpenAccount).toHaveBeenCalledWith(expect.objectContaining({ id: 'tide' }));
        expect(onEditWallet).not.toHaveBeenCalled();
    });

    it('keeps the rows read-only when there is nowhere to open', () => {
        const ui = render(<BalanceHeader {...props} walletName="Chase" safeToSpendPages={[budgetTotal, main, tide]} />);
        expect(ui.queryByRole('button', { name: 'Tide, £794.53' })).toBeNull();
        expect(ui.queryByRole('button', { name: 'Tide' })).toBeNull();
    });

    it('hides every other-account balance when balances are hidden', () => {
        const ui = render(<BalanceHeader {...props} walletName="Chase" safeToSpendPages={[total, main, tide]} />);
        fireEvent.press(ui.getByLabelText(/hide/i));
        expect(ui.queryByText('£794.53')).toBeNull();
    });
});
