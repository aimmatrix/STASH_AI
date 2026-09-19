import React from 'react';
import { render } from '@testing-library/react-native';
import { ShoppingSummary } from '../components/shopping/ShoppingSummary';
import type { ShoppingPlan } from '../lib/shoppingLists';

jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (tpl: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), tpl),
    getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {},
}));

const plan: ShoppingPlan = { name: 'Groceries', store: '', currency_code: 'GBP', budget: 100, buffer_percent: 10,
    items: [{ id: 'milk', name: 'Milk', category: 'Other', quantity: 1, estimated_unit_price: 2, priority: 'important', purchased: true, actual_total: null }] };

it('explains estimated spending and reserved money on compact list cards', () => {
    const ui = render(<ShoppingSummary plan={plan} compact />);
    expect(ui.getByText('£88.00 left')).toBeTruthy();
    expect(ui.getByText('£10.00 kept aside for price changes')).toBeTruthy();
    expect(ui.getByText('Add what you paid for 1 bought item to make the total exact.')).toBeTruthy();
});

it('removes the estimate caveat once the actual purchase total is supplied', () => {
    const ui = render(<ShoppingSummary plan={{ ...plan, items: [{ ...plan.items[0], actual_total: 3 }] }} compact />);
    expect(ui.getByText('£87.00 left')).toBeTruthy();
    expect(ui.queryByText(/Add what you paid/)).toBeNull();
});

it('does not present unknown item costs as money definitely left to spend', () => {
    const unknown = { ...plan, budget: 30, buffer_percent: 0, items: [
        { ...plan.items[0], purchased: false, estimated_unit_price: null },
        { ...plan.items[0], id: 'bread', name: 'Bread', purchased: false, estimated_unit_price: null },
    ] };
    const ui = render(<ShoppingSummary plan={unknown} />);
    expect(ui.getByText('estimated so far of £30.00')).toBeTruthy();
    expect(ui.getByText('£30.00 available before missing estimates')).toBeTruthy();
    expect(ui.getByText('2 items still need estimates. Add your own or ask Atlas.')).toBeTruthy();
    expect(ui.queryByText('£30.00 left')).toBeNull();
});
