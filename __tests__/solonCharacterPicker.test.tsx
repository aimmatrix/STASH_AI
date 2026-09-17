/**
 * SolonCharacterPickerSheet — the "Who's talking?" sheet. Renders nothing while
 * hidden, shows every character, quotes the selected one's sample, and reports
 * the tapped id. The strip is the same component the Roast Me sheet embeds, so
 * this covers both surfaces' selection contract.
 */
import React from 'react';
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

import { Analytics } from '../lib/analytics';
import { SolonCharacterPickerSheet } from '../components/SolonCharacterPicker';
import {
    SOLON_CHARACTER_META,
    SOLON_CHARACTER_ORDER,
    SOLON_CHARACTER_PICKER_DONE,
    SOLON_CHARACTER_PICKER_TITLE,
} from '../lib/solonCharacter';

describe('SolonCharacterPickerSheet', () => {
    beforeEach(() => { jest.clearAllMocks(); });

    it('renders nothing while hidden', () => {
        const { queryByText } = render(
            <SolonCharacterPickerSheet
                visible={false}
                value="solon"
                source="profile"
                onSelect={jest.fn()}
                onDismiss={jest.fn()}
            />,
        );
        expect(queryByText(SOLON_CHARACTER_PICKER_TITLE)).toBeNull();
    });

    it('shows every character and the selected one’s sample line', () => {
        const { getByText } = render(
            <SolonCharacterPickerSheet
                visible
                value="desi_aunty"
                source="profile"
                onSelect={jest.fn()}
                onDismiss={jest.fn()}
            />,
        );
        expect(getByText(SOLON_CHARACTER_PICKER_TITLE)).toBeTruthy();
        for (const id of SOLON_CHARACTER_ORDER) {
            expect(getByText(SOLON_CHARACTER_META[id].name)).toBeTruthy();
        }
        expect(getByText(SOLON_CHARACTER_META.desi_aunty.sample)).toBeTruthy();
    });

    it('reports the tapped card as its character id', () => {
        const onSelect = jest.fn();
        const { getByTestId } = render(
            <SolonCharacterPickerSheet
                visible
                value="solon"
                source="chat"
                onSelect={onSelect}
                onDismiss={jest.fn()}
            />,
        );
        fireEvent.press(getByTestId('solon-character-card-recap'));
        expect(onSelect).toHaveBeenCalledWith('recap');
    });

    it('marks only the current value selected, and Done dismisses', () => {
        const onDismiss = jest.fn();
        const { getByTestId } = render(
            <SolonCharacterPickerSheet
                visible
                value="posh_banker"
                source="profile"
                onSelect={jest.fn()}
                onDismiss={onDismiss}
            />,
        );
        expect(getByTestId('solon-character-card-posh_banker').props.accessibilityState)
            .toMatchObject({ selected: true });
        expect(getByTestId('solon-character-card-gen_z_bestie').props.accessibilityState)
            .toMatchObject({ selected: false });

        fireEvent.press(getByTestId('solon-character-picker-done'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(getByTestId('solon-character-picker-done')).toBeTruthy();
    });

    // The exposure event is the whole point of the tile it feeds: without a
    // reliable denominator, a character with zero picks cannot be told apart
    // from one nobody was ever shown.
    describe('the opened event', () => {
        it('does not fire while the sheet is hidden', () => {
            render(
                <SolonCharacterPickerSheet
                    visible={false}
                    value="solon"
                    source="profile"
                    onSelect={jest.fn()}
                    onDismiss={jest.fn()}
                />,
            );
            expect(Analytics.solonCharacterPickerOpened).not.toHaveBeenCalled();
        });

        it('fires once on open, with the source and the character already set', () => {
            render(
                <SolonCharacterPickerSheet
                    visible
                    value="desi_aunty"
                    source="call"
                    onSelect={jest.fn()}
                    onDismiss={jest.fn()}
                />,
            );
            expect(Analytics.solonCharacterPickerOpened).toHaveBeenCalledTimes(1);
            expect(Analytics.solonCharacterPickerOpened).toHaveBeenCalledWith({
                source: 'call',
                current: 'desi_aunty',
            });
        });

        it('does not re-fire when the value changes inside an open sheet', () => {
            const { rerender } = render(
                <SolonCharacterPickerSheet
                    visible value="solon" source="chat"
                    onSelect={jest.fn()} onDismiss={jest.fn()}
                />,
            );
            rerender(
                <SolonCharacterPickerSheet
                    visible value="recap" source="chat"
                    onSelect={jest.fn()} onDismiss={jest.fn()}
                />,
            );
            expect(Analytics.solonCharacterPickerOpened).toHaveBeenCalledTimes(1);
        });

        it('fires again on a genuine reopen', () => {
            const props = { value: 'solon', source: 'profile', onSelect: jest.fn(), onDismiss: jest.fn() } as const;
            const { rerender } = render(<SolonCharacterPickerSheet visible {...props} />);
            rerender(<SolonCharacterPickerSheet visible={false} {...props} />);
            rerender(<SolonCharacterPickerSheet visible {...props} />);
            expect(Analytics.solonCharacterPickerOpened).toHaveBeenCalledTimes(2);
        });
    });

    it('keeps the Done label as the shared source string', () => {
        const { getByText } = render(
            <SolonCharacterPickerSheet visible value="solon" source="profile" onSelect={jest.fn()} onDismiss={jest.fn()} />,
        );
        expect(getByText(SOLON_CHARACTER_PICKER_DONE)).toBeTruthy();
    });
});
