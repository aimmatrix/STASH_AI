/**
 * __tests__/accessPriceBlock.test.tsx
 *
 * The price of keeping Pro (components/access/AccessPriceBlock.tsx; P5, P6):
 *   - BOTH prices at the same size, weight and colour — a first-month price
 *     bigger than the price that follows is the pattern users and the stores'
 *     rules read as a trap;
 *   - the store's own string is the truth: the big-pounds / small-pence figure is
 *     drawn only when it prints exactly what the store wrote, otherwise the
 *     store's text is shown as it is;
 *   - one accessible element carrying the whole terms sentence.
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { AccessPriceBlock, canDrawStorePrice, leadingSymbol } from '../components/access/AccessPriceBlock';
import { PlanAmount } from '../components/onboarding/plan/ui/PlanAmount';
import type { AccessOfferTerms } from '../lib/access/accessOffer';

const intro: AccessOfferTerms = {
    kind: 'intro', productId: 'p', firstPriceString: '£3.99', renewalPriceString: '£6.99',
    firstAmount: 3.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'A', armMismatch: false,
};
const regular: AccessOfferTerms = { ...intro, kind: 'regular', firstPriceString: '£6.99', firstAmount: 6.99 };

describe('what the store wrote', () => {
    it('reads the leading symbol of a price string', () => {
        expect(leadingSymbol('£3.99')).toBe('£');
        expect(leadingSymbol('US$3.99')).toBe('US$');
        expect(leadingSymbol('€ 6,99')).toBe('€');
        expect(leadingSymbol('3,99 €')).toBeNull();
        expect(leadingSymbol('')).toBeNull();
    });

    it('draws the big-pounds figure only when it prints exactly the store\'s text', () => {
        expect(canDrawStorePrice('£3.99', 3.99, 'en')).toBe(true);
        expect(canDrawStorePrice('£6.99', 6.99)).toBe(true);
        // A whole-pound price the store writes with pence would print as "£7": the store's text wins.
        expect(canDrawStorePrice('£7.00', 7, 'en')).toBe(false);
        // The number disagrees with the string, or there is no number.
        expect(canDrawStorePrice('£3.99', 4.99, 'en')).toBe(false);
        expect(canDrawStorePrice('£3.99', null)).toBe(false);
        expect(canDrawStorePrice('£3.99', 0)).toBe(false);
        // The symbol follows the digits: not drawn.
        expect(canDrawStorePrice('3,99 €', 3.99, 'de')).toBe(false);
    });
});

describe('the block', () => {
    it('intro terms: both prices are PlanAmount medium, same size and colour, with their own units', () => {
        render(<AccessPriceBlock terms={intro} testID="block" />);
        const amounts = screen.UNSAFE_getAllByType(PlanAmount);
        expect(amounts).toHaveLength(2);
        expect(amounts.map(a => a.props.size)).toEqual(['medium', 'medium']);
        expect(amounts.map(a => a.props.amount)).toEqual([3.99, 6.99]);
        expect(amounts.map(a => a.props.unit)).toEqual(['first month', 'a month']);
        expect(amounts.map(a => a.props.color)).toEqual([undefined, undefined]);
        expect(screen.getByText('Then')).toBeTruthy();
    });

    it('regular terms: the one price, no "Then"', () => {
        render(<AccessPriceBlock terms={regular} />);
        const amounts = screen.UNSAFE_getAllByType(PlanAmount);
        expect(amounts).toHaveLength(1);
        expect(amounts[0].props.unit).toBe('a month');
        expect(screen.queryByText('Then')).toBeNull();
    });

    it('is one accessible element that says the whole terms sentence', () => {
        render(<AccessPriceBlock terms={intro} testID="block" />);
        expect(screen.getByTestId('block').props.accessibilityLabel)
            .toBe('£3.99 for your first month, then £6.99 a month. Renews monthly until you cancel.');
        expect(screen.getByTestId('block').props.accessible).toBe(true);
    });

    it('shows the store\'s own string, at the same size for both, when it cannot draw the figure', () => {
        const whole: AccessOfferTerms = { ...intro, firstPriceString: '£5.00', firstAmount: 5, renewalPriceString: '£7.00', renewalAmount: 7 };
        render(<AccessPriceBlock terms={whole} />);
        expect(screen.UNSAFE_queryAllByType(PlanAmount)).toHaveLength(0);
        const flat = (el: { props: { style?: unknown } }) => Object.assign({}, ...[el.props.style].flat(Infinity).filter(Boolean));
        const first = flat(screen.getByText('£5.00'));
        const next = flat(screen.getByText('£7.00'));
        expect(first.fontSize).toBe(28);
        expect(next.fontSize).toBe(first.fontSize);
        expect(next.fontFamily).toBe(first.fontFamily);
        expect(next.color).toBe(first.color);
    });
});
