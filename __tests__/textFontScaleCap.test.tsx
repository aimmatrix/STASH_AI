/**
 * The app-wide text-size cap (owner decision, 10 Nov 2026). At the largest iOS accessibility
 * text size (font scale ~3.1-3.6) Home's ring text collided, tab labels read "Da…", and the
 * Log expense sheet pushed its close button off screen. Every app Text and TextInput now stops
 * growing at MAX_FONT_SCALE (iOS's largest ordinary size), fixed chrome at CHROME_FONT_SCALE,
 * and an explicit prop from a caller still wins.
 */
import React from 'react';
import { render } from '@testing-library/react-native';
import { Text as RNText, TextInput as RNTextInput } from 'react-native';
import { CHROME_FONT_SCALE, cappedFontScale, FontScaleCap, MAX_FONT_SCALE, Text } from '../components/Text';
import { TextInput } from '../components/TextInput';

jest.mock('../components/KeyboardDoneBar', () => ({
    useKeyboardDoneAccessory: () => ({ inputProps: {}, accessory: null }),
}));

/** The cap each host (native) Text was rendered with, by its own string content. */
function hostCaps(ui: React.ReactElement): Record<string, unknown> {
    const { UNSAFE_getAllByType } = render(ui);
    const out: Record<string, unknown> = {};
    for (const node of UNSAFE_getAllByType(RNText)) {
        const own = React.Children.toArray(node.props.children).filter((c) => typeof c === 'string').join('');
        out[own] = node.props.maxFontSizeMultiplier;
    }
    return out;
}

describe('text size cap', () => {
    it('sits inside the range the layouts were checked at', () => {
        expect(MAX_FONT_SCALE).toBeGreaterThanOrEqual(1.3);
        expect(MAX_FONT_SCALE).toBeLessThanOrEqual(1.5);
        expect(CHROME_FONT_SCALE).toBeLessThan(MAX_FONT_SCALE);
    });

    it('caps every app Text by default', () => {
        expect(hostCaps(<Text>Save</Text>)).toEqual({ Save: MAX_FONT_SCALE });
    });

    it("lets a caller's own maxFontSizeMultiplier win, including 0 (no cap)", () => {
        expect(hostCaps(<Text maxFontSizeMultiplier={1.1}>Save</Text>)).toEqual({ Save: 1.1 });
        expect(hostCaps(<Text maxFontSizeMultiplier={0}>Save</Text>)).toEqual({ Save: 0 });
    });

    it('leaves allowFontScaling={false} in place', () => {
        const { UNSAFE_getByType } = render(<Text allowFontScaling={false}>Save</Text>);
        expect(UNSAFE_getByType(RNText).props.allowFontScaling).toBe(false);
    });

    it("a nested span inherits its parent's tighter cap instead of loosening it", () => {
        const { UNSAFE_getAllByType } = render(
            <Text maxFontSizeMultiplier={1.1}>
                {'£12 '}
                <Text>for bills</Text>
            </Text>,
        );
        expect(UNSAFE_getAllByType(RNText).map((n) => n.props.maxFontSizeMultiplier)).toEqual([1.1, 1.1]);
    });

    it('FontScaleCap sets the default for a subtree, and an explicit prop inside still wins', () => {
        expect(hostCaps(
            <FontScaleCap max={CHROME_FONT_SCALE}>
                <Text>Left this week</Text>
                <Text maxFontSizeMultiplier={1.05}>£562.93</Text>
            </FontScaleCap>,
        )).toEqual({ 'Left this week': CHROME_FONT_SCALE, '£562.93': 1.05 });
    });

    it('caps the shared TextInput too, unless the caller sets its own', () => {
        const { UNSAFE_getAllByType } = render(
            <>
                <TextInput placeholder="Amount" />
                <TextInput placeholder="Note" maxFontSizeMultiplier={1.2} />
            </>,
        );
        expect(UNSAFE_getAllByType(RNTextInput).map((n) => n.props.maxFontSizeMultiplier)).toEqual([MAX_FONT_SCALE, 1.2]);
    });

    it('cappedFontScale is the scale a capped Text actually renders at', () => {
        expect(cappedFontScale(1)).toBe(1);
        expect(cappedFontScale(1.12)).toBe(1.12);
        expect(cappedFontScale(3.1)).toBe(MAX_FONT_SCALE);
        expect(cappedFontScale(3.1, CHROME_FONT_SCALE)).toBe(CHROME_FONT_SCALE);
        expect(cappedFontScale(3.1, 0)).toBe(3.1);
        expect(cappedFontScale(Number.NaN)).toBe(1);
    });
});
