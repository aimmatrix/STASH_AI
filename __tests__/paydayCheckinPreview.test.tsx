/**
 * The onboarding payday-check-in preview is an INERT twin of the real sheet
 * (2026-07-26).
 *
 * It exists so hourly earners see the 3-second flow before their first payday.
 * The one thing it must never do is what the real sheet does — claim a payday,
 * credit a wallet, insert an income transaction. These tests pin that: the
 * stepper is live, the maths matches hours x rate, and nothing reaches
 * lib/hourlyCheckin.ts or Supabase.
 */
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(async () => {}) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    translateChildren: (c: unknown) => c,
    subscribeActiveLanguage: () => () => {},
    getActiveTranslationLanguage: () => 'en',
}));

const mockHourlyCheckin = {
    submitHourlyCheckin: jest.fn(),
    skipHourlyCheckin: jest.fn(),
    getPendingHourlyCheckin: jest.fn(),
    getLastCheckinHours: jest.fn(),
};
jest.mock('../lib/hourlyCheckin', () => mockHourlyCheckin);

const mockSupabaseFrom = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: mockSupabaseFrom, rpc: jest.fn(), auth: {} } }));

import { PaydayCheckinPreview } from '../components/onboarding/PaydayCheckinPreview';

function renderPreview(overrides: Partial<React.ComponentProps<typeof PaydayCheckinPreview>> = {}) {
    return render(
        <PaydayCheckinPreview
            visible
            onClose={jest.fn()}
            currencySymbol="£"
            hourlyRate={13}
            typicalHours={20}
            cadence="weekly"
            {...overrides}
        />,
    );
}

describe('PaydayCheckinPreview', () => {
    beforeEach(() => jest.clearAllMocks());

    it('shows hours x rate and labels itself a preview', () => {
        const { getByText } = renderPreview();

        expect(getByText('20')).toBeTruthy();
        expect(getByText('£260.00')).toBeTruthy();
        expect(getByText('Preview — this is what payday looks like')).toBeTruthy();
        expect(getByText('How many hours did you work this week?')).toBeTruthy();
    });

    it('recomputes the amount as the user plays with the stepper', () => {
        const { getByLabelText, getByText } = renderPreview();

        fireEvent.press(getByLabelText('Increase hours by half an hour'));
        expect(getByText('20.5')).toBeTruthy();
        expect(getByText('£266.50')).toBeTruthy();

        fireEvent.press(getByLabelText('Decrease hours by half an hour'));
        fireEvent.press(getByLabelText('Decrease hours by half an hour'));
        expect(getByText('19.5')).toBeTruthy();
        expect(getByText('£253.50')).toBeTruthy();
    });

    it('never floors hours below zero', () => {
        const { getByLabelText, getByText } = renderPreview({ typicalHours: 0.5 });

        fireEvent.press(getByLabelText('Decrease hours by half an hour'));
        fireEvent.press(getByLabelText('Decrease hours by half an hour'));

        expect(getByText('0')).toBeTruthy();
        expect(getByText('£0.00')).toBeTruthy();
    });

    it('asks about 2 weeks on a bi-weekly cadence', () => {
        const { getByText } = renderPreview({ cadence: 'biweekly' });
        expect(getByText('How many hours did you work these 2 weeks?')).toBeTruthy();
    });

    it('writes nothing: no check-in submit/skip, no Supabase, even after tapping through', () => {
        const onClose = jest.fn();
        const { getByLabelText, getByText } = renderPreview({ onClose });

        fireEvent.press(getByLabelText('Increase hours by half an hour'));
        // The confirm button is decorative — pressing its label must not submit.
        fireEvent.press(getByText('I got paid £266.50'));
        fireEvent.press(getByText('Got it'));

        expect(mockHourlyCheckin.submitHourlyCheckin).not.toHaveBeenCalled();
        expect(mockHourlyCheckin.skipHourlyCheckin).not.toHaveBeenCalled();
        expect(mockSupabaseFrom).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
