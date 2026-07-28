import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import IncomeSourceChips from '../components/IncomeSourceChips';
import type { IncomeSource } from '../lib/incomeMode';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('../components/Text', () => ({
    Text: jest.requireActual('react-native').Text,
}));
// English strings, so the assertions below read against the real copy.
jest.mock('../context/LanguageContext', () => {
    const { t } = jest.requireActual('../constants/i18n');
    return { useTranslation: () => ({ t: (key: string) => t(key, 'en') }) };
});

function setup(value: IncomeSource[] = []) {
    const onChange = jest.fn();
    const utils = render(<IncomeSourceChips value={value} onChange={onChange} />);
    return { ...utils, onChange };
}

describe('IncomeSourceChips', () => {
    it('renders every chip the onboarding step promises', () => {
        const { getByTestId } = setup();
        for (const source of [
            'job', 'pocket_money', 'student_loan', 'side_hustle', 'gifts', 'benefits', 'nothing_regular',
        ]) {
            expect(getByTestId(`income-source-${source}`)).toBeTruthy();
        }
    });

    it('reports a tapped chip as selected', () => {
        const { getByTestId, onChange } = setup();
        fireEvent.press(getByTestId('income-source-job'));
        expect(onChange).toHaveBeenCalledWith(['job']);
    });

    it('deselects everything else when "It just appears sometimes" is picked', () => {
        const { getByTestId, onChange } = setup(['job', 'gifts']);
        fireEvent.press(getByTestId('income-source-nothing_regular'));
        expect(onChange).toHaveBeenCalledWith(['nothing_regular']);
    });

    it('deselects "It just appears sometimes" when a concrete source is picked', () => {
        const { getByTestId, onChange } = setup(['nothing_regular']);
        fireEvent.press(getByTestId('income-source-job'));
        expect(onChange).toHaveBeenCalledWith(['job']);
    });

    it('marks the selected chip for accessibility', () => {
        const { getByTestId } = setup(['job']);
        expect(getByTestId('income-source-job').props.accessibilityState.checked).toBe(true);
        expect(getByTestId('income-source-gifts').props.accessibilityState.checked).toBe(false);
    });

    it('shows the reassurance line only for a non-salary selection', () => {
        expect(setup([]).queryByTestId('income-mode-reassurance')).toBeNull();
        expect(setup(['job']).queryByTestId('income-mode-reassurance')).toBeNull();
        expect(setup(['gifts']).getByTestId('income-mode-reassurance')).toBeTruthy();
        expect(setup(['nothing_regular']).getByTestId('income-mode-reassurance').props.children)
            .toBe('Perfect — STASH is built for money that comes in weird.');
    });
});
