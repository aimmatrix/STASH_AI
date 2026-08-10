/**
 * AmountText — money figures are set in mono-bold inside an otherwise plain
 * message body.
 *
 * The case worth pinning: the amount matcher swallows the space BEFORE a
 * figure into its own match, and iOS drops leading whitespace at the start of a
 * nested <Text>. Left alone that renders "budget of£10" on device.
 */
import React from 'react';
import { render } from '@testing-library/react-native';
import { AmountText } from '../components/chat/AmountText';
import { MONO } from '../components/chat/chatTokens';

/** Concatenate every string leaf of a rendered tree, in order. */
function flatten(node: any): string {
    if (node == null) return '';
    if (typeof node === 'string') return node;
    if (Array.isArray(node)) return node.map(flatten).join('');
    return flatten(node.children);
}

describe('AmountText', () => {
    it('keeps the space before an amount', () => {
        const tree = render(<AmountText text="budget of £10 per person" />).toJSON();
        expect(flatten(tree)).toBe('budget of £10 per person');
    });

    it('keeps the space before a non-sterling symbol', () => {
        const tree = render(<AmountText text="roughly ¥3272 total" />).toJSON();
        expect(flatten(tree)).toBe('roughly ¥3272 total');
    });

    it('sets the figure in mono without the leading space', () => {
        const { getByText } = render(<AmountText text="budget of £10 per person" />);
        const figure = getByText('£10');
        expect(figure.props.style).toEqual(
            expect.arrayContaining([expect.objectContaining({ fontFamily: MONO })]),
        );
    });

    it('leaves text with no amounts untouched', () => {
        const { getByText } = render(<AmountText text="see you at 8" />);
        expect(getByText('see you at 8')).toBeTruthy();
    });

    it('tints the figure only when asked to', () => {
        const { getByText } = render(<AmountText text="save £150" amountColor="#4EDEA3" />);
        expect(getByText('£150').props.style).toEqual(
            expect.arrayContaining([expect.objectContaining({ color: '#4EDEA3' })]),
        );
    });
});
