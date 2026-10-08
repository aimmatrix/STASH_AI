/**
 * The install gate on "Let Solon swear", at the component level.
 *
 * The switch is no longer tucked under Roast me, so the installed binary's
 * version is the only thing keeping it off a 4+ build (2.3.1 and older) that
 * received this code over the air. solonSwearing.test.tsx covers the same
 * sheet on 2.3.2; this file mounts it on 2.3.1.
 */
import React from 'react';
import { render } from '@testing-library/react-native';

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
// The live 4+ binary.
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2.3.1' }));

import { SolonCharacterPickerSheet, SWEARING_AVAILABLE } from '../components/SolonCharacterPicker';

describe('the sheet on a 2.3.1 binary', () => {
    it('reports the switch as unavailable', () => {
        expect(SWEARING_AVAILABLE).toBe(false);
    });

    it('hides the switch on every style, even when the mount passes every prop', () => {
        for (const style of ['gentle', 'balanced', 'roast'] as const) {
            const { queryByTestId, getByTestId } = render(
                <SolonCharacterPickerSheet
                    visible
                    value="wise_shifu"
                    source="call"
                    onSelect={jest.fn()}
                    onDismiss={jest.fn()}
                    style={style}
                    onStyleChange={jest.fn()}
                    swearing={false}
                    onSwearingChange={jest.fn()}
                />,
            );
            expect(queryByTestId('solon-swear-row')).toBeNull();
            expect(queryByTestId('solon-swear-switch')).toBeNull();
            // The rest of the sheet is untouched.
            expect(getByTestId('solon-style-segment-roast')).toBeTruthy();
        }
    });

    it('hides it on a mount with only the swearing props too', () => {
        const { queryByTestId } = render(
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
        expect(queryByTestId('solon-swear-row')).toBeNull();
    });
});
