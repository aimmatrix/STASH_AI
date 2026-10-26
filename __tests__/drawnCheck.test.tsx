/**
 * DrawnCheck: the journey's success mark (BUILD-SPEC Wave 0, item 4).
 *
 *  (a) the static path: Reduce Motion, or animate={false}, renders the FINAL
 *      state from the first frame — ring at full size, tick fully drawn.
 *  (b) the animated path starts from nothing drawn and ends fully drawn.
 *  (c) the two sizes, and decoration vs a spoken label.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { accent, border } from '../constants/designTokens';
import {
    DRAWN_CHECK_GEOMETRY,
    DRAWN_CHECK_PATH_LENGTH,
    DrawnCheck,
} from '../components/ui/DrawnCheck';
import { DRAW_MS } from '../components/onboarding/plan/ui/motion';

let mockReduceMotion = false;
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({
    __esModule: true,
    useReducedMotion: () => mockReduceMotion,
    default: () => mockReduceMotion,
}));

beforeEach(() => {
    mockReduceMotion = false;
});

type Rendered = ReturnType<typeof render>;

// Reanimated's jest mode keeps the LIVE animated values on `jestAnimatedStyle` /
// `jestAnimatedProps` (the rendered `style` / host props are only the first frame).
type Live = { value?: Record<string, unknown> };

/** The tick's live animated props: strokeDashoffset and strokeOpacity. */
function livePath(r: Rendered): Record<string, unknown> {
    const node = r.UNSAFE_root.findAll((n: { props: Record<string, unknown> }) => {
        const live = n.props.jestAnimatedProps as Live | undefined;
        return !!live?.value && 'strokeDashoffset' in live.value;
    })[0];
    return (node.props.jestAnimatedProps as Live).value as Record<string, unknown>;
}

/** The ring's live scale. */
function ringScale(r: Rendered, testID = 'check'): number {
    const live = r.getByTestId(testID).props.jestAnimatedStyle as Live;
    const transform = live.value?.transform as { scale: number }[];
    return transform[0].scale;
}

/** The tick as rendered natively (static props: dash pattern, stroke width). */
function pathProps(r: Rendered): Record<string, unknown> {
    const path = r.UNSAFE_root.findAll((node: { type: unknown }) => node.type === 'RNSVGPath')[0];
    return path.props;
}

describe('DrawnCheck: static path', () => {
    it('renders the final state at once under Reduce Motion', () => {
        mockReduceMotion = true;
        const r = render(<DrawnCheck testID="check" />);
        expect(ringScale(r)).toBe(1);
        expect(livePath(r)).toEqual({ strokeDashoffset: 0, strokeOpacity: 1 });
        expect(pathProps(r).strokeDasharray).toEqual([DRAWN_CHECK_PATH_LENGTH, DRAWN_CHECK_PATH_LENGTH + 2]);
    });

    it('renders the final state at once when animate is false, with motion allowed', () => {
        const r = render(<DrawnCheck testID="check" animate={false} size={20} />);
        expect(ringScale(r)).toBe(1);
        expect(livePath(r)).toEqual({ strokeDashoffset: 0, strokeOpacity: 1 });
    });

    it('snaps to the final state if Reduce Motion turns on mid-flight', () => {
        jest.useFakeTimers();
        try {
            const r = render(<DrawnCheck testID="check" />);
            expect(ringScale(r)).toBeLessThan(1);
            mockReduceMotion = true;
            r.rerender(<DrawnCheck testID="check" />);
            // One frame for reanimated's jest mapper to flush the new values.
            act(() => { jest.advanceTimersByTime(32); });
            expect(ringScale(r)).toBe(1);
            expect(livePath(r)).toEqual({ strokeDashoffset: 0, strokeOpacity: 1 });
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('DrawnCheck: animated path', () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    it('starts with the ring small and no tick drawn (no cap dot either)', () => {
        const r = render(<DrawnCheck testID="check" />);
        expect(ringScale(r)).toBeCloseTo(0.9, 5);
        expect(livePath(r)).toEqual({ strokeDashoffset: DRAWN_CHECK_PATH_LENGTH, strokeOpacity: 0 });
    });

    it('finishes with the ring at full size and the tick fully drawn', () => {
        jest.useFakeTimers();
        const r = render(<DrawnCheck testID="check" delay={120} />);
        act(() => { jest.advanceTimersByTime(60); });
        // The ring has started popping; the tick waits out its delay.
        expect(ringScale(r)).toBeGreaterThan(0.9);
        expect(livePath(r).strokeOpacity).toBe(0);
        act(() => { jest.advanceTimersByTime(120 + DRAW_MS + 1500); });
        expect(livePath(r).strokeDashoffset).toBeCloseTo(0, 3);
        expect(livePath(r).strokeOpacity).toBe(1);
        expect(ringScale(r)).toBeCloseTo(1, 2);
    });
});

describe('DrawnCheck: sizes and accessibility', () => {
    it('draws the 72 badge as a washed disc with a green tick', () => {
        const r = render(<DrawnCheck testID="check" animate={false} size={72} />);
        const style = StyleSheet.flatten(r.getByTestId('check').props.style as never) as Record<string, unknown>;
        expect(style).toMatchObject({
            width: 72,
            height: 72,
            borderRadius: 36,
            backgroundColor: accent.washStrong,
            borderWidth: 1.5,
            borderColor: border.accent,
        });
        const path = pathProps(r);
        expect(path.strokeWidth).toBeCloseTo(3.2, 5);
    });

    it('draws the 20 mark as a solid disc with a dark tick that is 2.2px on screen', () => {
        const r = render(<DrawnCheck testID="check" animate={false} size={20} />);
        const style = StyleSheet.flatten(r.getByTestId('check').props.style as never) as Record<string, unknown>;
        expect(style).toMatchObject({ width: 20, height: 20, borderRadius: 10, backgroundColor: accent.base });
        // viewBox units: the 14px glyph box shows a 32 unit viewBox.
        const units = (2.2 * 32) / DRAWN_CHECK_GEOMETRY[20].glyph;
        expect(pathProps(r).strokeWidth).toBeCloseTo(units, 5);
        expect(DRAWN_CHECK_GEOMETRY[20].stroke).toBe(accent.onAccent);
    });

    it('defaults to the 72 badge', () => {
        const r = render(<DrawnCheck testID="check" animate={false} />);
        const style = StyleSheet.flatten(r.getByTestId('check').props.style as never) as Record<string, unknown>;
        expect(style.width).toBe(72);
    });

    it('is decoration unless it is given a label', () => {
        const decoration = render(<DrawnCheck testID="check" animate={false} />);
        const node = decoration.getByTestId('check');
        expect(node.props.accessible).toBeUndefined();
        expect(node.props.importantForAccessibility).toBe('no');
        decoration.unmount();

        const labelled = render(<DrawnCheck testID="check" animate={false} accessibilityLabel="Plan saved" />);
        const named = labelled.getByLabelText('Plan saved');
        expect(named.props.accessible).toBe(true);
        expect(named.props.accessibilityRole).toBe('image');
    });

    it('lets the caller position it without losing the ring animation', () => {
        const r = render(<DrawnCheck testID="check" animate={false} style={{ marginTop: 20 }} />);
        const style = StyleSheet.flatten(r.getByTestId('check').props.style as never) as Record<string, unknown>;
        expect(style.marginTop).toBe(20);
        expect(ringScale(r)).toBe(1);
    });
});
