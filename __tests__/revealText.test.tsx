import React from 'react';
import { render } from '@testing-library/react-native';
import { RevealText } from '../components/chat/RevealText';

// The reveal is per-word, so the thing worth pinning is that the *text* the
// user (and VoiceOver) gets is identical on both paths — splitting a reply into
// one Text per word is exactly the kind of change that quietly drops a space or
// strands the last word.
let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => {
    const RN = jest.requireActual('react-native');
    return {
        __esModule: true,
        default: { Text: RN.Text },
        Easing: { bezier: () => () => 0 },
        withDelay: (_d: number, a: unknown) => a,
        withTiming: (v: unknown) => v,
        // Read through a getter so a test can flip it before rendering.
        useReducedMotion: () => mockReduceMotion,
    };
});

const SENTENCE = "You've got £412 safe to spend and 11 days until payday.";

beforeEach(() => {
    mockReduceMotion = false;
});

describe('RevealText', () => {
    it('renders the sentence verbatim when not animating', () => {
        const { getByText } = render(
            <RevealText text={SENTENCE} lineHeight={23} />,
        );
        expect(getByText(SENTENCE)).toBeTruthy();
    });

    it('preserves every word, and the spaces between them, when revealing', () => {
        const { UNSAFE_root } = render(
            <RevealText text={SENTENCE} lineHeight={23} animate />,
        );
        // Re-assemble what is actually on screen from the per-word nodes.
        const shown = UNSAFE_root.findAllByType(require('react-native').Text)
            .map((n: { props: { children: unknown } }) => n.props.children)
            .filter((c: unknown): c is string => typeof c === 'string')
            .join('');
        expect(shown).toBe(SENTENCE);
    });

    it('exposes the whole sentence to screen readers as one label', () => {
        const { getByLabelText } = render(
            <RevealText text={SENTENCE} lineHeight={23} animate />,
        );
        expect(getByLabelText(SENTENCE)).toBeTruthy();
    });

    it('falls back to a single static Text when Reduce Motion is on', () => {
        mockReduceMotion = true;
        const { getByText, queryByLabelText } = render(
            <RevealText text={SENTENCE} lineHeight={23} animate />,
        );
        // The setting means no motion, not less of it: same node as history.
        expect(getByText(SENTENCE)).toBeTruthy();
        expect(queryByLabelText(SENTENCE)).toBeNull();
    });

    it('keeps line breaks — a bulleted reply must not collapse into one row', () => {
        const listy = 'Three things:\n- Rent is due\n- Netflix renewed\n- You are £40 up';
        const { UNSAFE_root, getByLabelText } = render(
            <RevealText text={listy} lineHeight={23} animate />,
        );
        // One row per line, so the list still reads as a list.
        const { View } = require('react-native');
        const rows = UNSAFE_root.findAllByType(View).filter(
            (n: { props: { style?: { flexWrap?: string } } }) => n.props.style?.flexWrap === 'wrap',
        );
        expect(rows.length).toBe(4);
        // And the label a screen reader gets is still the untouched original.
        expect(getByLabelText(listy)).toBeTruthy();
    });

    it('gives a blank line its own height instead of swallowing it', () => {
        const { UNSAFE_root } = render(
            <RevealText text={'First para.\n\nSecond para.'} lineHeight={23} animate />,
        );
        const { View } = require('react-native');
        const gaps = UNSAFE_root.findAllByType(View).filter(
            (n: { props: { style?: { height?: number } } }) => n.props.style?.height === 23,
        );
        expect(gaps.length).toBe(1);
    });

    it('does not strand a trailing space on a one-word reply', () => {
        const { UNSAFE_root } = render(
            <RevealText text="Done." lineHeight={23} animate />,
        );
        const shown = UNSAFE_root.findAllByType(require('react-native').Text)
            .map((n: { props: { children: unknown } }) => n.props.children)
            .filter((c: unknown): c is string => typeof c === 'string')
            .join('');
        expect(shown).toBe('Done.');
    });
});
