/**
 * HourlyHoursModal — the hours confirmation that gates an hourly payday credit.
 *
 * Two things are locked down here. The contract the vault depends on: hidden
 * means nothing rendered, the field starts blank (a pre-filled average is how
 * over-crediting happens), submit is refused until the entry is sane, and the
 * number handed back is the one the user typed. And the presentation: this is
 * fired by a `hourly_hours_prompt` notification tap, including on cold start
 * behind the Face ID gate, so it must stay on components/ScreenOverlay — a
 * transparent native Modal there is the invisible-window freeze class.
 *
 * The overlay is NOT stubbed: rendering through the real one is the only way
 * `visible={false}` proves that nothing is left mounted to swallow taps.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));

import { HourlyHoursModal } from '../components/HourlyHoursModal';

type Overrides = Partial<React.ComponentProps<typeof HourlyHoursModal>>;

function renderModal(overrides: Overrides = {}) {
    const props = {
        visible: true,
        paydayDate: '2026-09-25',
        hourlyRate: 12,
        suggestedHours: 20,
        currencySymbol: '£',
        onSubmit: jest.fn(),
        onDismiss: jest.fn(),
        ...overrides,
    };
    return { ...render(<HourlyHoursModal {...props} />), props };
}

const hoursInput = () => screen.UNSAFE_getAllByType(RNTextInput)[0];
const submit = () => screen.getByLabelText('Confirm hours worked');

describe('HourlyHoursModal', () => {
    it('renders nothing while hidden — no overlay left to eat taps', () => {
        const { toJSON } = renderModal({ visible: false });
        expect(toJSON()).toBeNull();
    });

    it('opens with the hours field blank, never pre-filled with the average', () => {
        renderModal({ suggestedHours: 20 });
        expect(hoursInput().props.value).toBe('');
        // The average is still offered as a hint, just not as an answer.
        expect(screen.getByText(/planning average/)).toBeTruthy();
    });

    it('refuses to submit until hours are entered', () => {
        const onSubmit = jest.fn();
        renderModal({ onSubmit });
        expect(submit().props.accessibilityState?.disabled).toBe(true);
        fireEvent.press(submit());
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('submits the hours the user typed, as a number', () => {
        const onSubmit = jest.fn();
        renderModal({ onSubmit, hourlyRate: 12 });
        fireEvent.changeText(hoursInput(), '18.5');
        fireEvent.press(submit());
        expect(onSubmit).toHaveBeenCalledWith(18.5);
    });

    it('previews what the entered hours are worth', () => {
        renderModal({ hourlyRate: 12, currencySymbol: '£' });
        fireEvent.changeText(hoursInput(), '10');
        expect(screen.getByText('£120')).toBeTruthy();
    });

    it('rejects an impossible number of hours rather than crediting it', () => {
        const onSubmit = jest.fn();
        renderModal({ onSubmit });
        fireEvent.changeText(hoursInput(), '900'); // more hours than a month has
        fireEvent.press(submit());
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('clears a previous entry when it is re-opened', () => {
        const { rerender, props } = renderModal();
        fireEvent.changeText(hoursInput(), '30');
        rerender(<HourlyHoursModal {...props} visible={false} />);
        rerender(<HourlyHoursModal {...props} visible />);
        expect(hoursInput().props.value).toBe('');
    });

    it('dismisses on a backdrop tap', () => {
        const onDismiss = jest.fn();
        renderModal({ onDismiss });
        fireEvent.press(screen.getByTestId('hourly-hours-backdrop'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('locks the form while a submission is in flight', () => {
        const onSubmit = jest.fn();
        renderModal({ onSubmit, submitting: true });
        fireEvent.changeText(hoursInput(), '12');
        expect(hoursInput().props.editable).toBe(false);
        fireEvent.press(submit());
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('surfaces a server error instead of failing silently', () => {
        renderModal({ errorMessage: 'Payday already credited' });
        expect(screen.getByText('Payday already credited')).toBeTruthy();
    });

    // Fired by a `hourly_hours_prompt` notification tap and rendered inside
    // BiometricVault — i.e. it can be presented while the launch splash and the
    // Face ID sheet are still up, which is exactly where a transparent native
    // Modal gets orphaned as a tap-eating invisible window.
    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'HourlyHoursModal.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad it.
        expect(src).not.toMatch(/useSafeAreaInsets/);
        // RN's KeyboardAvoidingView measures itself parent-relative; inside an
        // overlay it needs the overlay's window offset added.
        expect(src).not.toMatch(/<KeyboardAvoidingView\b/);
    });
});
