import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { FreeVsProCompare } from '../components/pro/FreeVsProCompare';

describe('FreeVsProCompare', () => {
    it('opens on Pro with the limits lifted', () => {
        const { getByText, getByTestId, queryByLabelText } = render(<FreeVsProCompare atlasLimit={5} scanCap={3} />);
        expect(getByTestId('paywall-compare-pro').props.accessibilityState).toEqual({ checked: true });
        expect(getByText('No caps. Just Stash.')).toBeTruthy();
        expect(getByText('∞')).toBeTruthy();
        expect(getByText('Any time')).toBeTruthy();
        expect(getByText('Unlimited')).toBeTruthy();
        expect(getByText('Fix this')).toBeTruthy();
        expect(queryByLabelText('Locked on Free')).toBeNull();
    });

    it('flips to Free and shows the limits the app enforces', () => {
        const { getByText, getByTestId, getAllByLabelText, queryByText } = render(<FreeVsProCompare atlasLimit={5} scanCap={4} />);
        fireEvent.press(getByTestId('paywall-compare-free'));
        expect(getByTestId('paywall-compare-free').props.accessibilityState).toEqual({ checked: true });
        expect(getByText('This is Free.')).toBeTruthy();
        expect(getByText('5')).toBeTruthy();
        expect(getByText('5 a day, then it stops')).toBeTruthy();
        expect(getByText('One free call')).toBeTruthy();
        expect(getByText('4 free scans')).toBeTruthy();
        expect(getByText('Pro shows you why')).toBeTruthy();
        expect(queryByText('Fix this')).toBeNull();
        expect(getAllByLabelText('Locked on Free')).toHaveLength(4);

        fireEvent.press(getByTestId('paywall-compare-pro'));
        expect(getByText('No caps. Just Stash.')).toBeTruthy();
    });
});
