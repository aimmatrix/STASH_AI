import React from 'react';
import { render } from '@testing-library/react-native';

import { MoneyMoment } from '../components/chat/MoneyMoment';

describe('MoneyMoment', () => {
    it('reads as a deposit by default', () => {
        const { getByText, getByLabelText } = render(
            <MoneyMoment who="Sam" amount="£20" symbol="£" potLine="Pot now £120 · 40% funded" />,
        );
        expect(getByText('Sam added')).toBeTruthy();
        expect(getByText('£20')).toBeTruthy();
        expect(getByLabelText('Sam added £20. Pot now £120 · 40% funded')).toBeTruthy();
    });

    it('says plainly that someone withdrew, with the amount marked as going out', () => {
        const { getByText, getByLabelText, queryByText } = render(
            <MoneyMoment who="Sam" kind="withdrew" amount="£200" symbol="£" potLine="Pot now £50 · 10% funded" />,
        );
        expect(getByText('Sam withdrew')).toBeTruthy();
        expect(getByText('−£200')).toBeTruthy();
        expect(queryByText('Sam added')).toBeNull();
        expect(getByLabelText('Sam withdrew £200. Pot now £50 · 10% funded')).toBeTruthy();
    });

    it('omits the pot line for older events', () => {
        const { queryByText } = render(
            <MoneyMoment who="You" kind="withdrew" amount="£5" symbol="£" />,
        );
        expect(queryByText(/Pot now/)).toBeNull();
    });
});
