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
    COACH_INTENSITY_LABEL,
    COACH_INTENSITY_META,
    COACH_INTENSITY_ORDER,
    COACH_STYLE_ROW_TITLE,
} from '../lib/coachIntensity';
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
        fireEvent.press(getByTestId('solon-character-card-wise_shifu'));
        expect(onSelect).toHaveBeenCalledWith('wise_shifu');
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
                    visible value="wise_shifu" source="chat"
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

    // Solon's style — the three-segment control at the top of the sheet. Only
    // the Solon chat passes it; every other mount must not grow a control.
    describe('the Style segments', () => {
        const base = { visible: true, value: 'solon', source: 'chat', onSelect: jest.fn(), onDismiss: jest.fn() } as const;

        it('are hidden unless both `style` and `onStyleChange` are passed', () => {
            const { queryByTestId, queryByText, rerender } = render(<SolonCharacterPickerSheet {...base} />);
            expect(queryByTestId('solon-style-segment-gentle')).toBeNull();
            expect(queryByText(COACH_STYLE_ROW_TITLE)).toBeNull();
            expect(queryByTestId('solon-style-divider')).toBeNull();

            rerender(<SolonCharacterPickerSheet {...base} style="balanced" />);
            expect(queryByTestId('solon-style-segment-gentle')).toBeNull();

            rerender(<SolonCharacterPickerSheet {...base} onStyleChange={jest.fn()} />);
            expect(queryByTestId('solon-style-segment-gentle')).toBeNull();
        });

        it("show the Solon's style heading, Gentle, Balanced and Roast me 🔥, above the character rows", () => {
            const { getByText, getByTestId, toJSON } = render(
                <SolonCharacterPickerSheet {...base} style="balanced" onStyleChange={jest.fn()} />,
            );
            expect(getByText(COACH_STYLE_ROW_TITLE)).toBeTruthy();
            expect(COACH_STYLE_ROW_TITLE).toBe("Solon's style");
            for (const level of COACH_INTENSITY_ORDER) {
                expect(getByTestId(`solon-style-segment-${level}`)).toBeTruthy();
            }
            expect(getByText('Gentle')).toBeTruthy();
            expect(getByText('Balanced')).toBeTruthy();
            // The emoji is its own untranslated node beside the translated label.
            expect(getByText(` ${COACH_INTENSITY_META.roast.emoji}`)).toBeTruthy();
            expect(getByTestId('solon-style-segment-roast')).toHaveTextContent(`Roast me ${COACH_INTENSITY_META.roast.emoji}`);

            const json = JSON.stringify(toJSON());
            expect(json.indexOf('solon-style-segment-gentle')).toBeGreaterThan(-1);
            expect(json.indexOf('solon-style-segment-gentle')).toBeLessThan(json.indexOf('solon-character-card-solon'));
        });

        it("read as their own section: heading, then segments, then a divider, then Who's talking?", () => {
            const { getByTestId, getByText, toJSON } = render(
                <SolonCharacterPickerSheet {...base} style="balanced" onStyleChange={jest.fn()} />,
            );
            // Heading is a real header for screen readers, and the old bare "Style" label is gone.
            expect(getByText(COACH_STYLE_ROW_TITLE).props.accessibilityRole).toBe('header');
            expect(() => getByText('Style')).toThrow();

            const json = JSON.stringify(toJSON());
            const at = (needle: string) => json.indexOf(needle);
            expect(getByTestId('solon-style-divider')).toBeTruthy();
            expect(at(JSON.stringify(COACH_STYLE_ROW_TITLE).slice(1, -1))).toBeGreaterThan(-1);
            expect(at(JSON.stringify(COACH_STYLE_ROW_TITLE).slice(1, -1))).toBeLessThan(at('solon-style-segment-gentle'));
            expect(at('solon-style-segment-roast')).toBeLessThan(at('solon-style-divider'));
            expect(at('solon-style-divider')).toBeLessThan(at(JSON.stringify(SOLON_CHARACTER_PICKER_TITLE).slice(1, -1)));
        });

        it('are real radio buttons and mark only the current style selected', () => {
            const { getByTestId } = render(
                <SolonCharacterPickerSheet {...base} style="roast" onStyleChange={jest.fn()} />,
            );
            for (const level of COACH_INTENSITY_ORDER) {
                const segment = getByTestId(`solon-style-segment-${level}`);
                expect(segment.props.accessibilityRole).toBe('radio');
                expect(segment.props.accessibilityState).toMatchObject({ selected: level === 'roast' });
                expect(segment.props.accessibilityLabel).toBe(COACH_INTENSITY_LABEL[level]);
            }
        });

        it("tick nothing for a legacy stored 'direct', and there is no Direct segment", () => {
            const { getByTestId, queryByTestId, queryByText } = render(
                <SolonCharacterPickerSheet {...base} style="direct" onStyleChange={jest.fn()} />,
            );
            for (const level of COACH_INTENSITY_ORDER) {
                expect(getByTestId(`solon-style-segment-${level}`).props.accessibilityState)
                    .toMatchObject({ selected: false });
            }
            expect(queryByTestId('solon-style-segment-direct')).toBeNull();
            expect(queryByText('Direct')).toBeNull();
        });

        it("with a legacy stored 'direct', a tap on Balanced reports 'balanced' (any tap writes)", () => {
            const onStyleChange = jest.fn();
            const { getByTestId } = render(
                <SolonCharacterPickerSheet {...base} style="direct" onStyleChange={onStyleChange} />,
            );
            fireEvent.press(getByTestId('solon-style-segment-balanced'));
            expect(onStyleChange).toHaveBeenCalledTimes(1);
            expect(onStyleChange).toHaveBeenCalledWith('balanced');
        });

        // The label alone ("Roast me") never says Solon will insult you, and in ar / tr it reads "criticise me": the selected style's own
        // description sits right under the segments so it is read before the choice is confirmed.
        it("show the selected style's one-line description directly under the segments, above the divider", () => {
            for (const level of COACH_INTENSITY_ORDER) {
                const { getByTestId, toJSON, unmount } = render(
                    <SolonCharacterPickerSheet {...base} style={level} onStyleChange={jest.fn()} />,
                );
                expect(getByTestId('solon-style-description')).toHaveTextContent(COACH_INTENSITY_META[level].line);
                const json = JSON.stringify(toJSON());
                expect(json.indexOf('solon-style-segment-roast')).toBeLessThan(json.indexOf('solon-style-description'));
                expect(json.indexOf('solon-style-description')).toBeLessThan(json.indexOf('solon-style-divider'));
                unmount();
            }
        });

        it('say plainly, for Roast me, that Solon insults you', () => {
            const { getByText, queryByText } = render(
                <SolonCharacterPickerSheet {...base} style="roast" onStyleChange={jest.fn()} />,
            );
            expect(COACH_INTENSITY_META.roast.line).toBe('Brutal. Solon calls you out and insults you. For laughs.');
            expect(getByText(COACH_INTENSITY_META.roast.line)).toBeTruthy();
            // Only the selected style's line is shown, not all three.
            expect(queryByText(COACH_INTENSITY_META.gentle.line)).toBeNull();
            expect(queryByText(COACH_INTENSITY_META.balanced.line)).toBeNull();
        });

        it('follow the `style` prop: a new stored value swaps the line', () => {
            const { getByTestId, rerender } = render(
                <SolonCharacterPickerSheet {...base} style="balanced" onStyleChange={jest.fn()} />,
            );
            expect(getByTestId('solon-style-description')).toHaveTextContent(COACH_INTENSITY_META.balanced.line);
            rerender(<SolonCharacterPickerSheet {...base} style="roast" onStyleChange={jest.fn()} />);
            expect(getByTestId('solon-style-description')).toHaveTextContent(COACH_INTENSITY_META.roast.line);
        });

        it("shows no description for a legacy stored 'direct', and none without the Style control", () => {
            const { queryByTestId, rerender } = render(
                <SolonCharacterPickerSheet {...base} style="direct" onStyleChange={jest.fn()} />,
            );
            expect(queryByTestId('solon-style-description')).toBeNull();
            rerender(<SolonCharacterPickerSheet {...base} />);
            expect(queryByTestId('solon-style-description')).toBeNull();
        });

        it('show the 🔥 on Roast me only', () => {
            const { getByTestId } = render(
                <SolonCharacterPickerSheet {...base} style="balanced" onStyleChange={jest.fn()} />,
            );
            const flame = new RegExp(COACH_INTENSITY_META.roast.emoji);
            expect(getByTestId('solon-style-segment-roast')).toHaveTextContent(flame);
            expect(getByTestId('solon-style-segment-gentle')).not.toHaveTextContent(flame);
            expect(getByTestId('solon-style-segment-balanced')).not.toHaveTextContent(flame);
        });

        it('report the tapped level, leave the character alone, and keep the sheet open', () => {
            const onStyleChange = jest.fn();
            const onSelect = jest.fn();
            const onDismiss = jest.fn();
            const { getByTestId } = render(
                <SolonCharacterPickerSheet
                    {...base}
                    onSelect={onSelect}
                    onDismiss={onDismiss}
                    style="balanced"
                    onStyleChange={onStyleChange}
                />,
            );
            fireEvent.press(getByTestId('solon-style-segment-roast'));
            expect(onStyleChange).toHaveBeenCalledTimes(1);
            expect(onStyleChange).toHaveBeenCalledWith('roast');
            expect(onSelect).not.toHaveBeenCalled();
            expect(onDismiss).not.toHaveBeenCalled();
        });
    });
});
