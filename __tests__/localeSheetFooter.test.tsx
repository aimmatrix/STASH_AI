/**
 * __tests__/localeSheetFooter.test.tsx
 *
 * On a small phone (iPhone 17e, 14 Oct) the language sheet's "Save changes"
 * started below the fold: it sat at the end of the scrolling chip lists. It now
 * uses PlanSheet's fixed footer, so it is on screen without scrolling.
 */
import React from 'react';
import { ScrollView } from 'react-native';
import { render, within } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { LocaleSheet } from '../components/onboarding/plan/sheets/LocaleSheet';

it('keeps "Save changes" outside the scrolling content', () => {
    const onClose = jest.fn();
    const screen = render(<LocaleSheet visible onClose={onClose} currencyCode="EUR" languageCode="nl" onPickCurrency={jest.fn()} onPickLanguage={jest.fn()} />);
    expect(screen.getByText('Save changes')).toBeTruthy();
    const scroll = screen.UNSAFE_getByType(ScrollView);
    expect(within(scroll).queryByText('Save changes')).toBeNull();
    expect(within(scroll).getByText('Language')).toBeTruthy();
});
