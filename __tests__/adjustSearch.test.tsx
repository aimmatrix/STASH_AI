jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
    fillTokens: (template: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), template),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
/* eslint-disable import/first -- jest.mock must precede the component imports */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { AdjustSearch } from '../components/shopping/AdjustSearch';
import { ShoppingSearching } from '../components/shopping/SearchScan';
import { RefineSearchRow } from '../components/shopping/RefineSearchRow';
import { stripIsolates } from '../lib/currencyBidi';
import type { ShoppingRequestV1 } from '../supabase/functions/_shared/shoppingContract';

const REQUEST: ShoppingRequestV1 = {
    v: 1, intent: 'find', query: 'shoes', mustHaves: [], quantity: 1, priceMin: null,
    priceMax: { minor: 6000, inclusive: true }, currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'suggested',
};

const labels = (ui: ReturnType<typeof render>) =>
    ui.getAllByRole('button').map((b) => String(b.props.accessibilityLabel));

describe('AdjustSearch chips', () => {
    it.each(['running trainers', 'White trainers', 'chelsea boots', 'smart shoes'])(
        'shows %s once when it is also one of the kinds, selected once', (query) => {
            const request = { ...REQUEST, query };
            const ui = render(<AdjustSearch request={request} original={request} onChange={jest.fn()} />);
            const items = labels(ui).filter((l) => l.toLowerCase() === query.toLowerCase());
            expect(items).toHaveLength(1);
            const all = labels(ui).filter((l) => !l.startsWith('Up to') && l !== 'Something else');
            expect(new Set(all.map((l) => l.toLowerCase())).size).toBe(all.length);
            const selected = ui.getAllByRole('button').filter((b) => b.props.accessibilityState.selected && !String(b.props.accessibilityLabel).startsWith('Up to'));
            expect(selected).toHaveLength(1);
        },
    );

    it('formats the limit in the currency\'s own minor unit (3-decimal OMR), with no stray zeros', () => {
        const request = { ...REQUEST, currency: 'OMR', priceMax: { minor: 50000, inclusive: true } };
        const ui = render(<AdjustSearch request={request} original={request} onChange={jest.fn()} />);
        const limits = labels(ui).filter((l) => l.startsWith('Up to')).map(stripIsolates);
        // 50.000 OMR is 50000 baisa: the lower choices are 20 and 35 OMR, never 200 and 350.
        expect(limits).toHaveLength(3);
        expect(limits[0]).toMatch(/\b20\b/);
        expect(limits[1]).toMatch(/\b35\b/);
        expect(limits[2]).toMatch(/\b50\b/);
        expect(limits.join(' ')).not.toMatch(/\.00|\b200\b|\b350\b|\b500\b/);
    });

    it('isolates the amount so Arabic-script locales cannot reorder it', () => {
        const ui = render(<AdjustSearch request={REQUEST} original={REQUEST} onChange={jest.fn()} />);
        const limit = labels(ui).find((l) => l.startsWith('Up to')) as string;
        expect(limit).toContain('⁦');
        expect(limit).toContain('⁩');
        expect(stripIsolates(limit)).toBe('Up to £20');
    });

    it('has a tap area of at least 44pt on every chip (36pt pill plus hitSlop)', () => {
        const ui = render(<AdjustSearch request={REQUEST} original={REQUEST} onChange={jest.fn()} />);
        for (const chip of ui.getAllByRole('button')) {
            // RN's host View keeps hitSlop on the element props.
            const slop = chip.props.hitSlop ?? {};
            expect(36 + (slop.top ?? 0) + (slop.bottom ?? 0)).toBeGreaterThanOrEqual(44);
        }
    });
});

describe('RefineSearchRow', () => {
    it('names its button like the link that opens it: "Refine search"', () => {
        const ui = render(<RefineSearchRow query="shoes" autoFocus={false} onSubmit={jest.fn()} />);
        expect(ui.getByText('Refine search')).toBeTruthy();
        expect(ui.queryByText('Search again')).toBeNull();
    });

    it('does not submit while disabled, and keeps the text', () => {
        const onSubmit = jest.fn();
        const ui = render(<RefineSearchRow query="shoes" autoFocus={false} disabled onSubmit={onSubmit} />);
        fireEvent.press(ui.getByTestId('refine-search-submit'));
        expect(onSubmit).not.toHaveBeenCalled();
        expect(ui.getByTestId('refine-search-input').props.value).toBe('shoes');
    });
});

describe('ShoppingSearching', () => {
    it('tells VoiceOver once that the search has started', () => {
        const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
        const ui = render(<ShoppingSearching />);
        ui.rerender(<ShoppingSearching constraints="Shoes" />);
        expect(announce).toHaveBeenCalledTimes(1);
        expect(announce).toHaveBeenCalledWith('Searching shops');
        announce.mockRestore();
    });
});
