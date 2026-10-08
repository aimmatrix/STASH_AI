/**
 * "Let Solon swear" (2026-10-06): the version gate, the stored-timestamp read,
 * the 18+ confirmation before it turns on, where the switch shows in the
 * "Who's talking?" sheet, and the translations for every string it adds.
 */
import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../lib/analytics', () => ({
    Analytics: { solonCharacterPickerOpened: jest.fn() },
}));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
        visible ? <>{children}</> : null,
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// The installed binary is the first version rated for strong language.
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2.3.2' }));

import { SolonCharacterPickerSheet, confirmSwearingThen } from '../components/SolonCharacterPicker';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
    isSwearingOn,
    SOLON_SWEAR_CONFIRM_NO,
    SOLON_SWEAR_CONFIRM_TITLE,
    SOLON_SWEAR_CONFIRM_YES,
    SOLON_SWEAR_ROW_TITLE,
    SOLON_SWEARING_MIN_NATIVE_VERSION,
    SOLON_SWEARING_UI_STRINGS,
    solonSwearingAvailable,
} from '../lib/solonSwearing';

describe('version gate', () => {
    it('shows only on the first store version rated for strong language, or later', () => {
        expect(SOLON_SWEARING_MIN_NATIVE_VERSION).toBe('2.3.2');
        for (const v of ['2.3.2', '2.3.10', '2.4', '3.0.0', ' 2.3.2 ']) expect(solonSwearingAvailable(v)).toBe(true);
        // 2.3.1 is the live 4+ build: an OTA onto it must never show the switch.
        for (const v of ['2.3.1', '2.3.0', '2.2.6', '1.9']) expect(solonSwearingAvailable(v)).toBe(false);
    });

    it('anything unreadable is off (compareVersions alone would read garbage as equal)', () => {
        for (const v of [null, undefined, '', '  ', 'abc', '2.3.x', '2.3.2-beta', 'latest']) {
            expect(solonSwearingAvailable(v)).toBe(false);
        }
    });
});

describe('isSwearingOn', () => {
    it('is on only for a real timestamp', () => {
        expect(isSwearingOn('2026-10-06T18:00:00.000Z')).toBe(true);
        expect(isSwearingOn('2026-10-06 18:00:00+00')).toBe(true);
        for (const v of [null, undefined, '', ' ', 'true', true, 1, {}]) expect(isSwearingOn(v)).toBe(false);
    });
});

describe('confirmSwearingThen', () => {
    afterEach(() => jest.restoreAllMocks());

    it('turning off applies at once, with no question', () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        const apply = jest.fn();
        confirmSwearingThen(false, apply);
        expect(apply).toHaveBeenCalledWith(false);
        expect(alert).not.toHaveBeenCalled();
    });

    it('turning on asks "Are you 18 or over?" and applies only on Yes', () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        const apply = jest.fn();
        confirmSwearingThen(true, apply);
        expect(apply).not.toHaveBeenCalled();
        expect(alert).toHaveBeenCalledTimes(1);
        const [title, , buttons] = alert.mock.calls[0];
        expect(title).toBe(SOLON_SWEAR_CONFIRM_TITLE);
        const no = buttons!.find((b) => b.text === SOLON_SWEAR_CONFIRM_NO)!;
        const yes = buttons!.find((b) => b.text === SOLON_SWEAR_CONFIRM_YES)!;
        expect(no.style).toBe('cancel');
        no.onPress?.();
        expect(apply).not.toHaveBeenCalled();
        yes.onPress?.();
        expect(apply).toHaveBeenCalledWith(true);
    });
});

describe('the switch in the "Who\'s talking?" sheet', () => {
    const base = {
        visible: true,
        value: 'wise_shifu' as const,
        source: 'call' as const,
        onSelect: jest.fn(),
        onDismiss: jest.fn(),
        onStyleChange: jest.fn(),
    };

    // It used to show under Roast me only, which meant nobody found it: you had
    // to pick a style you might not want just to see the switch.
    it('shows on every style, not only Roast me', () => {
        for (const style of ['gentle', 'balanced', 'direct', 'roast'] as const) {
            const { getByTestId, getByText } = render(
                <SolonCharacterPickerSheet {...base} style={style} swearing={false} onSwearingChange={jest.fn()} />,
            );
            expect(getByTestId('solon-swear-row')).toBeTruthy();
            expect(getByText(SOLON_SWEAR_ROW_TITLE)).toBeTruthy();
        }
    });

    it('shows on a mount with no style control (the Profile / any mount that only passes the swearing props)', () => {
        const { getByTestId, queryByTestId } = render(
            <SolonCharacterPickerSheet
                visible
                value="wise_shifu"
                source="profile"
                onSelect={jest.fn()}
                onDismiss={jest.fn()}
                swearing={false}
                onSwearingChange={jest.fn()}
            />,
        );
        expect(getByTestId('solon-swear-row')).toBeTruthy();
        expect(getByTestId('solon-swear-switch')).toBeTruthy();
        // The style segments still need their own props.
        expect(queryByTestId('solon-style-segment-roast')).toBeNull();
    });

    it('is hidden on mounts that do not pass the swearing props', () => {
        const { queryByTestId } = render(<SolonCharacterPickerSheet {...base} style="roast" />);
        expect(queryByTestId('solon-swear-row')).toBeNull();
    });

    it('flipping it on asks first and reports true only after Yes; flipping it off reports false', () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        const onSwearingChange = jest.fn();
        const { getByTestId, rerender } = render(
            <SolonCharacterPickerSheet {...base} style="roast" swearing={false} onSwearingChange={onSwearingChange} />,
        );
        fireEvent(getByTestId('solon-swear-switch'), 'valueChange', true);
        expect(onSwearingChange).not.toHaveBeenCalled();
        const buttons = alert.mock.calls[0][2]!;
        buttons.find((b) => b.text === SOLON_SWEAR_CONFIRM_YES)!.onPress?.();
        expect(onSwearingChange).toHaveBeenLastCalledWith(true);

        rerender(<SolonCharacterPickerSheet {...base} style="roast" swearing onSwearingChange={onSwearingChange} />);
        fireEvent(getByTestId('solon-swear-switch'), 'valueChange', false);
        expect(onSwearingChange).toHaveBeenLastCalledWith(false);
        expect(alert).toHaveBeenCalledTimes(1);
        alert.mockRestore();
    });

    it('is disabled while a write is in flight', () => {
        const { getByTestId } = render(
            <SolonCharacterPickerSheet {...base} style="roast" swearing swearingSaving onSwearingChange={jest.fn()} />,
        );
        expect(getByTestId('solon-swear-switch').props.disabled).toBe(true);
    });
});

describe.each(SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en'))('"Let Solon swear" copy is translated in %s', (lang) => {
    const dict = AUTO_TRANSLATIONS[lang] ?? {};
    it.each(SOLON_SWEARING_UI_STRINGS)('%s', (source) => {
        const t = dict[source];
        expect(typeof t).toBe('string');
        expect(t.trim().length).toBeGreaterThan(0);
        // "No" is the shared generic key (es/it spell it the same); everything else must differ.
        if (source !== 'No') expect(t).not.toBe(source);
    });
});
