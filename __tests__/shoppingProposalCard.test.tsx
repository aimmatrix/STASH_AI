import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ShoppingProposalCard } from '../components/shopping/ShoppingProposalCard';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ router: { replace: (...args: unknown[]) => mockReplace(...args) } }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (tpl: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), tpl),
    getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {},
}));

const proposal = {
    kind: 'shopping_list' as const,
    list_id: 'list-1',
    revision: 2,
    plan: {
        name: 'Weekly shop', store: '', currency_code: 'GBP', budget: 30, buffer_percent: 0,
        items: [{ id: 'milk', name: 'Milk', category: 'Food', quantity: 1, estimated_unit_price: 1.5,
            priority: 'essential' as const, purchased: false, actual_total: null }],
    },
};

it('replaces the Atlas screen with review so it does not leave duplicate list screens in the back stack', () => {
    const ui = render(<ShoppingProposalCard proposal={proposal} proposalRef="message-1" />);
    fireEvent.press(ui.getByLabelText('Check the list'));
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({
        pathname: '/shopping-lists/[id]',
        params: expect.objectContaining({ id: 'list-1', proposal: JSON.stringify(proposal) }),
    }));
});
