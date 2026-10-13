import React from 'react';
import { act, render, configure } from '@testing-library/react-native';
import { SolonCharacterAvatar } from '../components/SolonCharacterAvatar';
import { isFinanceLookupLine } from '../lib/solonFinanceAction';
import { FINANCE_PROPS } from '../components/solonAvatar/FinanceProp';

configure({ defaultIncludeHiddenElements: true });

describe('finance lookup props', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());
    it.each([
        "Give me a second — I'm looking at your numbers.",
        'Give me a sec, I am looking through your finances.',
        'Let me check your spending.',
        'I’ll just review your transactions.',
    ])('recognizes the spoken lookup: %s', line => expect(isFinanceLookupLine(line)).toBe(true));
    it.each([
        'Your finances look good.', 'You should check your budget.',
        "I'm not checking your account.", 'Give me a second to explain.',
        'I checked your numbers yesterday.',
    ])('does not trigger on results, advice or unrelated waiting: %s', line => expect(isFinanceLookupLine(line)).toBe(false));
    it.each(Object.keys(FINANCE_PROPS) as (keyof typeof FINANCE_PROPS)[])('holds %s prop while checking, with no extra gesturing hand', character => {
        const q = render(<SolonCharacterAvatar character={character} pose="talking" checkingFinances presentation="call"/>);
        act(() => jest.advanceTimersByTime(4000));
        expect(q.getByTestId(`solon-finance-${character}`)).toBeTruthy();
        expect(q.queryByTestId('solon-gesture-talking')).toBeNull();
        q.rerender(<SolonCharacterAvatar character={character} pose="listening" presentation="call" energy={0}/>);
        act(() => jest.advanceTimersByTime(1000));
        expect(q.queryByTestId(`solon-finance-${character}`)).toBeNull();
    });
    it('preserves the activity cue with reduced motion and clears it offline', () => {
        const q = render(<SolonCharacterAvatar character="wise_shifu" pose="thinking" checkingFinances reduceMotion/>);
        expect(q.getByTestId('solon-finance-wise_shifu')).toBeTruthy();
        q.rerender(<SolonCharacterAvatar character="wise_shifu" pose="offline" checkingFinances reduceMotion/>);
        expect(q.queryByTestId('solon-finance-wise_shifu')).toBeNull();
    });
});
